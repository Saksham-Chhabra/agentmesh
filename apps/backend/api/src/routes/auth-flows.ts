import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  AuditRepository,
  AuthTokenRepository,
  BillingRepository,
  NetworkRepository,
  PlaygroundRepository,
  SessionRepository,
  UserRepository,
  type AgentMeshDatabase,
} from "@agentmesh/db";
import {
  ForgotPasswordRequestSchema,
  ResetPasswordRequestSchema,
  VerifyEmailRequestSchema,
} from "@agentmesh/shared";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import { generateSessionToken, hashPassword, hashSessionToken } from "../security.js";
import {
  MailUnavailableError,
  buildPasswordResetEmail,
  buildVerificationEmail,
  type MailService,
} from "../services/mail.js";

const DevTestTopupSchema = z
  .object({
    amountCredits: z.number().int().min(1).max(1000),
  })
  .strict();

export function registerAuthFlowRoutes(
  app: FastifyInstance,
  deps: {
    db: AgentMeshDatabase;
    config: AppConfig;
    mail: MailService;
    requireAuth: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    clearSessionCookie: (reply: FastifyReply) => void;
  },
): void {
  const { db, config, mail, requireAuth, clearSessionCookie } = deps;
  const users = new UserRepository(db);
  const tokens = new AuthTokenRepository(db);
  const sessions = new SessionRepository(db);
  const audits = new AuditRepository(db);
  const billing = new BillingRepository(db);

  // Public non-secret runtime environment capabilities (used by frontend to toggle dev-only helpers)
  app.get("/api/v1/system/config", async () => {
    const stripeReady = config.paymentProvider === "stripe" && Boolean(config.stripeSecretKey);
    return {
      appMode: config.appMode,
      auth: {
        mailMode: mail.mode,
        devOutboxAvailable: config.nodeEnv !== "production" && mail.mode === "dev_outbox",
        devSeedEnabled: config.allowDevSeed && config.nodeEnv !== "production",
        devSeedEmails:
          config.allowDevSeed && config.nodeEnv !== "production"
            ? ["consumer@agentmesh.dev", "dev@agentmesh.dev", "admin@agentmesh.dev"]
            : [],
      },
      payments: {
        provider: config.paymentProvider,
        mode: stripeReady ? "stripe" : "unavailable",
        webhookConfigured: Boolean(config.stripeWebhookSecret),
        devBypassEnabled: config.allowDevPaymentBypass && config.nodeEnv !== "production",
        creditPriceUsdCents: config.creditPriceUsdCents,
        microcreditsPerCredit: 1_000_000,
      },
    };
  });

  // Verify email address using one-time hashed token
  app.post(
    "/api/v1/auth/verify-email",
    { config: { rateLimit: { max: config.authRateLimitMax, timeWindow: config.rateLimitWindowMs } } },
    async (request, reply) => {
      const body = VerifyEmailRequestSchema.parse(request.body);
      const tokenHash = hashSessionToken(body.token);
      const consumed = await tokens.consumeValid(tokenHash, "email_verify");
      if (!consumed) {
        return reply.code(400).send({
          error: "INVALID_TOKEN",
          message: "This verification link is invalid or has expired.",
        });
      }
      const user = await users.markEmailVerified(consumed.userId);
      if (!user) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Account not found." });
      }
      await audits.record({
        actorUserId: user.id,
        action: "auth.email_verified",
        resourceType: "user",
        resourceId: user.id,
        status: "success",
      });
      return { ok: true, user };
    },
  );

  // Resend verification email for authenticated unverified user
  app.post(
    "/api/v1/auth/resend-verification",
    {
      preHandler: requireAuth,
      config: { rateLimit: { max: Math.max(5, Math.floor(config.authRateLimitMax / 2)), timeWindow: config.rateLimitWindowMs } },
    },
    async (request, reply) => {
      const user = await users.findById(request.authSession!.userId);
      if (!user) return reply.code(404).send({ error: "NOT_FOUND", message: "User not found." });
      if (user.emailVerifiedAt) {
        return { ok: true, alreadyVerified: true, sent: false };
      }

      const { rawToken, tokenHash } = generateSessionToken();
      await tokens.create({ userId: user.id, purpose: "email_verify", tokenHash, ttlMinutes: 24 * 60 });
      const verifyUrl = `${config.webAppUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;

      try {
        const res = await mail.send(buildVerificationEmail(user.email, user.displayName, verifyUrl));
        return { ok: true, alreadyVerified: false, sent: res.delivered, mode: res.mode };
      } catch (err) {
        if (err instanceof MailUnavailableError) {
          return reply.code(503).send({
            error: "MAIL_PROVIDER_UNAVAILABLE",
            message: err.message,
          });
        }
        throw err;
      }
    },
  );

  // Forgot password — ALWAYS returns generic 200 to avoid email enumeration.
  app.post(
    "/api/v1/auth/forgot-password",
    { config: { rateLimit: { max: config.authRateLimitMax, timeWindow: config.rateLimitWindowMs } } },
    async (request, reply) => {
      const body = ForgotPasswordRequestSchema.parse(request.body);
      if (mail.mode === "disabled") {
        return reply.code(503).send({
          error: "MAIL_PROVIDER_UNAVAILABLE",
          message: "Password reset email service is not configured on this server.",
        });
      }

      const user = await users.findByEmailWithSecret(body.email);
      if (user && user.isActive) {
        const { rawToken, tokenHash } = generateSessionToken();
        await tokens.create({ userId: user.id, purpose: "password_reset", tokenHash, ttlMinutes: 60 });
        const resetUrl = `${config.webAppUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
        await mail.send(buildPasswordResetEmail(user.email, user.displayName, resetUrl));
        await audits.record({
          actorUserId: user.id,
          action: "auth.password_reset_requested",
          resourceType: "user",
          resourceId: user.id,
          status: "success",
        });
      }

      return {
        ok: true,
        message: "If an account exists for that email, a password reset link has been sent.",
      };
    },
  );

  // Reset password — updates scrypt hash & revokes ALL active sessions.
  app.post(
    "/api/v1/auth/reset-password",
    { config: { rateLimit: { max: config.authRateLimitMax, timeWindow: config.rateLimitWindowMs } } },
    async (request, reply) => {
      const body = ResetPasswordRequestSchema.parse(request.body);
      const tokenHash = hashSessionToken(body.token);
      const consumed = await tokens.consumeValid(tokenHash, "password_reset");
      if (!consumed) {
        return reply.code(400).send({
          error: "INVALID_TOKEN",
          message: "This password reset link is invalid or has expired.",
        });
      }

      const newHash = await hashPassword(body.newPassword);
      await users.updatePasswordHash(consumed.userId, newHash);
      const revokedCount = await sessions.revokeAllForUser(consumed.userId);
      clearSessionCookie(reply);

      await audits.record({
        actorUserId: consumed.userId,
        action: "auth.password_reset_completed",
        resourceType: "user",
        resourceId: consumed.userId,
        status: "success",
        metadata: { revokedSessions: revokedCount },
      });

      return { ok: true, revokedSessions: revokedCount };
    },
  );

  const networks = new NetworkRepository(db);
  const playground = new PlaygroundRepository(db);

  // Authenticated personal data export (GDPR Art. 20 / CCPA data portability).
  // Never exports password hashes, raw session tokens, or API key secrets.
  app.get("/api/v1/auth/export-data", { preHandler: requireAuth }, async (request) => {
    const userId = request.authSession!.userId;
    const profile = await users.findById(userId);
    const wallet = await billing.getWallet(userId);
    const transactions = (await billing.listTransactions(userId, 500, 0)).items;
    const activeSessions = await sessions.listActiveByUser(userId, request.authSession!.sessionId);
    const threadSummaries = await playground.listThreadsByUser(userId, 200);
    const threads = await Promise.all(
      threadSummaries.map((t) => playground.getThreadWithMessages(userId, t.id)),
    );
    const ownedNetworks = (await networks.listByOwner(userId)).map((n) => ({
      id: n.id,
      slug: n.slug,
      title: n.title,
      visibility: n.visibility,
      pricingMode: n.pricingMode,
      priceMicrocredits: n.priceMicrocredits,
      status: n.status,
      latestPublishedVersion: n.latestPublishedVersion,
      createdAt: n.createdAt,
      updatedAt: n.updatedAt,
    }));

    await audits.record({
      actorUserId: userId,
      action: "auth.data_exported",
      resourceType: "user",
      resourceId: userId,
      status: "success",
      ipAddress: request.ip ?? null,
    });

    return {
      exportedAt: new Date().toISOString(),
      user: profile,
      wallet,
      transactions,
      activeSessions,
      ownedNetworks,
      playgroundThreads: threads.filter(Boolean),
    };
  });

  // ---------------------------------------------------------------------------
  // STRICTLY NON-PRODUCTION DEV HELPERS (never mounted when NODE_ENV=production)
  // ---------------------------------------------------------------------------
  if (config.nodeEnv !== "production" && mail.mode === "dev_outbox") {
    app.get("/api/v1/dev/outbox", async () => {
      return { messages: mail.listDevOutbox() };
    });
  }

  if (config.nodeEnv !== "production" && config.allowDevPaymentBypass) {
    app.post("/api/v1/dev/billing/test-topup", { preHandler: requireAuth }, async (request) => {
      const body = DevTestTopupSchema.parse(request.body);
      const userId = request.authSession!.userId;
      const amountMicrocredits = body.amountCredits * 1_000_000;
      const result = await billing.creditTopup({
        userId,
        amountMicrocredits,
        idempotencyKey: `dev_test:${userId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
        referenceType: "dev_test_topup",
        referenceId: `dev-${Date.now()}`,
        metadata: { env: config.nodeEnv, amountCredits: body.amountCredits },
      });
      await audits.record({
        actorUserId: userId,
        action: "billing.dev_test_topup",
        resourceType: "wallet",
        resourceId: userId,
        status: "success",
        metadata: { amountCredits: body.amountCredits, devOnly: true },
      });
      return { ok: true, devOnly: true, wallet: result.wallet };
    });
  }
}
