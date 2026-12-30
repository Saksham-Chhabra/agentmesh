import crypto from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  AgentRepository,
  AuditRepository,
  CreatorProfileRepository,
  McpIntegrationRepository,
  NetworkRepository,
  PlatformSettingsRepository,
  type AgentMeshDatabase,
} from "@agentmesh/db";
import {
  AdminNetworkStatusSchema,
  AdminPlatformSettingsSchema,
  AgentDefinitionInputSchema,
  CompileHoconRequestSchema,
  CreateNetworkRequestSchema,
  CreatorProfileInputSchema,
  McpIntegrationInputSchema,
  PaginationQuerySchema,
  UpdateNetworkRequestSchema,
  buildLinksManifestFromDraft,
  buildResolvedNetworkFromDraft,
  compileHoconNetwork,
  generateNeuroSanHocon,
  validateResolvedNetworkGraph,
  type NetworkDraftDefinition,
  type NetworkValidationResult,
  type UserRole,
} from "@agentmesh/shared";
import { z } from "zod";
import { discoverMcpTools, invokeMcpTool } from "../services/mcp-client.js";

const UpdateMcpToolsSchema = z
  .object({
    approvedTools: z.array(z.string().trim().min(1).max(120)).max(100),
  })
  .strict();

const TestMcpToolSchema = z
  .object({
    toolName: z.string().trim().min(1).max(120),
    args: z.record(z.unknown()).default({}),
    isWriteOperation: z.boolean().default(false),
    writeConfirmed: z.boolean().default(false),
    idempotencyKey: z.string().trim().min(4).max(128).optional(),
  })
  .strict();

function sha256(content: string): string {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

function compileDraft(slug: string, title: string, description: string, draft: NetworkDraftDefinition) {
  let resolvedJson: Record<string, unknown> | null = null;
  let draftHocon = "";
  let draftLinks: Record<string, unknown> | null = null;
  let validation: NetworkValidationResult;

  try {
    const resolved = buildResolvedNetworkFromDraft(slug, title, description, draft, "0.1.0");
    const check = validateResolvedNetworkGraph(resolved, {
      maxDelegationDepth: draft.maxDelegationDepth,
      knownPeers: draft.peers.map((p) => p.alias),
    });
    const canonical = check.normalized ? JSON.stringify(check.normalized, null, 2) : JSON.stringify(resolved, null, 2);
    resolvedJson = (check.normalized ?? resolved) as Record<string, unknown>;
    draftHocon = generateNeuroSanHocon(check.normalized ?? resolved);
    draftLinks = buildLinksManifestFromDraft(slug, draft) as Record<string, unknown> | null;
    validation = {
      ...check.result,
      checksumSha256: check.result.valid ? sha256(canonical) : null,
    };
  } catch (err) {
    validation = {
      valid: false,
      frontAgent: draft.frontAgent,
      agentCount: draft.agents.length,
      edgeCount: 0,
      maxDetectedDepth: 0,
      issues: [
        {
          severity: "error",
          code: "COMPILATION_ERROR",
          message: err instanceof Error ? err.message : "Failed to compile network draft.",
        },
      ],
      checksumSha256: null,
    };
  }

  return { resolvedJson, draftHocon, draftLinks, validation };
}

export function registerStudioRoutes(
  app: FastifyInstance,
  deps: {
    db: AgentMeshDatabase;
    env?: NodeJS.ProcessEnv;
    fetchImpl?: typeof fetch;
    requireAuth: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireRole: (roles: readonly UserRole[]) => (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  },
): void {
  const { db, requireAuth, requireRole } = deps;
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetchImpl;
  const profiles = new CreatorProfileRepository(db);
  const agents = new AgentRepository(db);
  const networks = new NetworkRepository(db);
  const mcps = new McpIntegrationRepository(db);
  const settings = new PlatformSettingsRepository(db);
  const audits = new AuditRepository(db);

  const creatorGuard = [requireAuth, requireRole(["developer", "admin"])];
  const adminGuard = [requireAuth, requireRole(["admin"])];

  // ---------------------------------------------------------------------------
  // Creator Profile
  // ---------------------------------------------------------------------------
  app.get("/api/v1/profile/creator", { preHandler: creatorGuard }, async (request) => {
    return { profile: await profiles.findByUserId(request.authSession!.userId) };
  });

  app.put("/api/v1/profile/creator", { preHandler: creatorGuard }, async (request, reply) => {
    const body = CreatorProfileInputSchema.parse(request.body);
    const userId = request.authSession!.userId;
    const conflict = await profiles.findByHandle(body.handle);
    if (conflict && conflict.userId !== userId) {
      return reply.code(409).send({ error: "HANDLE_TAKEN", message: "That creator handle is already taken." });
    }
    const profile = await profiles.upsert(userId, body);
    return { profile };
  });

  app.get("/api/v1/agents", { preHandler: creatorGuard }, async (request) => {
    return { agents: await agents.listByOwner(request.authSession!.userId) };
  });

  app.post("/api/v1/agents", { preHandler: creatorGuard }, async (request, reply) => {
    const body = AgentDefinitionInputSchema.parse(request.body);
    const userId = request.authSession!.userId;
    try {
      const created = await agents.create(userId, body);
      await audits.record({
        actorUserId: userId,
        action: "agent.created",
        resourceType: "agent",
        resourceId: created.id,
        status: "success",
        ipAddress: request.ip ?? null,
        metadata: { name: created.name, modelTier: created.modelTier },
      });
      return reply.code(201).send({ agent: created });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("UNIQUE") || msg.includes("duplicate key") || msg.includes("E11000")) {
        return reply.code(409).send({ error: "AGENT_EXISTS", message: `Agent "${body.name}" already exists.` });
      }
      throw err;
    }
  });

  app.put<{ Params: { id: string } }>("/api/v1/agents/:id", { preHandler: creatorGuard }, async (request, reply) => {
    const body = AgentDefinitionInputSchema.parse(request.body);
    const updated = await agents.update(request.params.id, request.authSession!.userId, body);
    if (!updated) {
      return reply.code(404).send({ error: "NOT_FOUND", message: "Agent not found." });
    }
    return { agent: updated };
  });

  app.delete<{ Params: { id: string } }>("/api/v1/agents/:id", { preHandler: creatorGuard }, async (request, reply) => {
    const deleted = await agents.delete(request.params.id, request.authSession!.userId);
    if (!deleted) {
      return reply.code(404).send({ error: "NOT_FOUND", message: "Agent not found." });
    }
    return { ok: true };
  });

  app.get("/api/v1/networks", { preHandler: creatorGuard }, async (request) => {
    return { networks: await networks.listByOwner(request.authSession!.userId) };
  });

  app.post("/api/v1/networks", { preHandler: creatorGuard }, async (request, reply) => {
    const body = CreateNetworkRequestSchema.parse(request.body);
    const userId = request.authSession!.userId;

    if (body.visibility !== "discoverable" && body.pricingMode !== "free_local") {
      return reply.code(422).send({
        error: "INVALID_PRICING_VISIBILITY",
        message:
          "Only discoverable agents can be paid (per_execution or subscription). Public and private agents must use free_local.",
      });
    }

    if (await networks.findBySlug(body.slug)) {
      return reply.code(409).send({ error: "SLUG_EXISTS", message: `Network slug "${body.slug}" is already taken.` });
    }

    const compiled = compileDraft(body.slug, body.title, body.description, body.draftDefinition);
    const created = await networks.create({
      ownerUserId: userId,
      slug: body.slug,
      title: body.title,
      description: body.description,
      category: body.category,
      visibility: body.visibility,
      pricingMode: body.pricingMode,
      priceMicrocredits: body.priceMicrocredits,
      draftDefinition: body.draftDefinition,
      draftHocon: compiled.draftHocon,
      draftLinks: compiled.draftLinks,
      validation: compiled.validation,
    });

    await audits.record({
      actorUserId: userId,
      action: "network.created",
      resourceType: "network",
      resourceId: created.id,
      status: "success",
      ipAddress: request.ip ?? null,
      metadata: {
        slug: created.slug,
        visibility: created.visibility,
        valid: compiled.validation.valid,
        agentCount: body.draftDefinition.agents.length,
      },
    });

    return reply.code(201).send({
      network: created,
      resolvedJson: compiled.resolvedJson,
      validation: compiled.validation,
    });
  });

  app.get<{ Params: { id: string } }>("/api/v1/networks/:id", { preHandler: creatorGuard }, async (request, reply) => {
    const network = await networks.findById(request.params.id);
    const session = request.authSession!;
    if (!network || (network.ownerUserId !== session.userId && session.role !== "admin")) {
      return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
    }
    return { network };
  });

  app.patch<{ Params: { id: string } }>("/api/v1/networks/:id", { preHandler: creatorGuard }, async (request, reply) => {
    const existing = await networks.findById(request.params.id);
    const session = request.authSession!;
    if (!existing || existing.ownerUserId !== session.userId) {
      return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
    }

    const body = UpdateNetworkRequestSchema.parse(request.body);
    const nextVisibility = body.visibility ?? existing.visibility;
    const nextPricingMode = body.pricingMode ?? existing.pricingMode;
    if (nextVisibility !== "discoverable" && nextPricingMode !== "free_local") {
      return reply.code(422).send({
        error: "INVALID_PRICING_VISIBILITY",
        message:
          "Only discoverable agents can be paid (per_execution or subscription). Public and private agents must use free_local.",
      });
    }
    if (existing.latestPublishedVersion) {
      const pricingModeChanged = body.pricingMode !== undefined && body.pricingMode !== existing.pricingMode;
      const priceChanged =
        body.priceMicrocredits !== undefined && body.priceMicrocredits !== existing.priceMicrocredits;
      if (pricingModeChanged || priceChanged) {
        return reply.code(409).send({
          error: "PRICE_LOCKED_FOR_VERSION",
          message: `Pricing cannot change on published version v${existing.latestPublishedVersion}. Publish a new semver version to change pricing.`,
        });
      }
    }
    const nextDraft = body.draftDefinition ?? existing.draftDefinition;
    const compiled = nextDraft
      ? compileDraft(
          existing.slug,
          body.title ?? existing.title,
          body.description ?? existing.description,
          nextDraft,
        )
      : null;

    const updated = await networks.update(existing.id, {
      ...body,
      draftHocon: compiled?.draftHocon,
      draftLinks: compiled?.draftLinks,
      validation: compiled?.validation,
    });

    return {
      network: updated,
      resolvedJson: compiled?.resolvedJson ?? null,
      validation: compiled?.validation ?? updated?.lastValidation ?? null,
    };
  });

  app.delete<{ Params: { id: string } }>("/api/v1/networks/:id", { preHandler: creatorGuard }, async (request, reply) => {
    const deleted = await networks.deleteByOwner(request.params.id, request.authSession!.userId);
    if (!deleted) {
      return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
    }
    await audits.record({
      actorUserId: request.authSession!.userId,
      action: "network.deleted",
      resourceType: "network",
      resourceId: request.params.id,
      status: "success",
      ipAddress: request.ip ?? null,
    });
    return { ok: true };
  });

  app.get<{ Params: { id: string } }>(
    "/api/v1/networks/:id/export",
    { preHandler: creatorGuard },
    async (request, reply) => {
      const network = await networks.findById(request.params.id);
      const session = request.authSession!;
      if (!network || (network.ownerUserId !== session.userId && session.role !== "admin")) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
      }
      if (!network.draftDefinition) {
        return reply.code(422).send({ error: "EMPTY_DRAFT", message: "Network has no draft definition yet." });
      }
      const compiled = compileDraft(network.slug, network.title, network.description, network.draftDefinition);
      return {
        slug: network.slug,
        hocon: compiled.draftHocon,
        resolvedJson: compiled.resolvedJson,
        linksJson: compiled.draftLinks,
        validation: compiled.validation,
      };
    },
  );

  // Raw Neuro SAN HOCON compiler & security validator
  app.post("/api/v1/studio/compile-hocon", { preHandler: creatorGuard }, async (request) => {
    const body = CompileHoconRequestSchema.parse(request.body);
    const { normalized, result } = compileHoconNetwork(body.hocon, body.maxDelegationDepth);
    const checksumSha256 =
      result.valid && normalized ? sha256(JSON.stringify(normalized, null, 2)) : null;
    return {
      resolvedJson: normalized,
      validation: {
        ...result,
        checksumSha256,
      },
    };
  });

  // ---------------------------------------------------------------------------
  // MCP Integrations (Draft Registration — Discovery/Calls activate Phase 5)
  // ---------------------------------------------------------------------------
  app.get("/api/v1/mcp-integrations", { preHandler: creatorGuard }, async (request) => {
    return { integrations: await mcps.listByOwner(request.authSession!.userId) };
  });

  app.post("/api/v1/mcp-integrations", { preHandler: creatorGuard }, async (request, reply) => {
    const body = McpIntegrationInputSchema.parse(request.body);
    try {
      const created = await mcps.create(request.authSession!.userId, body);
      await audits.record({
        actorUserId: request.authSession!.userId,
        action: "mcp.registered",
        resourceType: "mcp_integration",
        resourceId: created.id,
        status: "success",
        ipAddress: request.ip ?? null,
        metadata: { name: created.name, authMode: created.authMode, status: created.status },
      });
      return reply.code(201).send({ integration: created });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("UNIQUE") || msg.includes("duplicate key") || msg.includes("E11000")) {
        return reply.code(409).send({ error: "MCP_EXISTS", message: `MCP integration "${body.name}" already exists.` });
      }
      throw err;
    }
  });

  app.post("/api/v1/mcp-integrations/preview-discover", { preHandler: creatorGuard }, async (request, reply) => {
    const parsed = z.object({ endpointUrl: z.string().trim().url().max(512) }).strict().safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "INVALID_URL", message: "Enter a valid http:// or https:// MCP URL." });
    }
    try {
      const tools = await discoverMcpTools({
        endpointUrl: parsed.data.endpointUrl,
        authMode: "none",
        env,
        fetchImpl,
      });
      return { tools };
    } catch (err) {
      return reply.code(502).send({
        error: "MCP_DISCOVERY_FAILED",
        message: err instanceof Error ? err.message : "Could not reach MCP endpoint.",
      });
    }
  });

  app.post<{ Params: { id: string } }>(
    "/api/v1/mcp-integrations/:id/discover",
    { preHandler: creatorGuard },
    async (request, reply) => {
      const mcp = await mcps.findById(request.params.id);
      if (!mcp || mcp.ownerUserId !== request.authSession!.userId) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "MCP integration not found." });
      }
      if (mcp.status !== "active" || !mcp.userConsented) {
        return reply.code(403).send({
          error: "MCP_NOT_APPROVED",
          message: "MCP integration must be active and user-consented before discovery.",
        });
      }
      try {
        const tools = await discoverMcpTools({
          endpointUrl: mcp.endpointUrl,
          authMode: mcp.authMode,
          authEnvRef: mcp.authEnvRef,
          env,
          fetchImpl,
        });
        await audits.record({
          actorUserId: request.authSession!.userId,
          action: "mcp.tools_discovered",
          resourceType: "mcp_integration",
          resourceId: mcp.id,
          status: "success",
          metadata: { toolCount: tools.length },
        });
        return { tools };
      } catch (err) {
        return reply.code(502).send({
          error: "MCP_DISCOVERY_FAILED",
          message: err instanceof Error ? err.message : "Failed to discover tools from MCP endpoint.",
        });
      }
    },
  );

  app.patch<{ Params: { id: string } }>(
    "/api/v1/mcp-integrations/:id/tools",
    { preHandler: creatorGuard },
    async (request, reply) => {
      const body = UpdateMcpToolsSchema.parse(request.body);
      const updated = await mcps.updateApprovedTools(request.params.id, request.authSession!.userId, body.approvedTools);
      if (!updated) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "MCP integration not found." });
      }
      return { integration: updated };
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/v1/mcp-integrations/:id/test-tool",
    { preHandler: creatorGuard },
    async (request, reply) => {
      const mcp = await mcps.findById(request.params.id);
      if (!mcp || mcp.ownerUserId !== request.authSession!.userId) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "MCP integration not found." });
      }
      if (mcp.status !== "active" || !mcp.userConsented) {
        return reply.code(403).send({
          error: "MCP_NOT_APPROVED",
          message: "MCP integration must be active and user-consented before calling tools.",
        });
      }
      const body = TestMcpToolSchema.parse(request.body);
      try {
        const res = await invokeMcpTool({
          endpointUrl: mcp.endpointUrl,
          authMode: mcp.authMode,
          authEnvRef: mcp.authEnvRef,
          approvedTools: mcp.approvedTools,
          requiresWriteConfirmation: mcp.requiresWriteConfirmation,
          toolName: body.toolName,
          args: body.args,
          isWriteOperation: body.isWriteOperation,
          writeConfirmed: body.writeConfirmed,
          idempotencyKey: body.idempotencyKey,
          env,
          fetchImpl,
        });
        await audits.record({
          actorUserId: request.authSession!.userId,
          action: "mcp.tool_called",
          resourceType: "mcp_integration",
          resourceId: mcp.id,
          status: "success",
          metadata: { toolName: body.toolName, isWriteOperation: body.isWriteOperation },
        });
        return res;
      } catch (err) {
        return reply.code(422).send({
          error: "MCP_TOOL_CALL_FAILED",
          message: err instanceof Error ? err.message : "MCP tool call failed.",
        });
      }
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/v1/mcp-integrations/:id",
    { preHandler: creatorGuard },
    async (request, reply) => {
      const ok = await mcps.revoke(request.params.id, request.authSession!.userId);
      if (!ok) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "MCP integration not found." });
      }
      return { ok: true };
    },
  );

  app.get("/api/v1/admin/networks", { preHandler: adminGuard }, async (request) => {
    const { limit, offset } = PaginationQuerySchema.parse(request.query);
    return await networks.listAll(limit, offset);
  });

  app.patch<{ Params: { networkId: string } }>(
    "/api/v1/admin/networks/:networkId/status",
    { preHandler: adminGuard },
    async (request, reply) => {
      const body = AdminNetworkStatusSchema.parse(request.body);
      const updated = await networks.updateStatusAdmin(request.params.networkId, body.status);
      if (!updated) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
      }
      await audits.record({
        actorUserId: request.authSession!.userId,
        action: "admin.network_status_updated",
        resourceType: "network",
        resourceId: updated.id,
        status: "success",
        ipAddress: request.ip ?? null,
        metadata: { newStatus: body.status },
      });
      return { network: updated };
    },
  );

  app.get("/api/v1/admin/settings", { preHandler: adminGuard }, async () => {
    return { settings: await settings.getAll() };
  });

  app.patch("/api/v1/admin/settings", { preHandler: adminGuard }, async (request) => {
    const body = AdminPlatformSettingsSchema.parse(request.body);
    const actor = request.authSession!.userId;
    if (body.platformCommissionBps !== undefined) {
      await settings.set("platform_commission_bps", body.platformCommissionBps, actor);
    }
    if (body.microcreditsPerUsd !== undefined) {
      await settings.set("microcredits_per_usd", body.microcreditsPerUsd, actor);
    }
    await audits.record({
      actorUserId: actor,
      action: "admin.settings_updated",
      resourceType: "platform_settings",
      status: "success",
      ipAddress: request.ip ?? null,
      metadata: body as Record<string, unknown>,
    });
    return { settings: await settings.getAll() };
  });
}
