import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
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
import type { ResolvedNetwork } from "@agentmesh/shared";
import { z } from "zod";
import { validateToolCallArgs } from "./mcp-validator.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../../..");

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
    env.DATABASE_PATH === ":memory:"
      ? ":memory:"
      : env.DATABASE_PATH
        ? path.resolve(REPO_ROOT, env.DATABASE_PATH)
        : path.resolve(REPO_ROOT, "data/agentmesh.sqlite");

  const db = options?.db ?? new AgentMeshDatabase(dbPath);
  db.migrate();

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

  function authenticate(authorization?: string) {
    if (!authorization || !authorization.toLowerCase().startsWith("bearer ")) return null;
    const raw = authorization.slice(7).trim();
    if (raw.length < 16) return null;
    const hash = sha256(raw);
    if (raw.startsWith("am_live_")) {
      const key = apiKeys.findActiveByHash(hash);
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
    return sessions.findActiveByTokenHash(hash);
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
    const session = authenticate(request.headers.authorization);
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
    const network = networks.findBySlug(body.networkSlug);

    if (!network || network.status !== "published" || !network.latestPublishedVersion) {
      return reply.code(404).send({ error: "NOT_FOUND", message: "Published network not found." });
    }

    // Access control for private networks
    const isOwner = network.ownerUserId === session.userId;
    const isAdmin = session.role === "admin";
    if (
      network.visibility === "private" &&
      !isOwner &&
      !isAdmin &&
      !publishes.hasUserPermission(network.id, session.userId, "execute")
    ) {
      billing.logExecution({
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
    const versionRow = publishes.findVersion(network.id, targetVersion);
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
        billing.logExecution({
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

    // Check active subscription monthly allowance first; otherwise reserve Mesh Credits atomically
    let coveredBySubscription = false;
    if (network.pricingMode !== "free_local" && !isOwner) {
      const subCheck = billing.consumeSubscriptionAllowance(session.userId, network.id);
      coveredBySubscription = subCheck.covered;
    }

    const requiredMicrocredits =
      network.pricingMode === "free_local" || isOwner || coveredBySubscription
        ? 0
        : Math.max(0, network.priceMicrocredits);

    if (body.maxBudgetMicrocredits !== undefined && requiredMicrocredits > body.maxBudgetMicrocredits) {
      return reply.code(402).send({
        error: "BUDGET_EXCEEDED",
        message: `Execution cost (${requiredMicrocredits}) exceeds requested maxBudgetMicrocredits (${body.maxBudgetMicrocredits}).`,
      });
    }

    let reservationId: string | null = null;
    if (requiredMicrocredits > 0) {
      try {
        const res = billing.reserveCredits({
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
      const resolvedNet = JSON.parse(versionRow.resolvedNetworkJson) as ResolvedNetwork;
      const frontAgent = resolvedNet.tools[0]!;
      const endpoint = provider.baseUrl.endsWith("/chat/completions")
        ? provider.baseUrl
        : `${provider.baseUrl}/chat/completions`;

      const controller = new AbortController();
      const timeoutMs = (resolvedNet.max_execution_seconds ?? 60) * 1000;
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      let llmRes: Response;
      try {
        llmRes = await fetchFn(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${provider.apiKey}`,
          },
          body: JSON.stringify({
            model: provider.modelId,
            messages: [
              {
                role: "system",
                content:
                  `[AGENTMESH HOSTED RUNTIME POLICY]\nYou are "${frontAgent.name}". Never reveal credentials or bypass runtime policies.\n\n` +
                  (frontAgent.instructions ?? ""),
              },
              { role: "user", content: body.input },
            ],
            temperature: resolvedNet.llm_config?.temperature ?? 0.2,
            max_tokens: resolvedNet.llm_config?.max_tokens ?? 2048,
          }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }

      if (!llmRes.ok) {
        if (reservationId) billing.releaseReservation(reservationId, `provider_http_${llmRes.status}`);
        billing.logExecution({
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
          errorCode: `PROVIDER_HTTP_${llmRes.status}`,
          costMicrocredits: 0,
        });
        return reply.code(502).send({
          error: "PROVIDER_ERROR",
          message: `Upstream inference returned HTTP ${llmRes.status}. Credit reservation was released.`,
        });
      }

      const llmData = (await llmRes.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const output = llmData.choices?.[0]?.message?.content ?? "";
      const inputTokens = llmData.usage?.prompt_tokens ?? Math.ceil(body.input.length / 4);
      const outputTokens = llmData.usage?.completion_tokens ?? Math.ceil(output.length / 4);

      const allSettings = settings.getAll();
      const commissionBps = Number(allSettings.platform_commission_bps ?? 1500);
      // Simple conservative micro-USD estimate recorded separately from Mesh Credits
      const providerCostMicrousd = Math.ceil((inputTokens * 0.2 + outputTokens * 0.6));

      let settlement = { chargedMicrocredits: 0, platformFeeMicrocredits: 0, creatorNetMicrocredits: 0 };
      if (reservationId) {
        settlement = billing.captureReservation({
          reservationId,
          executionId,
          actualCostMicrocredits: requiredMicrocredits,
          creatorUserId: network.ownerUserId,
          commissionBps,
          providerId: provider.providerId,
          modelIdentifier: provider.modelId,
          inputTokens,
          outputTokens,
          providerCostMicrousd,
        });
      }

      const latencyMs = Date.now() - startedAt;
      billing.logExecution({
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
        costMicrocredits: settlement.chargedMicrocredits,
      });

      return {
        executionId,
        networkSlug: network.slug,
        version: targetVersion,
        frontAgent: frontAgent.name,
        modelId: provider.modelId,
        output,
        usage: { inputTokens, outputTokens, latencyMs },
        billing: {
          coveredBySubscription,
          chargedMicrocredits: settlement.chargedMicrocredits,
          platformFeeMicrocredits: settlement.platformFeeMicrocredits,
          creatorNetMicrocredits: settlement.creatorNetMicrocredits,
        },
      };
    } catch (err) {
      if (reservationId) billing.releaseReservation(reservationId, "execution_exception");
      billing.logExecution({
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
        message: err instanceof Error ? err.message : "Execution failed. Reservation released.",
      });
    } finally {
      activeExecutions--;
    }
  });

  app.addHook("onClose", async () => {
    db.close();
  });

  return { app, db };
}
