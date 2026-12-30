import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  AuditRepository,
  BillingRepository,
  InsufficientCreditsError,
  NetworkRepository,
  PaymentOrderRepository,
  PlatformSettingsRepository,
  PublishRepository,
  UserRepository,
  type AgentMeshDatabase,
} from "@agentmesh/db";
import { PaginationQuerySchema, type ResolvedNetwork, type UserRole } from "@agentmesh/shared";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import {
  createStripeCheckoutSession,
  retrieveStripeCheckoutSession,
  verifyStripeWebhookSignature,
} from "../services/stripe.js";

const CheckoutRequestSchema = z
  .object({
    amountCredits: z.number().int().min(1).max(10_000),
  })
  .strict();

const ConfirmCheckoutRequestSchema = z
  .object({
    sessionId: z.string().trim().min(5).max(200),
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

const PricingPlanUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    billingMode: z.enum(["free", "per_invocation", "usage_based", "monthly_subscription"]).optional(),
    basePriceMicrocredits: z.number().int().min(0).optional(),
    per1kInputMicrocredits: z.number().int().min(0).optional(),
    per1kOutputMicrocredits: z.number().int().min(0).optional(),
    toolCallMicrocredits: z.number().int().min(0).optional(),
    monthlyAllowanceInvocations: z.number().int().positive().nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

const SubscribeRequestSchema = z
  .object({
    planId: z.string().uuid(),
  })
  .strict();

const PayoutRequestSchema = z
  .object({
    amountCredits: z.number().int().min(1).max(100_000),
    payoutMethod: z.enum(["stripe_connect", "bank_wire", "manual"]).default("stripe_connect"),
    destinationLabel: z.string().trim().min(3).max(120),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

const AdminPayoutUpdateSchema = z
  .object({
    status: z.enum(["approved", "paid", "rejected"]),
    notes: z.string().trim().max(500).optional(),
    stripeTransferId: z.string().trim().max(120).nullable().optional(),
  })
  .strict();

interface StripeWebhookEvent {
  id: string;
  type: string;
  data?: {
    object?: {
      id?: string;
      client_reference_id?: string | null;
      payment_status?: string;
      amount_total?: number | null;
      currency?: string | null;
      metadata?: Record<string, string | undefined>;
    };
  };
}

export function registerBillingRoutes(
  app: FastifyInstance,
  deps: {
    db: AgentMeshDatabase;
    config: AppConfig;
    requireAuth: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireRole: (roles: readonly UserRole[]) => (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    fetchImpl?: typeof fetch;
  },
): void {
  const { db, config, requireAuth, requireRole, fetchImpl } = deps;
  const billing = new BillingRepository(db);
  const networks = new NetworkRepository(db);
  const publishes = new PublishRepository(db);
  const users = new UserRepository(db);

  function bumpPatchSemver(version: string): string {
    const clean = version.split("-")[0] ?? version;
    const parts = clean.split(".").map((n) => Number(n));
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return "1.0.1";
    return `${parts[0]}.${parts[1]}.${parts[2]! + 1}`;
  }

  /**
   * Enforces a single active pricing plan per network by deactivating any other active plans.
   */
  function enforceSingleActivePlan(networkId: string, keepPlanId: string): void {
    const existing = billing.listPricingPlans(networkId, false);
    for (const p of existing) {
      if (p.id !== keepPlanId && p.isActive) {
        billing.deactivatePricingPlan(p.id, networkId);
      }
    }
  }

  /**
   * Publishes a new immutable patch version whenever a published agent's price changes
   * via the single Pricing Plan endpoint, preserving older version snapshots verbatim.
   */
  function autoBumpVersionForPriceChange(
    netId: string,
    nextPricingMode: "free_local" | "per_execution" | "subscription",
    nextPriceMicrocredits: number,
  ): string | null {
    const net = networks.findById(netId);
    if (!net) return null;
    if (!net.latestPublishedVersion) {
      networks.update(net.id, {
        pricingMode: nextPricingMode,
        priceMicrocredits: nextPriceMicrocredits,
      });
      return null;
    }

    const prevVer = publishes.findVersion(net.id, net.latestPublishedVersion);
    if (!prevVer) {
      networks.update(net.id, {
        pricingMode: nextPricingMode,
        priceMicrocredits: nextPriceMicrocredits,
      });
      return null;
    }

    let candidate = bumpPatchSemver(net.latestPublishedVersion);
    let guard = 0;
    while (publishes.findVersion(net.id, candidate) && guard < 20) {
      candidate = bumpPatchSemver(candidate);
      guard++;
    }

    const updatedNet = networks.update(net.id, {
      pricingMode: nextPricingMode,
      priceMicrocredits: nextPriceMicrocredits,
    });
    if (!updatedNet) return null;

    const resolved = JSON.parse(prevVer.resolvedNetworkJson) as ResolvedNetwork;
    const prevEntry = prevVer.manifestEntryJson
      ? (JSON.parse(prevVer.manifestEntryJson) as Record<string, unknown>)
      : {};
    const activePlans = billing.listPricingPlans(net.id, false).map((p) => ({
      name: p.name,
      billingMode: p.billingMode,
      basePriceMicrocredits: p.basePriceMicrocredits,
      per1kInputMicrocredits: p.per1kInputMicrocredits,
      per1kOutputMicrocredits: p.per1kOutputMicrocredits,
      toolCallMicrocredits: p.toolCallMicrocredits,
      monthlyAllowanceInvocations: p.monthlyAllowanceInvocations,
    }));

    const snapshot = {
      pricingMode: updatedNet.pricingMode,
      priceMicrocredits: updatedNet.priceMicrocredits,
      visibility: updatedNet.visibility,
      frontAgent: resolved.tools[0]?.name ?? updatedNet.frontAgent ?? "",
      agentCount: resolved.tools.length,
      modelTier: updatedNet.draftDefinition?.modelTier ?? "caller_default",
      maxSteps: updatedNet.draftDefinition?.maxSteps ?? resolved.max_steps ?? 0,
      maxDelegationDepth: updatedNet.draftDefinition?.maxDelegationDepth ?? 0,
      maxExecutionSeconds: updatedNet.draftDefinition?.maxExecutionSeconds ?? resolved.max_execution_seconds ?? 0,
      maxTokens: updatedNet.draftDefinition?.maxTokens ?? resolved.llm_config?.max_tokens ?? 0,
      activePlans,
    };

    const nextEntry: Record<string, unknown> = {
      ...prevEntry,
      version: candidate,
      _snapshot: snapshot,
    };

    publishes.publishVersion({
      networkId: updatedNet.id,
      slug: updatedNet.slug,
      version: candidate,
      visibility: updatedNet.visibility,
      pricingMode: updatedNet.pricingMode,
      hoconSource: prevVer.hoconSource,
      resolvedNetwork: resolved,
      manifestEntry: nextEntry,
      linksJson: prevVer.linksJson ? (JSON.parse(prevVer.linksJson) as Record<string, unknown>) : null,
      documentationMd: null,
      artifacts: [],
      checksumSha256: prevVer.checksumSha256,
    });

    audits.record({
      actorUserId: updatedNet.ownerUserId,
      action: "network.version_bumped_for_price",
      resourceType: "network_version",
      resourceId: `${updatedNet.slug}@${candidate}`,
      status: "success",
      metadata: {
        previousVersion: net.latestPublishedVersion,
        pricingMode: updatedNet.pricingMode,
        priceMicrocredits: updatedNet.priceMicrocredits,
      },
    });

    return candidate;
  }
  const orders = new PaymentOrderRepository(db);
  const settings = new PlatformSettingsRepository(db);
  const audits = new AuditRepository(db);

  const stripeKeyIsPublishable = Boolean(config.stripeSecretKey?.startsWith("pk_"));
  const stripeReady = config.paymentProvider === "stripe" && Boolean(config.stripeSecretKey) && !stripeKeyIsPublishable;
  const webhookSecret = config.stripeWebhookSecret ?? null;

  app.get("/api/v1/billing/wallet", { preHandler: requireAuth }, async (request) => {
    const userId = request.authSession!.userId;
    const mode = config.paymentMode;
    return {
      wallet: billing.getWallet(userId),
      paymentProvider: {
        status: mode === "unavailable" || (mode === "stripe" && stripeKeyIsPublishable) ? "unavailable" : "available",
        mode: mode === "stripe" && stripeKeyIsPublishable ? "unavailable" : mode,
        provider: mode === "simulated" ? "simulated_hackathon" : config.paymentProvider,
        webhookConfigured: Boolean(webhookSecret),
        devBypassEnabled: config.allowDevPaymentBypass && config.nodeEnv !== "production",
        creditPriceUsdCents: config.creditPriceUsdCents,
        reason: stripeKeyIsPublishable
          ? "STRIPE_SECRET_KEY currently contains a publishable key (pk_...). Replace it with your secret key (sk_test_... or sk_live_...) from Stripe Dashboard → Developers → API keys."
          : mode === "unavailable"
            ? "PAYMENT_PROVIDER=stripe and STRIPE_SECRET_KEY are not configured on the server. Live credit purchases are disabled rather than simulated."
            : null,
      },
    };
  });

  app.get("/api/v1/billing/transactions", { preHandler: requireAuth }, async (request) => {
    const { limit, offset } = PaginationQuerySchema.parse(request.query);
    return billing.listTransactions(request.authSession!.userId, limit, offset);
  });

  app.get("/api/v1/billing/orders", { preHandler: requireAuth }, async (request) => {
    return { orders: orders.listByUser(request.authSession!.userId, 50) };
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

  // Checkout Session creation:
  // - In non-prod with PAYMENT_MODE=simulated: instant clearly-labeled hackathon checkout.
  // - With Stripe configured: creates real Stripe Checkout Session.
  // - Otherwise: explicit 503 PAYMENT_PROVIDER_UNAVAILABLE (never silently fake paid success).
  app.post("/api/v1/billing/checkout", { preHandler: requireAuth }, async (request, reply) => {
    const body = CheckoutRequestSchema.parse(request.body);
    const user = users.findById(request.authSession!.userId);
    if (!user) {
      return reply.code(404).send({ error: "NOT_FOUND", message: "Account not found." });
    }

    const amountMicrocredits = body.amountCredits * 1_000_000;
    const amountCents = body.amountCredits * config.creditPriceUsdCents;

    if (config.paymentMode === "simulated" && config.nodeEnv !== "production") {
      const order = orders.create({
        userId: user.id,
        provider: "simulated_hackathon",
        amountCredits: body.amountCredits,
        amountMicrocredits,
        amountCents,
        currency: "usd",
        metadata: { simulated: true, hackathonDemo: true },
      });
      const simSessionId = `sim_${order.id}`;
      orders.setProviderSessionId(order.id, simSessionId);
      const topup = billing.creditTopup({
        userId: user.id,
        amountMicrocredits,
        idempotencyKey: `sim_checkout:${order.id}`,
        referenceType: "simulated_hackathon_checkout",
        referenceId: order.id,
        metadata: { amountCredits: body.amountCredits, simulated: true },
      });
      orders.markStatus(order.id, "completed");

      audits.record({
        actorUserId: user.id,
        action: "billing.simulated_checkout",
        resourceType: "payment_order",
        resourceId: order.id,
        status: "success",
        metadata: { simulated: true, amountCredits: body.amountCredits, amountCents },
      });

      return reply.code(201).send({
        simulated: true,
        orderId: order.id,
        sessionId: simSessionId,
        amountCredits: body.amountCredits,
        amountCents,
        currency: "usd",
        wallet: topup.wallet,
      });
    }

    if (!stripeReady || !config.stripeSecretKey) {
      return reply.code(503).send({
        error: "PAYMENT_PROVIDER_UNAVAILABLE",
        message: stripeKeyIsPublishable
          ? "STRIPE_SECRET_KEY currently contains a publishable key (pk_...). Replace it with your secret key (sk_test_... or sk_live_...) in .env and restart. No payment was simulated and no credits were added."
          : "Stripe is not configured on this server (set PAYMENT_PROVIDER=stripe and STRIPE_SECRET_KEY). No payment was simulated and no credits were added.",
      });
    }

    const order = orders.create({
      userId: user.id,
      provider: "stripe",
      amountCredits: body.amountCredits,
      amountMicrocredits,
      amountCents,
      currency: "usd",
      metadata: { unitAmountCents: config.creditPriceUsdCents },
    });

    try {
      const session = await createStripeCheckoutSession({
        secretKey: config.stripeSecretKey,
        orderId: order.id,
        userId: user.id,
        customerEmail: user.email,
        amountCredits: body.amountCredits,
        amountMicrocredits,
        unitAmountCents: config.creditPriceUsdCents,
        currency: "usd",
        successUrl: config.stripeSuccessUrl,
        cancelUrl: config.stripeCancelUrl,
        fetchImpl,
      });

      orders.setProviderSessionId(order.id, session.id);

      audits.record({
        actorUserId: user.id,
        action: "billing.checkout_created",
        resourceType: "payment_order",
        resourceId: order.id,
        status: "success",
        metadata: {
          provider: "stripe",
          sessionId: session.id,
          amountCredits: body.amountCredits,
          amountCents,
        },
      });

      return reply.code(201).send({
        orderId: order.id,
        sessionId: session.id,
        url: session.url,
        amountCredits: body.amountCredits,
        amountCents,
        currency: "usd",
      });
    } catch (err) {
      orders.markStatus(order.id, "canceled");
      app.log.error(err);
      return reply.code(502).send({
        error: "STRIPE_CHECKOUT_FAILED",
        message: err instanceof Error ? err.message : "Failed to create Stripe Checkout session.",
      });
    }
  });

  // Server-authoritative Checkout Session verification after redirect (or manual retry).
  // Calls Stripe's API directly with STRIPE_SECRET_KEY — never trusts client query params.
  // Shares the exact same idempotency key (`stripe_order:<orderId>`) as the webhook handler
  // so redirect confirmation and webhook delivery can never double-credit.
  app.post("/api/v1/billing/checkout/confirm", { preHandler: requireAuth }, async (request, reply) => {
    if (!stripeReady || !config.stripeSecretKey) {
      return reply.code(503).send({
        error: "PAYMENT_PROVIDER_UNAVAILABLE",
        message: "Stripe is not configured on this server.",
      });
    }

    const body = ConfirmCheckoutRequestSchema.parse(request.body);
    const order = orders.findByProviderSessionId(body.sessionId);
    if (!order || order.userId !== request.authSession!.userId || order.provider !== "stripe") {
      return reply.code(404).send({
        error: "NOT_FOUND",
        message: "Checkout order not found for this account.",
      });
    }

    if (order.status === "completed") {
      return {
        ok: true,
        status: "completed",
        applied: false,
        orderId: order.id,
        amountCredits: order.amountCredits,
        wallet: billing.getWallet(order.userId),
      };
    }

    let session;
    try {
      session = await retrieveStripeCheckoutSession({
        secretKey: config.stripeSecretKey,
        sessionId: body.sessionId,
        fetchImpl,
      });
    } catch (err) {
      app.log.error(err);
      return reply.code(502).send({
        error: "STRIPE_CONFIRM_FAILED",
        message: err instanceof Error ? err.message : "Failed to verify Stripe Checkout session.",
      });
    }

    if (session.status === "expired") {
      if (order.status === "pending") {
        orders.markStatus(order.id, "expired");
      }
      return {
        ok: true,
        status: "expired",
        paymentStatus: session.paymentStatus,
        applied: false,
        orderId: order.id,
        wallet: billing.getWallet(order.userId),
      };
    }

    if (session.paymentStatus !== "paid") {
      return {
        ok: true,
        status: order.status,
        paymentStatus: session.paymentStatus,
        applied: false,
        orderId: order.id,
        wallet: billing.getWallet(order.userId),
      };
    }

    const refOrderId = session.metadata.order_id ?? session.clientReferenceId ?? null;
    if (refOrderId && refOrderId !== order.id) {
      return reply.code(409).send({
        error: "ORDER_MISMATCH",
        message: "Stripe session reference does not match this order.",
      });
    }
    if (
      session.amountTotal !== order.amountCents ||
      (session.currency ?? "").toLowerCase() !== order.currency.toLowerCase()
    ) {
      return reply.code(409).send({
        error: "AMOUNT_MISMATCH",
        message: "Stripe payment amount or currency does not match this order.",
      });
    }

    const result = billing.creditTopup({
      userId: order.userId,
      amountMicrocredits: order.amountMicrocredits,
      idempotencyKey: `stripe_order:${order.id}`,
      referenceType: "stripe_checkout",
      referenceId: session.id,
      metadata: { orderId: order.id, source: "checkout_confirm" },
    });

    orders.markStatus(order.id, "completed");

    audits.record({
      actorUserId: order.userId,
      action: "billing.checkout_confirmed",
      resourceType: "wallet",
      resourceId: order.userId,
      status: "success",
      metadata: {
        provider: "stripe",
        sessionId: session.id,
        orderId: order.id,
        applied: result.applied,
        amountMicrocredits: order.amountMicrocredits,
      },
    });

    return {
      ok: true,
      status: "completed",
      applied: result.applied,
      orderId: order.id,
      amountCredits: order.amountCredits,
      wallet: result.wallet,
    };
  });

  // Official Stripe Webhook endpoint — verifies `Stripe-Signature` HMAC-SHA256 against RAW body bytes.
  app.post("/api/v1/webhooks/payments", async (request, reply) => {
    if (!webhookSecret) {
      return reply.code(503).send({
        error: "WEBHOOK_SECRET_UNCONFIGURED",
        message: "STRIPE_WEBHOOK_SECRET is not configured on the server.",
      });
    }

    const sigHeader = request.headers["stripe-signature"];
    const sigStr = typeof sigHeader === "string" ? sigHeader : undefined;
    const rawBody = request.rawBody ?? Buffer.from(JSON.stringify(request.body ?? {}), "utf8");

    const verification = verifyStripeWebhookSignature(rawBody, sigStr, webhookSecret);
    if (!verification.valid) {
      return reply.code(401).send({
        error: "INVALID_SIGNATURE",
        message: verification.reason ?? "Invalid Stripe webhook signature.",
      });
    }

    const event = (request.body ?? {}) as StripeWebhookEvent;
    if (!event.id || !event.type) {
      return reply.code(400).send({ error: "INVALID_EVENT", message: "Missing Stripe event id or type." });
    }

    if (event.type === "checkout.session.completed") {
      const obj = event.data?.object;
      const meta = obj?.metadata ?? {};
      const orderId = meta.order_id ?? obj?.client_reference_id ?? null;
      const order =
        (orderId ? orders.findById(orderId) : null) ??
        (obj?.id ? orders.findByProviderSessionId(obj.id) : null);

      const userId = order?.userId ?? meta.user_id ?? null;
      const amountMicrocredits =
        order?.amountMicrocredits ??
        (meta.amount_microcredits ? Number(meta.amount_microcredits) : 0);

      if (!userId || !Number.isInteger(amountMicrocredits) || amountMicrocredits <= 0) {
        return reply.code(400).send({
          error: "INVALID_METADATA",
          message: "Checkout session is missing valid user_id or amount_microcredits metadata.",
        });
      }

      const result = billing.creditTopup({
        userId,
        amountMicrocredits,
        idempotencyKey: order ? `stripe_order:${order.id}` : `stripe_session:${obj?.id ?? event.id}`,
        referenceType: "stripe_checkout",
        referenceId: obj?.id ?? event.id,
        metadata: { orderId: order?.id ?? null, stripeEventId: event.id },
      });

      if (order) {
        orders.markStatus(order.id, "completed");
      }

      audits.record({
        actorUserId: userId,
        action: "billing.webhook_topup",
        resourceType: "wallet",
        resourceId: userId,
        status: "success",
        metadata: {
          provider: "stripe",
          eventId: event.id,
          orderId: order?.id ?? null,
          applied: result.applied,
          amountMicrocredits,
        },
      });

      return { ok: true, received: true, applied: result.applied, wallet: result.wallet };
    }

    if (event.type === "checkout.session.expired") {
      const obj = event.data?.object;
      const orderId = obj?.metadata?.order_id ?? obj?.client_reference_id ?? null;
      const order =
        (orderId ? orders.findById(orderId) : null) ??
        (obj?.id ? orders.findByProviderSessionId(obj.id) : null);
      if (order && order.status === "pending") {
        orders.markStatus(order.id, "expired");
      }
      return { ok: true, received: true, applied: false };
    }

    return { ok: true, received: true, ignored: event.type };
  });

  // Creator pricing plan management
  app.get<{ Params: { id: string } }>("/api/v1/networks/:id/pricing-plans", async (request, reply) => {
    const net = networks.findById(request.params.id);
    if (!net) return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
    const q = request.query as { includeInactive?: string };
    return { plans: billing.listPricingPlans(net.id, q.includeInactive === "true") };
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
      if (body.billingMode !== "free" && net.visibility !== "discoverable") {
        return reply.code(422).send({
          error: "INVALID_PRICING_VISIBILITY",
          message: "Only discoverable agents can add paid pricing plans. Public and private agents must be free_local.",
        });
      }
      const plan = billing.createPricingPlan({
        networkId: net.id,
        ...body,
      });
      enforceSingleActivePlan(net.id, plan.id);
      const nextPricingMode: "free_local" | "per_execution" | "subscription" =
        body.billingMode === "free"
          ? "free_local"
          : body.billingMode === "monthly_subscription"
            ? "subscription"
            : "per_execution";
      const nextPriceMicrocredits = body.billingMode === "free" ? 0 : body.basePriceMicrocredits;
      const bumpedVersion = autoBumpVersionForPriceChange(net.id, nextPricingMode, nextPriceMicrocredits);
      return reply.code(201).send({ plan, bumpedVersion });
    },
  );

  app.patch<{ Params: { id: string; planId: string } }>(
    "/api/v1/networks/:id/pricing-plans/:planId",
    { preHandler: [requireAuth, requireRole(["developer", "admin"])] },
    async (request, reply) => {
      const net = networks.findById(request.params.id);
      if (!net || net.ownerUserId !== request.authSession!.userId) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
      }
      const body = PricingPlanUpdateSchema.parse(request.body);
      const nextBillingMode = body.billingMode;
      if (nextBillingMode && nextBillingMode !== "free" && net.visibility !== "discoverable") {
        return reply.code(422).send({
          error: "INVALID_PRICING_VISIBILITY",
          message: "Only discoverable agents can use paid pricing plans. Public and private agents must be free_local.",
        });
      }
      const updated = billing.updatePricingPlan(request.params.planId, net.id, body);
      if (!updated) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Pricing plan not found." });
      }
      if (updated.isActive) {
        enforceSingleActivePlan(net.id, updated.id);
      }
      let bumpedVersion: string | null = null;
      const priceTouched =
        body.basePriceMicrocredits !== undefined ||
        body.billingMode !== undefined ||
        body.per1kInputMicrocredits !== undefined ||
        body.per1kOutputMicrocredits !== undefined ||
        body.toolCallMicrocredits !== undefined;
      if (updated.isActive && priceTouched) {
        const nextPricingMode: "free_local" | "per_execution" | "subscription" =
          updated.billingMode === "free"
            ? "free_local"
            : updated.billingMode === "monthly_subscription"
              ? "subscription"
              : "per_execution";
        const nextPriceMicrocredits =
          updated.billingMode === "free" ? 0 : updated.basePriceMicrocredits;
        bumpedVersion = autoBumpVersionForPriceChange(net.id, nextPricingMode, nextPriceMicrocredits);
      }
      return { plan: updated, bumpedVersion };
    },
  );

  app.delete<{ Params: { id: string; planId: string } }>(
    "/api/v1/networks/:id/pricing-plans/:planId",
    { preHandler: [requireAuth, requireRole(["developer", "admin"])] },
    async (request, reply) => {
      const net = networks.findById(request.params.id);
      if (!net || net.ownerUserId !== request.authSession!.userId) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
      }
      const ok = billing.deactivatePricingPlan(request.params.planId, net.id);
      if (!ok) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Pricing plan not found." });
      }
      return { ok: true };
    },
  );

  // Live Subscriptions (Mesh Credits debit + monthly allowance tracking)
  app.post<{ Params: { slug: string } }>(
    "/api/v1/networks/:slug/subscribe",
    { preHandler: requireAuth },
    async (request, reply) => {
      const net = networks.findBySlug(request.params.slug);
      if (!net || net.status !== "published") {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Published network not found." });
      }
      const body = SubscribeRequestSchema.parse(request.body);
      const commissionBps = Number(settings.getAll().platform_commission_bps ?? 1500);
      try {
        const subscription = billing.subscribeWithCredits({
          userId: request.authSession!.userId,
          networkId: net.id,
          creatorUserId: net.ownerUserId,
          planId: body.planId,
          commissionBps,
        });
        audits.record({
          actorUserId: request.authSession!.userId,
          action: "billing.subscription_created",
          resourceType: "subscription",
          resourceId: subscription.id,
          status: "success",
          metadata: { networkSlug: net.slug, planId: body.planId },
        });
        return reply.code(201).send({
          subscription,
          wallet: billing.getWallet(request.authSession!.userId),
        });
      } catch (err) {
        if (err instanceof InsufficientCreditsError) {
          return reply.code(402).send({ error: err.code, message: err.message });
        }
        return reply.code(409).send({
          error: "SUBSCRIPTION_ERROR",
          message: err instanceof Error ? err.message : "Could not create subscription.",
        });
      }
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/v1/subscriptions/:id/cancel",
    { preHandler: requireAuth },
    async (request, reply) => {
      const ok = billing.cancelSubscription(request.params.id, request.authSession!.userId);
      if (!ok) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Active subscription not found." });
      }
      audits.record({
        actorUserId: request.authSession!.userId,
        action: "billing.subscription_canceled",
        resourceType: "subscription",
        resourceId: request.params.id,
        status: "success",
      });
      return { ok: true };
    },
  );

  // Creator Payouts (atomic wallet deduction on request, refund on admin rejection)
  app.get(
    "/api/v1/billing/payouts",
    { preHandler: [requireAuth, requireRole(["developer", "admin"])] },
    async (request) => {
      return { payouts: billing.listCreatorPayouts(request.authSession!.userId) };
    },
  );

  app.post(
    "/api/v1/billing/payouts",
    { preHandler: [requireAuth, requireRole(["developer", "admin"])] },
    async (request, reply) => {
      const body = PayoutRequestSchema.parse(request.body);
      const amountMicrocredits = body.amountCredits * 1_000_000;
      const amountCents = body.amountCredits * config.creditPriceUsdCents;
      try {
        const payout = billing.requestPayout({
          creatorUserId: request.authSession!.userId,
          amountMicrocredits,
          amountCents,
          payoutMethod: body.payoutMethod,
          destinationLabel: body.destinationLabel,
          notes: body.notes,
        });
        audits.record({
          actorUserId: request.authSession!.userId,
          action: "billing.payout_requested",
          resourceType: "creator_payout",
          resourceId: payout.id,
          status: "success",
          metadata: { amountCredits: body.amountCredits, payoutMethod: body.payoutMethod },
        });
        return reply.code(201).send({
          payout,
          wallet: billing.getWallet(request.authSession!.userId),
        });
      } catch (err) {
        if (err instanceof InsufficientCreditsError) {
          return reply.code(402).send({ error: err.code, message: err.message });
        }
        throw err;
      }
    },
  );

  app.get(
    "/api/v1/admin/payouts",
    { preHandler: [requireAuth, requireRole(["admin"])] },
    async (request) => {
      const q = request.query as { status?: "requested" | "approved" | "paid" | "rejected" };
      const valid =
        q.status === "requested" || q.status === "approved" || q.status === "paid" || q.status === "rejected"
          ? q.status
          : undefined;
      return { payouts: billing.listAllPayouts(valid) };
    },
  );

  app.patch<{ Params: { id: string } }>(
    "/api/v1/admin/payouts/:id",
    { preHandler: [requireAuth, requireRole(["admin"])] },
    async (request, reply) => {
      const body = AdminPayoutUpdateSchema.parse(request.body);
      try {
        const updated = billing.processPayout({
          payoutId: request.params.id,
          adminUserId: request.authSession!.userId,
          status: body.status,
          notes: body.notes,
          stripeTransferId: body.stripeTransferId,
        });
        if (!updated) {
          return reply.code(404).send({ error: "NOT_FOUND", message: "Payout request not found." });
        }
        audits.record({
          actorUserId: request.authSession!.userId,
          action: "admin.payout_processed",
          resourceType: "creator_payout",
          resourceId: updated.id,
          status: "success",
          metadata: { newStatus: body.status },
        });
        return { payout: updated };
      } catch (err) {
        return reply.code(409).send({
          error: "PAYOUT_FINALIZED",
          message: err instanceof Error ? err.message : "Payout cannot be updated.",
        });
      }
    },
  );
}
