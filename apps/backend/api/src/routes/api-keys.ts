import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ApiKeyRepository, AuditRepository, type AgentMeshDatabase } from "@agentmesh/db";
import { z } from "zod";

const CreateApiKeySchema = z
  .object({
    label: z.string().trim().min(2, "Label must be at least 2 characters.").max(60),
    scopes: z.array(z.enum(["execute", "read"])).min(1).default(["execute", "read"]),
  })
  .strict();

export function registerApiKeyRoutes(
  app: FastifyInstance,
  deps: {
    db: AgentMeshDatabase;
    requireAuth: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  },
): void {
  const keys = new ApiKeyRepository(deps.db);
  const audits = new AuditRepository(deps.db);

  app.get("/api/v1/auth/api-keys", { preHandler: deps.requireAuth }, async (request) => {
    return { apiKeys: await keys.listByUser(request.authSession!.userId) };
  });

  app.post("/api/v1/auth/api-keys", { preHandler: deps.requireAuth }, async (request, reply) => {
    const body = CreateApiKeySchema.parse(request.body);
    const { apiKey, rawKey } = await keys.create({
      userId: request.authSession!.userId,
      label: body.label,
      scopes: body.scopes,
    });
    await audits.record({
      actorUserId: request.authSession!.userId,
      action: "auth.api_key_created",
      resourceType: "api_key",
      resourceId: apiKey.id,
      status: "success",
      ipAddress: request.ip ?? null,
      metadata: { label: apiKey.label, prefix: apiKey.keyPrefix, scopes: apiKey.scopes },
    });
    // Plaintext rawKey is returned ONCE on creation and never stored in DB.
    return reply.code(201).send({ apiKey, rawKey });
  });

  app.delete<{ Params: { id: string } }>(
    "/api/v1/auth/api-keys/:id",
    { preHandler: deps.requireAuth },
    async (request, reply) => {
      const ok = await keys.revoke(request.params.id, request.authSession!.userId);
      if (!ok) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Active API key not found." });
      }
      await audits.record({
        actorUserId: request.authSession!.userId,
        action: "auth.api_key_revoked",
        resourceType: "api_key",
        resourceId: request.params.id,
        status: "success",
        ipAddress: request.ip ?? null,
      });
      return { ok: true };
    },
  );
}
