import crypto from "node:crypto";
import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import {
  AgentMeshDatabase,
  ApiKeyRepository,
  BillingRepository,
  InsufficientCreditsError,
  NetworkRepository,
  PlatformSettingsRepository,
  PublishRepository,
  SessionRepository,
} from "@agentmesh/db";
import { inspectModelProviders } from "@agentmesh/model-router";
import {
  calculateDynamicExecutionCost,
  DEFAULT_COMMISSION_BPS,
  DEFAULT_MARGIN_MULTIPLIER,
  DEFAULT_MICROCREDITS_PER_USD,
  estimateMaxReservation,
  LinksManifestSchema,
  type CreatorPlanRates,
  type ResolvedNetwork,
} from "@agentmesh/shared";
import { z } from "zod";
import { validateToolCallArgs } from "./mcp-validator.js";
import { runHostedOrchestration } from "./orchestrator.js";

const ExecuteRequestSchema = z
  .object({
    networkSlug: z.string().min(1).max(120),
    version: z.string().min(1).max(64).optional(),
    input: z.string().min(1).max(32_000),
    modelTier: z.enum(["primary", "premium", "byok"]).default("primary"),
    idempotencyKey: z.string().min(4).max(128).optional(),
    maxBudgetMicrocredits: z.number().int().min(0).max(100_000_000).optional(),
  })
  .strict();

const ValidateToolSchema = z
  .object({
    toolName: z.string().min(1).max(120),
    schema: z.record(z.unknown()),
    args: z.record(z.unknown()),
    isWriteOperation: z.boolean().default(false),
    writeConfirmed: z.boolean().default(false),
    idempotencyKey: z.string().optional(),
    allowedTools: z.array(z.string()).optional(),
  })
  .strict();

function sha256(val: string): string {
  return crypto.createHash("sha256").update(val, "utf8").digest("hex");
}

function resolvePlatformProvider(
  tier: "primary" | "premium",
  env: NodeJS.ProcessEnv,
): { available: boolean; baseUrl: string; apiKey: string; modelId: string; providerId: string; reason?: string } {
  if (tier === "primary") {
    const apiKey = env.DEEPSEEK_API_KEY?.trim() ?? "";
    const baseUrl = (env.DEEPSEEK_BASE_URL?.trim() || "https://api.deepseek.com").replace(/\/+$/, "");
    const modelId = env.DEEPSEEK_MODEL_ID?.trim() || "deepseek-flash";
    if (!apiKey) {
      return {
        available: false,
        baseUrl,
        apiKey,
        modelId,
        providerId: "deepseek-flash",
        reason: "DEEPSEEK_API_KEY is not configured on the hosted runtime.",
      };
    }
    return { available: true, baseUrl, apiKey, modelId, providerId: "deepseek-flash" };
  }

  const apiKey = env.OSS_120B_API_KEY?.trim() ?? "";
  const baseUrl = (env.OSS_120B_BASE_URL?.trim() ?? "").replace(/\/+$/, "");
  const modelId = env.OSS_120B_MODEL_ID?.trim() || "openai/gpt-oss-120b";
  if (!apiKey || !baseUrl) {
    return {
      available: false,
      baseUrl,
      apiKey,
      modelId,
      providerId: "oss-120b",
      reason: "OSS_120B_API_KEY and OSS_120B_BASE_URL are not configured on the hosted runtime.",
    };
  }
  return { available: true, baseUrl, apiKey, modelId, providerId: "oss-120b" };
}

export async function buildHostedApp(options?: {
  db?: AgentMeshDatabase;
  env?: NodeJS.ProcessEnv;
  maxConcurrent?: number;
  fetchImpl?: typeof fetch;
}) {
  const env = options?.env ?? process.env;
  const dbPath =
    env.MONGODB_URI?.trim() ||
    env.DATABASE_URL?.trim() ||
    (env.DATABASE_PATH === ":memory:"
      ? ":memory:"
      : "mongodb://127.0.0.1:27017/agentmesh?directConnection=true");

  const db = options?.db ?? new AgentMeshDatabase(dbPath, env.MONGODB_DB_NAME);
  await db.migrate();

  const sessions = new SessionRepository(db);
  const apiKeys = new ApiKeyRepository(db);
  const networks = new NetworkRepository(db);
  const publishes = new PublishRepository(db);
  const billing = new BillingRepository(db);
  const settings = new PlatformSettingsRepository(db);
  const fetchFn = options?.fetchImpl ?? fetch;

  const maxConcurrent = options?.maxConcurrent ?? Number(env.MAX_CONCURRENT_EXECUTIONS ?? 16);
  let activeExecutions = 0;

  const corsAllowed = (env.CORS_ALLOWED_ORIGINS ?? "http://localhost:5173,http://127.0.0.1:5173")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const app = Fastify({ logger: env.NODE_ENV === "test" ? false : true, bodyLimit: 512 * 1024 });
  await app.register(helmet);
  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin || corsAllowed.includes(origin)) cb(null, true);
      else cb(null, false);
    },
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization", "X-Byok-Base-Url", "X-Byok-Api-Key", "X-Byok-Model-Id"],
  });
  await app.register(rateLimit, { max: 60, timeWindow: 60_000 });

  async function authenticate(authorization?: string) {
    if (!authorization || !authorization.toLowerCase().startsWith("bearer ")) return null;
    const raw = authorization.slice(7).trim();
    if (raw.length < 16) return null;
    const hash = sha256(raw);
    if (raw.startsWith("am_live_")) {
      const key = await apiKeys.findActiveByHash(hash);
      if (!key) return null;
      return {
        sessionId: key.apiKeyId,
        userId: key.userId,
        email: key.email,
        displayName: key.displayName,
        role: key.role,
        expiresAt: "",
      };
    }
    return await sessions.findActiveByTokenHash(hash);
  }

  app.get("/health", async () => ({
    service: "agentmesh-hosted-runtime",
    status: "ok",
    phase: 5,
    activeExecutions,
    maxConcurrent,
    providers: inspectModelProviders(env),
  }));

  app.post("/v1/mcp/validate-tool-call", async (request, reply) => {
    const body = ValidateToolSchema.parse(request.body);
    const result = validateToolCallArgs({
      toolName: body.toolName,
      schema: body.schema as Parameters<typeof validateToolCallArgs>[0]["schema"],
      args: body.args,
      isWriteOperation: body.isWriteOperation,
      writeConfirmed: body.writeConfirmed,
      idempotencyKey: body.idempotencyKey,
      allowedTools: body.allowedTools,
    });
    return reply.code(result.valid ? 200 : 422).send(result);
  });

  app.post("/v1/execute", async (request, reply) => {
    const session = await authenticate(request.headers.authorization);
    if (!session) {
      return reply.code(401).send({ error: "UNAUTHORIZED", message: "Bearer session token required." });
    }

    if (activeExecutions >= maxConcurrent) {
      return reply.code(429).send({
        error: "CONCURRENCY_LIMIT",
        message: "Hosted runtime is at maximum concurrency. Retry shortly.",
      });
    }

    const body = ExecuteRequestSchema.parse(request.body);
    const executionId = crypto.randomUUID();
    const startedAt = Date.now();
    const network = await networks.findBySlug(body.networkSlug);

    if (!network || network.status !== "published" || !network.latestPublishedVersion) {
      return reply.code(404).send({ error: "NOT_FOUND", message: "Published network not found." });
    }

    const isOwner = network.ownerUserId === session.userId;
    const isAdmin = session.role === "admin";
    if (
      network.visibility === "private" &&
      !isOwner &&
      !isAdmin &&
      !(await publishes.hasUserPermission(network.id, session.userId, "execute"))
    ) {
      await billing.logExecution({
        executionId,
        networkId: network.id,
        networkVersion: network.latestPublishedVersion,
        callerUserId: session.userId,
        runtimeMode: "hosted_authenticated",
        modelId: null,
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: Date.now() - startedAt,
        status: "unauthorized",
        errorCode: "FORBIDDEN",
        costMicrocredits: 0,
      });
      return reply.code(403).send({ error: "FORBIDDEN", message: "You lack execute permission for this network." });
    }

    const targetVersion = body.version ?? network.latestPublishedVersion;
    const versionRow = await publishes.findVersion(network.id, targetVersion);
    if (!versionRow) {
      return reply.code(404).send({ error: "VERSION_NOT_FOUND", message: `Version ${targetVersion} not found.` });
    }

    // Resolve inference provider (ephemeral BYOK headers NEVER persisted or logged!)
    let provider: {
      baseUrl: string;
      apiKey: string;
      modelId: string;
      providerId: string;
    };

    if (body.modelTier === "byok") {
      const bUrl = String(request.headers["x-byok-base-url"] ?? "").trim().replace(/\/+$/, "");
      const bKey = String(request.headers["x-byok-api-key"] ?? "").trim();
      const bModel = String(request.headers["x-byok-model-id"] ?? "").trim();
      if (!bUrl || !bKey || !bModel) {
        return reply.code(400).send({
          error: "BYOK_HEADERS_MISSING",
          message: "Hosted BYOK requires X-Byok-Base-Url, X-Byok-Api-Key, and X-Byok-Model-Id headers.",
        });
      }
      provider = { baseUrl: bUrl, apiKey: bKey, modelId: bModel, providerId: "byok" };
    } else {
      const resolved = resolvePlatformProvider(body.modelTier, env);
      if (!resolved.available) {
        await billing.logExecution({
          executionId,
          networkId: network.id,
          networkVersion: targetVersion,
          callerUserId: session.userId,
          runtimeMode: "hosted_authenticated",
          modelId: resolved.modelId,
          inputTokens: 0,
          outputTokens: 0,
          latencyMs: Date.now() - startedAt,
          status: "unavailable",
          errorCode: "MODEL_PROVIDER_UNAVAILABLE",
          costMicrocredits: 0,
        });
        return reply.code(503).send({
          error: "MODEL_PROVIDER_UNAVAILABLE",
          message: resolved.reason ?? "Model provider is unavailable.",
        });
      }
      provider = resolved;
    }

    let coveredBySubscription = false;
    if (network.pricingMode !== "free_local" && !isOwner) {
      const subCheck = await billing.consumeSubscriptionAllowance(session.userId, network.id);
      coveredBySubscription = subCheck.covered;
    }

    const resolvedNet = JSON.parse(versionRow.resolvedNetworkJson) as ResolvedNetwork;
    const frontAgent = resolvedNet.tools[0]!;
    const agentCount = Math.max(1, resolvedNet.tools.length);
    const maxOutputTokens = Math.max(64, Math.min(4_096, resolvedNet.llm_config?.max_tokens ?? 2_048));
    const estimatedInputTokens = Math.max(
      32,
      Math.ceil((body.input.length + (frontAgent.instructions?.length ?? 0)) / 3) + 64,
    );

    const activePlans = await billing.listPricingPlans(network.id, false);
    const usagePlanRow =
      activePlans.find((p) => p.billingMode === "usage_based") ??
      activePlans.find((p) => p.billingMode === "per_invocation") ??
      activePlans.find((p) => p.billingMode === "free") ??
      null;

    // Strict subscription gate: subscription-only networks require an active subscription
    // unless the creator explicitly configured a pay-per-run / usage fallback plan.
    if (
      network.pricingMode === "subscription" &&
      !isOwner &&
      !coveredBySubscription &&
      !usagePlanRow
    ) {
      return reply.code(402).send({
        error: "SUBSCRIPTION_REQUIRED",
        message:
          "This agent requires an active monthly subscription. Open its Marketplace Details page to subscribe before running.",
      });
    }
    const activePlan: CreatorPlanRates | null = usagePlanRow
      ? {
          billingMode: usagePlanRow.billingMode,
          basePriceMicrocredits: usagePlanRow.basePriceMicrocredits,
          per1kInputMicrocredits: usagePlanRow.per1kInputMicrocredits,
          per1kOutputMicrocredits: usagePlanRow.per1kOutputMicrocredits,
          toolCallMicrocredits: usagePlanRow.toolCallMicrocredits,
        }
      : null;

    const allSettings = await settings.getAll();
    const commissionBps = Number(allSettings.platform_commission_bps ?? DEFAULT_COMMISSION_BPS);
    const microcreditsPerUsd = Number(allSettings.microcredits_per_usd ?? DEFAULT_MICROCREDITS_PER_USD);
    const marginMultiplier = Number(
      allSettings.platform_margin_multiplier ?? env.PLATFORM_MARGIN_MULTIPLIER ?? DEFAULT_MARGIN_MULTIPLIER,
    );

    // Compute conservative upfront hold using model rate card, complexity, and creator plan
    const reservationEstimate = estimateMaxReservation({
      modelTier: body.modelTier,
      inputTokens: estimatedInputTokens,
      maxOutputTokens,
      agentCount,
      networkPriceMicrocredits: network.priceMicrocredits,
      networkPricingMode: network.pricingMode,
      activePlan,
      isOwner,
      coveredBySubscription,
      commissionBps,
      microcreditsPerUsd,
      marginMultiplier,
    });

    const requiredMicrocredits = reservationEstimate.totalChargedMicrocredits;

    if (body.maxBudgetMicrocredits !== undefined && requiredMicrocredits > body.maxBudgetMicrocredits) {
      return reply.code(402).send({
        error: "BUDGET_EXCEEDED",
        message: `Estimated max execution hold (${requiredMicrocredits} microcredits) exceeds maxBudgetMicrocredits (${body.maxBudgetMicrocredits}).`,
      });
    }

    let reservationId: string | null = null;
    if (requiredMicrocredits > 0) {
      try {
        const res = await billing.reserveCredits({
          userId: session.userId,
          networkId: network.id,
          amountMicrocredits: requiredMicrocredits,
          idempotencyKey: body.idempotencyKey ? `res:${body.idempotencyKey}` : `res:${executionId}`,
        });
        reservationId = res.reservationId;
      } catch (err) {
        if (err instanceof InsufficientCreditsError) {
          return reply.code(402).send({ error: err.code, message: err.message });
        }
        throw err;
      }
    }

    activeExecutions++;
    try {
      const parsedLinks = versionRow.linksJson
        ? LinksManifestSchema.safeParse(JSON.parse(versionRow.linksJson))
        : null;
      if (parsedLinks && !parsedLinks.success) {
        app.log.warn(
          { slug: network.slug, version: targetVersion, issues: parsedLinks.error.issues },
          "links.json failed LinksManifestSchema validation",
        );
      }
      const linksManifest = parsedLinks?.success ? parsedLinks.data : null;

      const orchestration = await runHostedOrchestration({
        rootSlug: network.slug,
        resolvedNet,
        links: linksManifest,
        userInput: body.input,
        provider: {
          baseUrl: provider.baseUrl,
          apiKey: provider.apiKey,
          modelId: provider.modelId,
        },
        maxOutputTokens,
        maxSteps: Math.max(1, Math.min(32, resolvedNet.max_steps ?? 16)),
        maxDelegationDepth: Math.max(1, Math.min(8, network.maxDelegationDepth ?? 3)),
        maxTotalTokens: Math.max(1_024, Math.min(128_000, (resolvedNet.llm_config?.max_tokens ?? 2_048) * 24)),
        timeoutMs: (resolvedNet.max_execution_seconds ?? 60) * 1000,
        nodeEnv: env.NODE_ENV ?? "development",
        fetchImpl: fetchFn,
        peerLookup: {
          findPublishedBySlug: async (peerSlug) => {
            const pNet = await networks.findBySlug(peerSlug);
            if (!pNet || pNet.status !== "published" || !pNet.latestPublishedVersion) return null;
            const pVer = await publishes.findVersion(pNet.id, pNet.latestPublishedVersion);
            if (!pVer) return null;
            const pLinksRaw = pVer.linksJson ? LinksManifestSchema.safeParse(JSON.parse(pVer.linksJson)) : null;
            return {
              id: pNet.id,
              slug: pNet.slug,
              ownerUserId: pNet.ownerUserId,
              visibility: pNet.visibility,
              pricingMode: pNet.pricingMode,
              priceMicrocredits: pNet.priceMicrocredits,
              latestPublishedVersion: pNet.latestPublishedVersion,
              resolvedNetwork: JSON.parse(pVer.resolvedNetworkJson) as ResolvedNetwork,
              links: pLinksRaw?.success ? pLinksRaw.data : null,
            };
          },
          canCallerExecute: async (peerNetworkId, peerOwnerUserId, peerVisibility) => {
            if (peerVisibility !== "private") return true;
            if (isAdmin || peerOwnerUserId === session.userId) return true;
            return await publishes.hasUserPermission(peerNetworkId, session.userId, "execute");
          },
        },
      });

      const output = orchestration.output;
      const inputTokens = orchestration.inputTokens;
      const outputTokens = orchestration.outputTokens;
      const toolCalls = orchestration.toolCalls;

      // Compute exact dynamic charge using actual tokens, model rate card, complexity & margin guard
      const pricing = calculateDynamicExecutionCost({
        modelTier: body.modelTier,
        inputTokens,
        outputTokens,
        toolCalls,
        agentCount,
        networkPriceMicrocredits: network.priceMicrocredits,
        networkPricingMode: network.pricingMode,
        activePlan,
        isOwner,
        coveredBySubscription,
        commissionBps,
        microcreditsPerUsd,
        marginMultiplier,
      });

      let settlement = {
        chargedMicrocredits: 0,
        platformFeeMicrocredits: 0,
        creatorNetMicrocredits: 0,
        refundedHoldMicrocredits: 0,
      };
      if (reservationId) {
        settlement = await billing.captureReservation({
          reservationId,
          executionId,
          actualCostMicrocredits: pricing.totalChargedMicrocredits,
          creatorUserId: network.ownerUserId,
          commissionBps,
          providerId: provider.providerId,
          modelIdentifier: provider.modelId,
          inputTokens,
          outputTokens,
          providerCostMicrousd: pricing.totalDirectCostMicrousd,
          explicitPlatformFeeMicrocredits: pricing.totalPlatformFeeMicrocredits,
          explicitCreatorNetMicrocredits: pricing.creatorNetMicrocredits,
          metadata: {
            modelTier: body.modelTier,
            toolCalls,
            complexityMultiplier: pricing.complexityMultiplier,
            marginMultiplier: pricing.marginMultiplier,
            platformComputeFeeMicrocredits: pricing.platformComputeFeeMicrocredits,
            creatorFeeMicrocredits: pricing.creatorFeeMicrocredits,
            estimatedProfitMicrocredits: pricing.estimatedProfitMicrocredits,
          },
        });
      }

      // Settle creator fees atomically for any delegated paid AgentMesh peer agents called
      const peerSettlements: Array<{
        slug: string;
        chargedMicrocredits: number;
        platformFeeMicrocredits: number;
        creatorNetMicrocredits: number;
      }> = [];
      let totalPeerCharged = 0;
      let totalPeerPlatformFee = 0;
      for (const dp of orchestration.delegatedPeers) {
        if (dp.pricingMode === "free_local" || dp.priceMicrocredits <= 0) continue;
        if (dp.ownerUserId === session.userId) continue;
        const ps = await billing.settleDelegatedPeerFee({
          callerUserId: session.userId,
          peerNetworkId: dp.networkId,
          peerCreatorUserId: dp.ownerUserId,
          executionId,
          peerSlug: dp.slug,
          grossMicrocredits: dp.priceMicrocredits,
          commissionBps,
        });
        if (ps.chargedMicrocredits > 0) {
          totalPeerCharged += ps.chargedMicrocredits;
          totalPeerPlatformFee += ps.platformFeeMicrocredits;
          peerSettlements.push({ slug: dp.slug, ...ps });
        }
      }

      const latencyMs = Date.now() - startedAt;
      const grandTotalCharged = settlement.chargedMicrocredits + totalPeerCharged;
      await billing.logExecution({
        executionId,
        networkId: network.id,
        networkVersion: targetVersion,
        callerUserId: session.userId,
        runtimeMode: "hosted_authenticated",
        modelId: provider.modelId,
        inputTokens,
        outputTokens,
        latencyMs,
        status: "success",
        costMicrocredits: grandTotalCharged,
      });

      return {
        executionId,
        networkSlug: network.slug,
        version: targetVersion,
        frontAgent: frontAgent.name,
        modelId: provider.modelId,
        output,
        usage: { inputTokens, outputTokens, latencyMs, toolCalls },
        trace: orchestration.trace,
        billing: {
          coveredBySubscription,
          reservedMicrocredits: requiredMicrocredits,
          refundedHoldMicrocredits: settlement.refundedHoldMicrocredits,
          chargedMicrocredits: grandTotalCharged,
          platformFeeMicrocredits: settlement.platformFeeMicrocredits + totalPeerPlatformFee,
          creatorNetMicrocredits: settlement.creatorNetMicrocredits,
          peerSettlements,
          breakdown: pricing,
        },
      };
    } catch (err) {
      if (reservationId) await billing.releaseReservation(reservationId, "execution_exception");
      const errMsg = err instanceof Error ? err.message : "Execution failed. Reservation released.";
      const providerHttpMatch = /^PROVIDER_HTTP_(\d+)$/.exec(errMsg);
      if (providerHttpMatch) {
        const status = providerHttpMatch[1];
        await billing.logExecution({
          executionId,
          networkId: network.id,
          networkVersion: targetVersion,
          callerUserId: session.userId,
          runtimeMode: "hosted_authenticated",
          modelId: provider.modelId,
          inputTokens: 0,
          outputTokens: 0,
          latencyMs: Date.now() - startedAt,
          status: "error",
          errorCode: `PROVIDER_HTTP_${status}`,
          costMicrocredits: 0,
        });
        return reply.code(502).send({
          error: "PROVIDER_ERROR",
          message: `Upstream inference returned HTTP ${status}. Credit reservation was released.`,
        });
      }
      await billing.logExecution({
        executionId,
        networkId: network.id,
        networkVersion: targetVersion,
        callerUserId: session.userId,
        runtimeMode: "hosted_authenticated",
        modelId: provider.modelId,
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: Date.now() - startedAt,
        status: "error",
        errorCode: "EXECUTION_FAILED",
        costMicrocredits: 0,
      });
      return reply.code(500).send({
        error: "EXECUTION_FAILED",
        message: errMsg,
      });
    } finally {
      activeExecutions--;
    }
  });

  app.addHook("onClose", async () => {
    await db.close();
  });

  return { app, db };
}
