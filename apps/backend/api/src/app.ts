import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import {
  AgentMeshDatabase,
  AuditRepository,
  AuthTokenRepository,
  SessionRepository,
  UserRepository,
  WalletRepository,
} from "@agentmesh/db";
import { inspectModelProviders } from "@agentmesh/model-router";
import {
  LoginRequestSchema,
  PaginationQuerySchema,
  RegisterRequestSchema,
  UpdateUserRoleRequestSchema,
  hasRole,
  type UserRole,
} from "@agentmesh/shared";
import { ZodError } from "zod";
import { loadConfig, type AppConfig } from "./config.js";
import { registerAnalyticsRoutes } from "./routes/analytics.js";
import { registerApiKeyRoutes } from "./routes/api-keys.js";
import { registerAuthFlowRoutes } from "./routes/auth-flows.js";
import { registerBillingRoutes } from "./routes/billing.js";
import { registerMarketplaceRoutes } from "./routes/marketplace.js";
import { registerPlaygroundRoutes } from "./routes/playground.js";
import { registerPublishRoutes } from "./routes/publish.js";
import { registerStudioRoutes } from "./routes/studio.js";
import { generateSessionToken, hashPassword, hashSessionToken, verifyPassword } from "./security.js";
import {
  buildVerificationEmail,
  createMailService,
  type MailService,
  type SmtpTransporterLike,
} from "./services/mail.js";

export interface BuiltApp {
  app: FastifyInstance;
  db: AgentMeshDatabase;
  config: AppConfig;
  mail: MailService;
}

export async function buildApp(options?: {
  config?: Partial<AppConfig>;
  db?: AgentMeshDatabase;
  fetchImpl?: typeof fetch;
  smtpTransporter?: SmtpTransporterLike;
}): Promise<BuiltApp> {
  const baseConfig = loadConfig(options?.config?.env ?? process.env);
  const config: AppConfig = { ...baseConfig, ...options?.config };

  const db = options?.db ?? new AgentMeshDatabase(config.databasePath);
  await db.migrate();

  const users = new UserRepository(db);
  const sessions = new SessionRepository(db);
  const authTokens = new AuthTokenRepository(db);
  const wallets = new WalletRepository(db);
  const audits = new AuditRepository(db);
  const mail = createMailService(config, options?.fetchImpl, options?.smtpTransporter);

  // Optional explicit opt-in admin seed from environment variables only.
  if (config.seedAdminEmail && config.seedAdminPassword) {
    const existing = await users.findByEmailWithSecret(config.seedAdminEmail);
    if (!existing) {
      const passwordHash = await hashPassword(config.seedAdminPassword);
      await users.createWithWallet({
        email: config.seedAdminEmail,
        displayName: config.seedAdminName ?? "Platform Admin",
        role: "admin",
        passwordHash,
      });
    }
  }

  // Strictly non-production dev seed accounts when ALLOW_DEV_SEED=true
  if (config.allowDevSeed && config.nodeEnv !== "production") {
    const devSeedAccounts: Array<{ email: string; displayName: string; role: UserRole }> = [
      { email: "consumer@agentmesh.dev", displayName: "Dev Consumer", role: "consumer" },
      { email: "dev@agentmesh.dev", displayName: "Dev Creator", role: "developer" },
      { email: "admin@agentmesh.dev", displayName: "Dev Admin", role: "admin" },
    ];
    for (const acct of devSeedAccounts) {
      if (!(await users.findByEmailWithSecret(acct.email))) {
        const passwordHash = await hashPassword(config.devSeedPassword);
        const created = await users.createWithWallet({ ...acct, passwordHash });
        await users.markEmailVerified(created.id);
      }
    }
  }

  const app = Fastify({
    logger: config.nodeEnv === "test" ? false : { level: config.env.LOG_LEVEL ?? "info" },
    trustProxy: true,
    bodyLimit: 1024 * 1024, // 1 MB max JSON payload
  });

  // Preserve exact raw bytes for Stripe webhook HMAC-SHA256 verification.
  app.addContentTypeParser("application/json", { parseAs: "buffer" }, (req, body, done) => {
    req.rawBody = body as Buffer;
    const rawStr = (body as Buffer).toString("utf8");
    if (!rawStr.trim()) {
      return done(null, {});
    }
    try {
      done(null, JSON.parse(rawStr));
    } catch (err) {
      const parseErr = err as Error & { statusCode?: number };
      parseErr.statusCode = 400;
      done(parseErr, undefined);
    }
  });

  app.decorateRequest("authSession", null);
  app.decorateRequest("rawSessionToken", null);

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    referrerPolicy: { policy: "no-referrer" },
    hsts: config.nodeEnv === "production" ? { maxAge: 31_536_000, includeSubDomains: true } : false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
  });

  await app.register(cookie);

  await app.register(cors, {
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (config.corsAllowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  });

  await app.register(rateLimit, {
    max: config.rateLimitMax,
    timeWindow: config.rateLimitWindowMs,
  });

  // Safe unified error handling — never leak stack traces, SQL, or secrets.
  app.setErrorHandler((err: unknown, _request, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({
        error: "VALIDATION_ERROR",
        message: "Request validation failed.",
        issues: err.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const statusCode =
      typeof err === "object" && err !== null && "statusCode" in err && typeof (err as { statusCode?: unknown }).statusCode === "number"
        ? (err as { statusCode: number }).statusCode
        : 500;

    if (statusCode === 429) {
      return reply.code(429).send({
        error: "RATE_LIMITED",
        message: "Too many requests. Please slow down and try again.",
      });
    }

    if (statusCode >= 400 && statusCode < 500) {
      return reply.code(statusCode).send({
        error: "REQUEST_ERROR",
        message: err instanceof Error ? err.message : "Bad request.",
      });
    }

    app.log.error(err);
    return reply.code(500).send({
      error: "INTERNAL_ERROR",
      message: "An unexpected server error occurred.",
    });
  });

  function extractToken(request: FastifyRequest): string | null {
    const authHeader = request.headers.authorization;
    if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
      const token = authHeader.slice(7).trim();
      if (token.length >= 16) return token;
    }
    const cookieToken = request.cookies[config.sessionCookieName];
    if (cookieToken && cookieToken.length >= 16) return cookieToken;
    return null;
  }

  function setSessionCookie(reply: FastifyReply, rawToken: string): void {
    reply.setCookie(config.sessionCookieName, rawToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: config.cookieSecure,
      path: "/",
      maxAge: config.sessionTtlHours * 3600,
    });
  }

  function clearSessionCookie(reply: FastifyReply): void {
    reply.clearCookie(config.sessionCookieName, {
      httpOnly: true,
      sameSite: "lax",
      secure: config.cookieSecure,
      path: "/",
    });
  }

  function requestMeta(request: FastifyRequest) {
    return {
      ipAddress: request.ip ?? null,
      userAgent: typeof request.headers["user-agent"] === "string" ? request.headers["user-agent"].slice(0, 255) : null,
    };
  }

  async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const rawToken = extractToken(request);
    if (!rawToken) {
      await reply.code(401).send({ error: "UNAUTHORIZED", message: "Authentication required." });
      return;
    }
    const session = await sessions.findActiveByTokenHash(hashSessionToken(rawToken));
    if (!session) {
      clearSessionCookie(reply);
      await reply.code(401).send({ error: "UNAUTHORIZED", message: "Session is invalid or expired." });
      return;
    }
    request.authSession = session;
    request.rawSessionToken = rawToken;
  }

  function requireRole(allowed: readonly UserRole[]) {
    return async function roleGuard(request: FastifyRequest, reply: FastifyReply): Promise<void> {
      if (!request.authSession) {
        await requireAuth(request, reply);
        if (reply.sent) return;
      }
      const session = request.authSession!;
      if (!hasRole(session.role, allowed)) {
        const meta = requestMeta(request);
        await audits.record({
          actorUserId: session.userId,
          action: "authorization.denied",
          resourceType: "route",
          resourceId: request.url,
          status: "denied",
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { role: session.role, requiredRoles: [...allowed] },
        });
        await reply.code(403).send({
          error: "FORBIDDEN",
          message: "You do not have permission to access this resource.",
        });
      }
    };
  }

  // ---------------------------------------------------------------------------
  // Public Health & WWAW Discovery Endpoints
  // ---------------------------------------------------------------------------
  app.get("/health", async () => {
    const dbOk = await db.ping();
    return {
      service: "agentmesh-api",
      status: dbOk ? "ok" : "degraded",
      phase: 9,
      database: dbOk ? "connected" : "unavailable",
      timestamp: new Date().toISOString(),
    };
  });

  app.get("/api/v1/system/models", async () => {
    return {
      providers: inspectModelProviders(config.env),
    };
  });

  // ---------------------------------------------------------------------------
  // Authentication & Session Management
  // ---------------------------------------------------------------------------
  app.post(
    "/api/v1/auth/register",
    {
      config: {
        rateLimit: { max: config.authRateLimitMax, timeWindow: config.rateLimitWindowMs },
      },
    },
    async (request, reply) => {
      const body = RegisterRequestSchema.parse(request.body);
      const existing = await users.findByEmailWithSecret(body.email);
      const meta = requestMeta(request);

      if (existing) {
        await audits.record({
          actorUserId: null,
          action: "auth.register",
          resourceType: "user",
          status: "failure",
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { reason: "email_exists" },
        });
        return reply.code(409).send({
          error: "EMAIL_EXISTS",
          message: "An account with this email already exists.",
        });
      }

      const passwordHash = await hashPassword(body.password);
      const user = await users.createWithWallet({
        email: body.email,
        displayName: body.displayName,
        role: body.role,
        passwordHash,
      });

      const { rawToken, tokenHash } = generateSessionToken();
      const session = await sessions.create({
        userId: user.id,
        tokenHash,
        ttlHours: config.sessionTtlHours,
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
      });

      setSessionCookie(reply, rawToken);

      // Send email verification link (non-blocking if mail provider is disabled/unreachable)
      let emailVerificationSent = false;
      if (mail.mode !== "disabled") {
        const verifyPair = generateSessionToken();
        await authTokens.create({
          userId: user.id,
          purpose: "email_verify",
          tokenHash: verifyPair.tokenHash,
          ttlMinutes: 24 * 60,
        });
        const verifyUrl = `${config.webAppUrl}/verify-email?token=${encodeURIComponent(verifyPair.rawToken)}`;
        try {
          const mailRes = await mail.send(buildVerificationEmail(user.email, user.displayName, verifyUrl));
          emailVerificationSent = mailRes.delivered;
        } catch (err) {
          app.log.warn({ err }, "Failed to send verification email on registration");
        }
      }

      await audits.record({
        actorUserId: user.id,
        action: "auth.register",
        resourceType: "user",
        resourceId: user.id,
        status: "success",
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { role: user.role, emailVerificationSent },
      });

      return reply.code(201).send({
        user,
        wallet: await wallets.findByUserId(user.id),
        emailVerificationSent,
        session: {
          id: session.id,
          expiresAt: session.expiresAt,
          token: rawToken,
        },
      });
    },
  );

  app.post(
    "/api/v1/auth/login",
    {
      config: {
        rateLimit: { max: config.authRateLimitMax, timeWindow: config.rateLimitWindowMs },
      },
    },
    async (request, reply) => {
      const body = LoginRequestSchema.parse(request.body);
      const meta = requestMeta(request);
      const found = await users.findByEmailWithSecret(body.email);

      if (!found || !found.isActive || !(await verifyPassword(body.password, found.passwordHash))) {
        await audits.record({
          actorUserId: found?.id ?? null,
          action: "auth.login",
          resourceType: "user",
          resourceId: found?.id ?? null,
          status: "failure",
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { reason: "invalid_credentials" },
        });
        return reply.code(401).send({
          error: "INVALID_CREDENTIALS",
          message: "Invalid email or password.",
        });
      }

      const { rawToken, tokenHash } = generateSessionToken();
      const session = await sessions.create({
        userId: found.id,
        tokenHash,
        ttlHours: config.sessionTtlHours,
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
      });

      setSessionCookie(reply, rawToken);
      await audits.record({
        actorUserId: found.id,
        action: "auth.login",
        resourceType: "session",
        resourceId: session.id,
        status: "success",
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      const { passwordHash: _omitted, ...publicUser } = found;
      return {
        user: publicUser,
        wallet: await wallets.findByUserId(found.id),
        session: {
          id: session.id,
          expiresAt: session.expiresAt,
          token: rawToken,
        },
      };
    },
  );

  app.post("/api/v1/auth/logout", { preHandler: requireAuth }, async (request, reply) => {
    const session = request.authSession!;
    const meta = requestMeta(request);
    await sessions.revokeByIdForUser(session.sessionId, session.userId);
    clearSessionCookie(reply);
    await audits.record({
      actorUserId: session.userId,
      action: "auth.logout",
      resourceType: "session",
      resourceId: session.sessionId,
      status: "success",
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return { ok: true };
  });

  app.post("/api/v1/auth/logout-all", { preHandler: requireAuth }, async (request, reply) => {
    const session = request.authSession!;
    const meta = requestMeta(request);
    const revokedCount = await sessions.revokeAllForUser(session.userId);
    clearSessionCookie(reply);
    await audits.record({
      actorUserId: session.userId,
      action: "auth.logout_all",
      resourceType: "user",
      resourceId: session.userId,
      status: "success",
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { revokedCount },
    });
    return { ok: true, revokedCount };
  });

  app.get("/api/v1/auth/session", async (request) => {
    const rawToken = extractToken(request);
    if (!rawToken) {
      return { authenticated: false, user: null, wallet: null, currentSessionId: null };
    }
    const session = await sessions.findActiveByTokenHash(hashSessionToken(rawToken));
    if (!session) {
      return { authenticated: false, user: null, wallet: null, currentSessionId: null };
    }
    const user = await users.findById(session.userId);
    if (!user) {
      return { authenticated: false, user: null, wallet: null, currentSessionId: null };
    }
    return {
      authenticated: true,
      user,
      wallet: await wallets.findByUserId(user.id),
      currentSessionId: session.sessionId,
    };
  });

  app.get("/api/v1/auth/me", { preHandler: requireAuth }, async (request, reply) => {
    const session = request.authSession!;
    const user = await users.findById(session.userId);
    if (!user) {
      clearSessionCookie(reply);
      return reply.code(401).send({ error: "UNAUTHORIZED", message: "Account no longer exists." });
    }
    return {
      user,
      wallet: await wallets.findByUserId(user.id),
      currentSessionId: session.sessionId,
    };
  });

  app.get("/api/v1/auth/sessions", { preHandler: requireAuth }, async (request) => {
    const session = request.authSession!;
    return {
      sessions: await sessions.listActiveByUser(session.userId, session.sessionId),
    };
  });

  app.delete<{ Params: { sessionId: string } }>(
    "/api/v1/auth/sessions/:sessionId",
    { preHandler: requireAuth },
    async (request, reply) => {
      const session = request.authSession!;
      const revoked = await sessions.revokeByIdForUser(request.params.sessionId, session.userId);
      if (!revoked) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Active session not found." });
      }
      if (request.params.sessionId === session.sessionId) {
        clearSessionCookie(reply);
      }
      const meta = requestMeta(request);
      await audits.record({
        actorUserId: session.userId,
        action: "auth.session_revoke",
        resourceType: "session",
        resourceId: request.params.sessionId,
        status: "success",
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return { ok: true };
    },
  );

  app.get(
    "/api/v1/admin/users",
    { preHandler: [requireAuth, requireRole(["admin"])] },
    async (request) => {
      const { limit, offset } = PaginationQuerySchema.parse(request.query);
      return await users.list(limit, offset);
    },
  );

  app.patch<{ Params: { userId: string } }>(
    "/api/v1/admin/users/:userId/role",
    { preHandler: [requireAuth, requireRole(["admin"])] },
    async (request, reply) => {
      const body = UpdateUserRoleRequestSchema.parse(request.body);
      const actor = request.authSession!;
      const updated = await users.updateRole(request.params.userId, body.role);
      if (!updated) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "User not found." });
      }
      const meta = requestMeta(request);
      await audits.record({
        actorUserId: actor.userId,
        action: "admin.user_role_updated",
        resourceType: "user",
        resourceId: updated.id,
        status: "success",
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { newRole: body.role },
      });
      return { user: updated };
    },
  );

  app.get(
    "/api/v1/admin/audit-logs",
    { preHandler: [requireAuth, requireRole(["admin"])] },
    async (request) => {
      const { limit, offset } = PaginationQuerySchema.parse(request.query);
      const q = request.query as { action?: string };
      const action = typeof q.action === "string" && q.action.trim() ? q.action.trim() : undefined;
      return await audits.list(limit, offset, action);
    },
  );

  // Phase 1/2 Studio, Agents, Networks, HOCON compiler, MCP discovery/calls & Admin controls
  registerStudioRoutes(app, {
    db,
    env: config.env,
    fetchImpl: options?.fetchImpl,
    requireAuth,
    requireRole,
  });

  // Phase 3 Publishing pipeline & live CORS WWAW artifact host
  registerPublishRoutes(app, {
    db,
    config,
    requireAuth,
    requireRole,
    extractOptionalSession: async (request) => {
      const rawToken = extractToken(request);
      if (!rawToken) return null;
      const session = await sessions.findActiveByTokenHash(hashSessionToken(rawToken));
      return session ? { userId: session.userId, role: session.role } : null;
    },
  });

  // Phase 6 Marketplace & Discovery
  registerMarketplaceRoutes(app, { db, config, requireAuth });

  // Phase 7 Mesh Credits, Ledger & Monetization (Stripe Checkout + Webhooks)
  registerBillingRoutes(app, { db, config, requireAuth, requireRole, fetchImpl: options?.fetchImpl });

  // Email Verification, Password Reset & Dev Environment Helpers
  registerAuthFlowRoutes(app, { db, config, mail, requireAuth, clearSessionCookie });

  // Phase 9 Developer Analytics & Admin Overview
  registerAnalyticsRoutes(app, { db, requireAuth, requireRole });

  // API Keys Management (SHA-256 hashed developer keys)
  registerApiKeyRoutes(app, { db, requireAuth });

  // Account-backed Playground chat history & session-authenticated hosted execution proxy
  registerPlaygroundRoutes(app, { db, config, fetchImpl: options?.fetchImpl, requireAuth });

  // Graceful DB shutdown when Fastify closes
  app.addHook("onClose", async () => {
    await db.close();
  });

  return { app, db, config, mail };
}
