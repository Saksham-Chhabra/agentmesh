import crypto from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  AuditRepository,
  BillingRepository,
  NetworkRepository,
  type AgentMeshDatabase,
} from "@agentmesh/db";
import { PaginationQuerySchema, type UserRole } from "@agentmesh/shared";
import { z } from "zod";
import type { AppConfig } from "../config.js";

const CheckoutRequestSchema = z
  .object({
    amountCredits: z.number().int().min(1).max(10_000),
  })
  .strict();

const PricingPlanInputSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    billingMode: z.enum(["free", "per_invocation", "usage_based", "monthly_subscription"]),
    basePriceMicrocredits: z.number().int().min(0).default(0),
    per1kInputMicrocredits: z.number().int().min(0).default(0),
    per1kOutputMicrocredits: z.number().int().min(0).default(0),
    toolCallMicrocredits: z.number().int().min(0).default(0),
    monthlyAllowanceInvocations: z.number().int().positive().nullable().optional(),
  })
  .strict();

const PaymentWebhookSchema = z
  .object({
    eventId: z.string().min(1).max(200),
    userId: z.string().uuid(),
    amountMicrocredits: z.number().int().positive().max(100_000_000_000),
  })
  .strict();

export function registerBillingRoutes(
  app: FastifyInstance,
  deps: {
    db: AgentMeshDatabase;
    config: AppConfig;
    requireAuth: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireRole: (roles: readonly UserRole[]) => (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  },
): void {
  const { db, config, requireAuth, requireRole } = deps;
  const billing = new BillingRepository(db);
  const networks = new NetworkRepository(db);
  const audits = new AuditRepository(db);

  const paymentProvider = config.env.PAYMENT_PROVIDER?.trim() || null;
  const stripeKeyConfigured = Boolean(config.env.STRIPE_SECRET_KEY?.trim());
  const webhookSecret = config.env.STRIPE_WEBHOOK_SECRET?.trim() || null;
  const paymentConfigured = Boolean(paymentProvider && stripeKeyConfigured);

  app.get("/api/v1/billing/wallet", { preHandler: requireAuth }, async (request) => {
    const userId = request.authSession!.userId;
    return {
      wallet: billing.getWallet(userId),
      paymentProvider: {
        status: paymentConfigured ? "available" : "unavailable",
        provider: paymentProvider,
        reason: paymentConfigured
          ? null
          : "PAYMENT_PROVIDER and STRIPE_SECRET_KEY are not configured on the server. Credit purchases are disabled rather than simulated.",
      },
    };
  });

  app.get("/api/v1/billing/transactions", { preHandler: requireAuth }, async (request) => {
    const { limit, offset } = PaginationQuerySchema.parse(request.query);
    return billing.listTransactions(request.authSession!.userId, limit, offset);
  });

  app.get("/api/v1/billing/subscriptions", { preHandler: requireAuth }, async (request) => {
    return { subscriptions: billing.listSubscriptions(request.authSession!.userId) };
  });

  app.get(
    "/api/v1/billing/earnings",
    { preHandler: [requireAuth, requireRole(["developer", "admin"])] },
    async (request) => {
      return billing.listCreatorEarnings(request.authSession!.userId);
    },
  );

  // Explicit unavailable state — NEVER simulate a successful payment!
  app.post("/api/v1/billing/checkout", { preHandler: requireAuth }, async (request, reply) => {
    CheckoutRequestSchema.parse(request.body);
    if (!paymentConfigured) {
      return reply.code(503).send({
        error: "PAYMENT_PROVIDER_UNAVAILABLE",
        message:
          "Payment gateway is not configured on this server (set PAYMENT_PROVIDER and STRIPE_SECRET_KEY). No payment was simulated and no credits were added.",
      });
    }
    return reply.code(501).send({
      error: "CHECKOUT_ADAPTER_PENDING",
      message: "Live gateway adapter session creation requires active provider SDK credentials.",
    });
  });

  // HMAC-SHA256 verified payment webhook — idempotently credits wallet
  app.post("/api/v1/webhooks/payments", async (request, reply) => {
    if (!webhookSecret) {
      return reply.code(503).send({
        error: "WEBHOOK_SECRET_UNCONFIGURED",
        message: "STRIPE_WEBHOOK_SECRET is not configured on the server.",
      });
    }

    const sigHeader = request.headers["x-agentmesh-signature"];
    if (typeof sigHeader !== "string" || !sigHeader.trim()) {
      return reply.code(401).send({ error: "MISSING_SIGNATURE", message: "Missing webhook signature." });
    }

    const payloadRaw = JSON.stringify(request.body ?? {});
    const expected = crypto.createHmac("sha256", webhookSecret).update(payloadRaw, "utf8").digest("hex");
    const sigBuf = Buffer.from(sigHeader, "utf8");
    const expBuf = Buffer.from(expected, "utf8");
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return reply.code(401).send({ error: "INVALID_SIGNATURE", message: "Invalid webhook signature." });
    }

    const body = PaymentWebhookSchema.parse(request.body);
    const result = billing.creditTopup({
      userId: body.userId,
      amountMicrocredits: body.amountMicrocredits,
      idempotencyKey: `webhook:${body.eventId}`,
      referenceType: "payment_webhook",
      referenceId: body.eventId,
    });

    audits.record({
      actorUserId: body.userId,
      action: "billing.webhook_topup",
      resourceType: "wallet",
      resourceId: body.userId,
      status: "success",
      metadata: { eventId: body.eventId, applied: result.applied, amountMicrocredits: body.amountMicrocredits },
    });

    return { ok: true, applied: result.applied, wallet: result.wallet };
  });

  // Creator pricing plan management
  app.get<{ Params: { id: string } }>("/api/v1/networks/:id/pricing-plans", async (request, reply) => {
    const net = networks.findById(request.params.id);
    if (!net) return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
    return { plans: billing.listPricingPlans(net.id) };
  });

  app.post<{ Params: { id: string } }>(
    "/api/v1/networks/:id/pricing-plans",
    { preHandler: [requireAuth, requireRole(["developer", "admin"])] },
    async (request, reply) => {
      const net = networks.findById(request.params.id);
      if (!net || net.ownerUserId !== request.authSession!.userId) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
      }
      const body = PricingPlanInputSchema.parse(request.body);
      const plan = billing.createPricingPlan({
        networkId: net.id,
        ...body,
      });
      return reply.code(201).send({ plan });
    },
  );
}
