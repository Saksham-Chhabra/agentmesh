import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { PlaygroundRepository, type AgentMeshDatabase } from "@agentmesh/db";
import { z } from "zod";
import type { AppConfig } from "../config.js";

const SaveTurnSchema = z
  .object({
    threadId: z.string().trim().min(1).max(128).optional(),
    mode: z.enum(["browser", "hosted"]),
    networkSlug: z.string().trim().max(160).default(""),
    manifestUrl: z.string().trim().max(512).default(""),
    modelId: z.string().trim().max(160).default(""),
    userPrompt: z.string().min(1).max(32_000),
    assistantOutput: z.string().max(128_000),
    chargedMicrocredits: z.number().int().min(0).max(1_000_000_000).nullable().optional(),
    coveredBySubscription: z.boolean().optional(),
  })
  .strict();

const HostedExecuteSchema = z
  .object({
    networkSlug: z.string().trim().min(1).max(120),
    version: z.string().trim().min(1).max(64).optional(),
    input: z.string().min(1).max(32_000),
    modelTier: z.enum(["primary", "premium", "byok"]).default("primary"),
    apiKeyOverride: z.string().trim().min(16).max(256).optional(),
    byok: z
      .object({
        baseUrl: z.string().trim().url().max(300),
        modelId: z.string().trim().min(1).max(160),
        apiKey: z.string().trim().max(400).optional(),
      })
      .optional(),
  })
  .strict();

export function registerPlaygroundRoutes(
  app: FastifyInstance,
  deps: {
    db: AgentMeshDatabase;
    config: AppConfig;
    fetchImpl?: typeof fetch;
    requireAuth: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  },
): void {
  const repo = new PlaygroundRepository(deps.db);
  const fetchFn = deps.fetchImpl ?? fetch;
  const hostedBase = (deps.config.env.HOSTED_RUNTIME_URL?.trim() || "http://127.0.0.1:4100").replace(
    /\/+$/,
    "",
  );

  app.get("/api/v1/playground/threads", { preHandler: deps.requireAuth }, async (request) => {
    const q = request.query as { limit?: string };
    const limit = q.limit ? Number(q.limit) : 100;
    const threads = await repo.listThreadsByUser(
      request.authSession!.userId,
      Number.isFinite(limit) ? limit : 100,
    );
    return { threads };
  });

  app.get<{ Params: { id: string } }>(
    "/api/v1/playground/threads/:id",
    { preHandler: deps.requireAuth },
    async (request, reply) => {
      const thread = await repo.getThreadWithMessages(request.authSession!.userId, request.params.id);
      if (!thread) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Chat thread not found." });
      }
      return { thread };
    },
  );

  app.post("/api/v1/playground/turns", { preHandler: deps.requireAuth }, async (request, reply) => {
    const body = SaveTurnSchema.parse(request.body);
    try {
      const thread = await repo.appendTurn(request.authSession!.userId, body);
      return reply.code(201).send({ thread });
    } catch (err) {
      if (err instanceof Error && err.message === "THREAD_FORBIDDEN") {
        return reply.code(403).send({ error: "FORBIDDEN", message: "You do not own this chat thread." });
      }
      throw err;
    }
  });

  app.delete<{ Params: { id: string } }>(
    "/api/v1/playground/threads/:id",
    { preHandler: deps.requireAuth },
    async (request, reply) => {
      const deleted = await repo.deleteThread(request.authSession!.userId, request.params.id);
      if (!deleted) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Chat thread not found." });
      }
      return { ok: true };
    },
  );

  app.delete("/api/v1/playground/threads", { preHandler: deps.requireAuth }, async (request) => {
    const deletedCount = await repo.clearAllByUser(request.authSession!.userId);
    return { ok: true, deletedCount };
  });

  // Session-authenticated proxy so signed-in users can chat with Hosted Paid agents
  // without manually copying an API key into the UI.
  app.post("/api/v1/playground/execute", { preHandler: deps.requireAuth }, async (request, reply) => {
    const body = HostedExecuteSchema.parse(request.body);
    const bearer = body.apiKeyOverride || request.rawSessionToken;
    if (!bearer) {
      return reply.code(401).send({ error: "UNAUTHORIZED", message: "Sign in to execute hosted agents." });
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${bearer}`,
    };

    if (body.modelTier === "byok") {
      if (!body.byok?.baseUrl || !body.byok?.modelId) {
        return reply.code(400).send({
          error: "BYOK_CONFIG_REQUIRED",
          message: "Provide a Base URL and Model ID in Chat Settings for BYOK tier.",
        });
      }
      headers["X-Byok-Base-Url"] = body.byok.baseUrl;
      headers["X-Byok-Model-Id"] = body.byok.modelId;
      if (body.byok.apiKey) headers["X-Byok-Api-Key"] = body.byok.apiKey;
    }

    try {
      const upstream = await fetchFn(`${hostedBase}/v1/execute`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          networkSlug: body.networkSlug,
          ...(body.version ? { version: body.version } : {}),
          input: body.input,
          modelTier: body.modelTier,
        }),
      });
      const json = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
      return reply.code(upstream.status).send(json);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Connection failed.";
      return reply.code(503).send({
        error: "HOSTED_RUNTIME_UNREACHABLE",
        message: `Could not reach hosted runtime at ${hostedBase} (${msg}). Start it with: npm --workspace=@agentmesh/hosted-runtime run dev`,
      });
    }
  });
}
