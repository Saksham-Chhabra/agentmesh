import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  AuditRepository,
  BillingRepository,
  NetworkRepository,
  PublishRepository,
  UserRepository,
  type AgentMeshDatabase,
} from "@agentmesh/db";
import {
  AgentManifestSchema,
  WWAW_SPEC_PROFILE,
  buildLinksManifestFromDraft,
  buildResolvedNetworkFromDraft,
  generateNeuroSanHocon,
  validateResolvedNetworkGraph,
  type ManifestNetworkEntry,
  type UserRole,
} from "@agentmesh/shared";
import { z } from "zod";
import { LocalPublicArtifactStore, type ArtifactStore } from "../storage/artifact-store.js";
import type { AppConfig } from "../config.js";

const SemverSchema = z
  .string()
  .trim()
  .regex(/^\d+\.\d+\.\d+(-[a-zA-Z0-9.-]+)?$/, "Version must be valid semver (e.g. 1.0.0).");

const PublishRequestSchema = z
  .object({
    version: SemverSchema,
    documentationMd: z.string().max(50_000).optional(),
    pricingMode: z.enum(["free_local", "per_execution", "subscription"]).optional(),
    priceMicrocredits: z.number().int().min(0).max(1_000_000_000).optional(),
  })
  .strict();

const GrantPermissionSchema = z
  .object({
    email: z.string().trim().toLowerCase().email(),
    permission: z.enum(["read", "execute", "manage"]).default("execute"),
    expiresAt: z.string().datetime().nullable().optional(),
  })
  .strict();

function sha256(content: string): string {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

function setPublicCors(
  reply: FastifyReply,
  origin?: string,
  allowedOrigins: readonly string[] = [],
): void {
  if (origin && allowedOrigins.includes(origin)) {
    reply.header("Access-Control-Allow-Origin", origin);
    reply.header("Access-Control-Allow-Credentials", "true");
    reply.header("Vary", "Origin");
  } else {
    // Wildcard '*' MUST NEVER be paired with Access-Control-Allow-Credentials: true.
    reply.removeHeader("Access-Control-Allow-Credentials");
    reply.header("Access-Control-Allow-Origin", "*");
  }
  reply.header("Access-Control-Allow-Methods", "GET, OPTIONS");
  reply.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

export function registerPublishRoutes(
  app: FastifyInstance,
  deps: {
    db: AgentMeshDatabase;
    config: AppConfig;
    artifactStore?: ArtifactStore;
    requireAuth: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireRole: (roles: readonly UserRole[]) => (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    extractOptionalSession: (req: FastifyRequest) => Promise<{ userId: string; role: UserRole } | null>;
  },
): void {
  const { db, config, requireAuth, requireRole, extractOptionalSession } = deps;
  const store =
    deps.artifactStore ??
    new LocalPublicArtifactStore(
      config.databasePath === ":memory:"
        ? path.join(os.tmpdir(), "agentmesh-memory-artifacts")
        : config.databasePath.startsWith("mongodb://") ||
            config.databasePath.startsWith("mongodb+srv://")
          ? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../../data/artifacts")
          : path.resolve(path.dirname(config.databasePath), "artifacts"),
    );

  const networks = new NetworkRepository(db);
  const publishes = new PublishRepository(db);
  const billing = new BillingRepository(db);
  const users = new UserRepository(db);
  const audits = new AuditRepository(db);
  const creatorGuard = [requireAuth, requireRole(["developer", "admin"])];
  const baseOrigin = config.publicSiteUrl.replace(/\/+$/, "");

  function buildManifestEntry(row: {
    slug: string;
    title: string;
    description: string;
    frontAgent: string;
    latestPublishedVersion: string;
    tags: string[];
    capabilities: string[];
    checksumSha256: string;
    hasLinks: boolean;
    pricingMode: "free_local" | "per_execution" | "subscription";
    visibility: "public" | "discoverable" | "private";
  }): ManifestNetworkEntry {
    const executionModes: ManifestNetworkEntry["execution_modes"] =
      row.pricingMode === "free_local" && row.visibility === "public"
        ? ["browser_local"]
        : row.pricingMode === "free_local"
          ? ["browser_local", "hosted_authenticated"]
          : ["hosted_authenticated"];

    return {
      name: row.slug,
      slug: row.slug,
      version: row.latestPublishedVersion,
      front_agent: row.frontAgent,
      description: row.description,
      network_url: `${baseOrigin}/networks/${row.slug}/${row.latestPublishedVersion}/network.json`,
      ...(row.hasLinks
        ? { links_url: `${baseOrigin}/networks/${row.slug}/${row.latestPublishedVersion}/links.json` }
        : {}),
      capabilities: row.capabilities,
      execution_modes: executionModes,
      tags: row.tags,
      checksum_sha256: row.checksumSha256,
    };
  }

  async function authorizeArtifactRead(
    network: NonNullable<Awaited<ReturnType<NetworkRepository["findBySlug"]>>>,
    request: FastifyRequest,
  ): Promise<{ allowed: boolean; status: 200 | 403 | 404; reason?: string }> {
    if (network.status !== "published") {
      return { allowed: false, status: 404, reason: "Network is not published." };
    }

    if (network.visibility === "public") {
      if (network.pricingMode === "free_local") {
        return { allowed: true, status: 200 };
      }
      return {
        allowed: false,
        status: 403,
        reason:
          "Paid agent definitions are protected. Run this agent via the Hosted runtime (platform models or Hosted BYOK).",
      };
    }

    const session = await extractOptionalSession(request);
    if (session) {
      if (session.role === "admin" || session.userId === network.ownerUserId) {
        return { allowed: true, status: 200 };
      }
      if (
        (await publishes.hasUserPermission(network.id, session.userId, "read")) ||
        (await publishes.hasUserPermission(network.id, session.userId, "execute"))
      ) {
        return { allowed: true, status: 200 };
      }
    }

    if (network.visibility === "discoverable") {
      // Open discoverable networks allow inspection; paid discoverable execution requires auth/hosted endpoint
      if (network.pricingMode === "free_local") {
        return { allowed: true, status: 200 };
      }
      return {
        allowed: false,
        status: 403,
        reason: "Paid discoverable network definition requires authenticated authorization.",
      };
    }

    // Private networks must NEVER confirm existence to unauthorized callers
    return { allowed: false, status: 404, reason: "Network not found." };
  }

  // ---------------------------------------------------------------------------
  // Publishing Pipeline (Creator / Admin)
  // ---------------------------------------------------------------------------
  app.post<{ Params: { id: string } }>(
    "/api/v1/networks/:id/publish",
    { preHandler: creatorGuard },
    async (request, reply) => {
      const body = PublishRequestSchema.parse(request.body);
      const session = request.authSession!;
      const network = await networks.findById(request.params.id);

      if (!network || (network.ownerUserId !== session.userId && session.role !== "admin")) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
      }
      const targetPricingMode = body.pricingMode ?? network.pricingMode;
      const targetPriceMicrocredits =
        targetPricingMode === "free_local" ? 0 : (body.priceMicrocredits ?? network.priceMicrocredits);
      if (network.visibility !== "discoverable" && targetPricingMode !== "free_local") {
        return reply.code(422).send({
          error: "INVALID_PRICING_VISIBILITY",
          message:
            "Only discoverable agents can be paid (per_execution or subscription). Public and private agents must use free_local.",
        });
      }
      if (!network.draftDefinition) {
        return reply.code(422).send({ error: "EMPTY_DRAFT", message: "Network has no draft definition." });
      }
      if (await publishes.findVersion(network.id, body.version)) {
        return reply.code(409).send({
          error: "VERSION_EXISTS",
          message: `Version ${body.version} is already published and immutable. Bump the semver version.`,
        });
      }
      // Apply new pricing atomically with the new semver version publish.
      if (
        targetPricingMode !== network.pricingMode ||
        targetPriceMicrocredits !== network.priceMicrocredits
      ) {
        const updatedNet = await networks.update(network.id, {
          pricingMode: targetPricingMode,
          priceMicrocredits: targetPriceMicrocredits,
        });
        if (updatedNet) {
          network.pricingMode = updatedNet.pricingMode;
          network.priceMicrocredits = updatedNet.priceMicrocredits;
        }
      }

      const resolved = buildResolvedNetworkFromDraft(
        network.slug,
        network.title,
        network.description,
        network.draftDefinition,
        body.version,
      );
      const check = validateResolvedNetworkGraph(resolved, {
        maxDelegationDepth: network.draftDefinition.maxDelegationDepth,
        knownPeers: network.draftDefinition.peers.map((p) => p.alias),
      });

      if (!check.result.valid || !check.normalized) {
        return reply.code(422).send({
          error: "VALIDATION_FAILED",
          message: "Network failed pre-publish validation. Fix all errors before publishing.",
          validation: check.result,
        });
      }

      const networkJsonStr = JSON.stringify(check.normalized, null, 2);
      const networkChecksum = sha256(networkJsonStr);
      const hoconSource = generateNeuroSanHocon(check.normalized);
      const linksManifest = buildLinksManifestFromDraft(network.slug, network.draftDefinition);
      const linksJsonStr = linksManifest ? JSON.stringify(linksManifest, null, 2) : null;

      const manifestEntry = buildManifestEntry({
        slug: network.slug,
        title: network.title,
        description: network.description,
        frontAgent: check.result.frontAgent!,
        latestPublishedVersion: body.version,
        tags: check.normalized.metadata?.tags ?? [],
        capabilities: check.normalized.tools.map((a) => a.name),
        checksumSha256: networkChecksum,
        hasLinks: Boolean(linksManifest),
        pricingMode: network.pricingMode,
        visibility: network.visibility,
      });

      const networkManifest = AgentManifestSchema.parse({
        spec_profile: WWAW_SPEC_PROFILE,
        site: {
          name: network.title,
          origin: baseOrigin,
          description: network.description || undefined,
        },
        generated_at: new Date().toISOString(),
        policies: {
          caller_controls_router: true,
          cross_origin_requires_consent: true,
          private_context_stripped: true,
        },
        allowed_peers: network.draftDefinition.peers.map((p) => p.manifestUrl),
        networks: [manifestEntry],
      });
      const manifestStr = JSON.stringify(networkManifest, null, 2);

      // Write to public artifact store ONLY if NOT private!
      const isPublicArtifact = network.visibility !== "private";
      const prefix = `${network.slug}/${body.version}`;
      const artifacts: Parameters<PublishRepository["publishVersion"]>[0]["artifacts"] = [];

      if (isPublicArtifact) {
        const netPut = await store.put(`${prefix}/network.json`, networkJsonStr);
        artifacts.push({
          artifactType: "network_json",
          storageKey: netPut.storageKey,
          publicUrl: manifestEntry.network_url,
          contentType: "application/json",
          checksumSha256: networkChecksum,
          sizeBytes: netPut.sizeBytes,
        });

        const manPut = await store.put(`${prefix}/agent-manifest.json`, manifestStr);
        artifacts.push({
          artifactType: "agent_manifest",
          storageKey: manPut.storageKey,
          publicUrl: `${baseOrigin}/networks/${network.slug}/agent-manifest.json`,
          contentType: "application/json",
          checksumSha256: sha256(manifestStr),
          sizeBytes: manPut.sizeBytes,
        });

        if (linksJsonStr && manifestEntry.links_url) {
          const linksPut = await store.put(`${prefix}/links.json`, linksJsonStr);
          artifacts.push({
            artifactType: "links_json",
            storageKey: linksPut.storageKey,
            publicUrl: manifestEntry.links_url,
            contentType: "application/json",
            checksumSha256: sha256(linksJsonStr),
            sizeBytes: linksPut.sizeBytes,
          });
        }

        if (body.documentationMd) {
          const docPut = await store.put(`${prefix}/README.md`, body.documentationMd);
          artifacts.push({
            artifactType: "documentation",
            storageKey: docPut.storageKey,
            publicUrl: null,
            contentType: "text/markdown",
            checksumSha256: sha256(body.documentationMd),
            sizeBytes: docPut.sizeBytes,
          });
        }
      } else {
        // Private networks keep artifacts strictly in DB — never written to public storage!
        artifacts.push({
          artifactType: "network_json",
          storageKey: `private://${network.id}/${body.version}/network.json`,
          publicUrl: null,
          contentType: "application/json",
          checksumSha256: networkChecksum,
          sizeBytes: Buffer.byteLength(networkJsonStr, "utf8"),
        });
      }

      const activePlans = (await billing.listPricingPlans(network.id, false)).map((p) => ({
        name: p.name,
        billingMode: p.billingMode,
        basePriceMicrocredits: p.basePriceMicrocredits,
        per1kInputMicrocredits: p.per1kInputMicrocredits,
        per1kOutputMicrocredits: p.per1kOutputMicrocredits,
        toolCallMicrocredits: p.toolCallMicrocredits,
        monthlyAllowanceInvocations: p.monthlyAllowanceInvocations,
      }));
      const versionSnapshot = {
        pricingMode: network.pricingMode,
        priceMicrocredits: network.priceMicrocredits,
        visibility: network.visibility,
        frontAgent: check.result.frontAgent!,
        agentCount: check.normalized.tools.length,
        modelTier: network.draftDefinition.modelTier,
        maxSteps: network.draftDefinition.maxSteps,
        maxDelegationDepth: network.draftDefinition.maxDelegationDepth,
        maxExecutionSeconds: network.draftDefinition.maxExecutionSeconds,
        maxTokens: network.draftDefinition.maxTokens,
        activePlans,
      };

      const published = await publishes.publishVersion({
        networkId: network.id,
        slug: network.slug,
        version: body.version,
        visibility: network.visibility,
        pricingMode: network.pricingMode,
        hoconSource,
        resolvedNetwork: check.normalized,
        manifestEntry: { ...(manifestEntry as Record<string, unknown>), _snapshot: versionSnapshot },
        linksJson: linksManifest as Record<string, unknown> | null,
        documentationMd: body.documentationMd ?? null,
        artifacts,
        checksumSha256: networkChecksum,
      });

      await audits.record({
        actorUserId: session.userId,
        action: "network.published",
        resourceType: "network_version",
        resourceId: `${network.slug}@${body.version}`,
        status: "success",
        ipAddress: request.ip ?? null,
        metadata: {
          visibility: network.visibility,
          checksum: networkChecksum.slice(0, 16),
          publiclyExposed: isPublicArtifact,
        },
      });

      return reply.code(201).send({
        version: published,
        manifest: isPublicArtifact ? networkManifest : null,
        publicUrls: isPublicArtifact
          ? {
              manifest: `${baseOrigin}/networks/${network.slug}/agent-manifest.json`,
              networkJson: manifestEntry.network_url,
              linksJson: manifestEntry.links_url ?? null,
              bundle: `${baseOrigin}/networks/${network.slug}/${body.version}/bundle`,
            }
          : null,
      });
    },
  );

  app.get<{ Params: { id: string } }>(
    "/api/v1/networks/:id/versions",
    { preHandler: creatorGuard },
    async (request, reply) => {
      const network = await networks.findById(request.params.id);
      const session = request.authSession!;
      if (!network || (network.ownerUserId !== session.userId && session.role !== "admin")) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
      }
      return { versions: await publishes.listVersions(network.id) };
    },
  );

  app.get<{ Params: { id: string; version: string } }>(
    "/api/v1/networks/:id/versions/:version",
    { preHandler: creatorGuard },
    async (request, reply) => {
      const network = await networks.findById(request.params.id);
      const session = request.authSession!;
      if (!network || (network.ownerUserId !== session.userId && session.role !== "admin")) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
      }
      const ver = await publishes.findVersion(network.id, request.params.version);
      if (!ver) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Version not found." });
      }
      const parsedEntry = ver.manifestEntryJson
        ? (JSON.parse(ver.manifestEntryJson) as Record<string, unknown>)
        : null;
      return {
        version: ver.version,
        checksumSha256: ver.checksumSha256,
        publishedAt: ver.publishedAt,
        snapshot: parsedEntry?._snapshot ?? null,
        hoconSource: ver.hoconSource,
        resolvedJson: JSON.parse(ver.resolvedNetworkJson),
        linksJson: ver.linksJson ? JSON.parse(ver.linksJson) : null,
      };
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/v1/networks/:id/unpublish",
    { preHandler: creatorGuard },
    async (request, reply) => {
      const network = await networks.findById(request.params.id);
      const session = request.authSession!;
      if (!network || network.ownerUserId !== session.userId) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
      }
      const ok = await publishes.unpublish(network.id, session.userId);
      if (!ok) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
      }
      await store.removePrefix(network.slug);
      await audits.record({
        actorUserId: session.userId,
        action: "network.unpublished",
        resourceType: "network",
        resourceId: network.id,
        status: "success",
        ipAddress: request.ip ?? null,
      });
      return { ok: true };
    },
  );

  app.get<{ Params: { id: string } }>(
    "/api/v1/networks/:id/permissions",
    { preHandler: creatorGuard },
    async (request, reply) => {
      const network = await networks.findById(request.params.id);
      if (!network || network.ownerUserId !== request.authSession!.userId) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
      }
      return { permissions: await publishes.listPermissions(network.id) };
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/v1/networks/:id/permissions",
    { preHandler: creatorGuard },
    async (request, reply) => {
      const network = await networks.findById(request.params.id);
      if (!network || network.ownerUserId !== request.authSession!.userId) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
      }
      const body = GrantPermissionSchema.parse(request.body);
      const grantee = await users.findByEmailWithSecret(body.email);
      if (!grantee) {
        return reply.code(404).send({ error: "USER_NOT_FOUND", message: "Target user email not found." });
      }
      await publishes.grantPermission({
        networkId: network.id,
        granteeUserId: grantee.id,
        permission: body.permission,
        grantedByUserId: request.authSession!.userId,
        expiresAt: body.expiresAt ?? null,
      });
      return reply.code(201).send({ permissions: await publishes.listPermissions(network.id) });
    },
  );

  app.delete<{ Params: { id: string; userId: string } }>(
    "/api/v1/networks/:id/permissions/:userId",
    { preHandler: creatorGuard },
    async (request, reply) => {
      const network = await networks.findById(request.params.id);
      if (!network || network.ownerUserId !== request.authSession!.userId) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
      }
      const q = request.query as { permission?: string };
      const perm = q.permission ?? "read";
      await publishes.revokePermission(network.id, request.params.userId, perm);
      return { permissions: await publishes.listPermissions(network.id) };
    },
  );

  app.get("/.well-known/agent-manifest.json", async (request, reply) => {
    setPublicCors(reply, request.headers.origin, config.corsAllowedOrigins);
    reply.header("Cache-Control", "public, max-age=30");

    const entries = (await publishes.listPublicManifestNetworks()).map(buildManifestEntry);
    const manifest = AgentManifestSchema.parse({
      spec_profile: WWAW_SPEC_PROFILE,
      site: {
        name: "AgentMesh",
        origin: baseOrigin,
        description: "Open agent marketplace and hosting infrastructure (WWAW MVP 0.3).",
      },
      generated_at: new Date().toISOString(),
      policies: {
        caller_controls_router: true,
        cross_origin_requires_consent: true,
        private_context_stripped: true,
      },
      allowed_peers: [],
      networks: entries,
    });
    return manifest;
  });

  app.get<{ Params: { slug: string } }>("/networks/:slug/agent-manifest.json", async (request, reply) => {
    setPublicCors(reply, request.headers.origin, config.corsAllowedOrigins);
    const network = await networks.findBySlug(request.params.slug);
    if (!network || network.status !== "published" || network.visibility === "private" || !network.latestPublishedVersion) {
      return reply.code(404).send({ error: "NOT_FOUND", message: "Public network manifest not found." });
    }
    const ver = await publishes.findVersion(network.id, network.latestPublishedVersion);
    if (!ver || !ver.manifestEntryJson) {
      return reply.code(404).send({ error: "NOT_FOUND", message: "Published version not found." });
    }

    const entry = JSON.parse(ver.manifestEntryJson) as ManifestNetworkEntry;
    const links = ver.linksJson ? (JSON.parse(ver.linksJson) as { peers?: Record<string, { manifest_url: string }> }) : null;
    const manifest = AgentManifestSchema.parse({
      spec_profile: WWAW_SPEC_PROFILE,
      site: {
        name: network.title,
        origin: baseOrigin,
        description: network.description || undefined,
      },
      generated_at: new Date().toISOString(),
      policies: {
        caller_controls_router: true,
        cross_origin_requires_consent: true,
        private_context_stripped: true,
      },
      allowed_peers: links?.peers ? Object.values(links.peers).map((p) => p.manifest_url) : [],
      networks: [entry],
    });
    return manifest;
  });

  app.get<{ Params: { slug: string; version: string } }>(
    "/networks/:slug/:version/network.json",
    async (request, reply) => {
      setPublicCors(reply, request.headers.origin, config.corsAllowedOrigins);
      const network = await networks.findBySlug(request.params.slug);
      if (!network) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
      }
      const gate = await authorizeArtifactRead(network, request);
      if (!gate.allowed) {
        return reply.code(gate.status).send({
          error: gate.status === 403 ? "FORBIDDEN" : "NOT_FOUND",
          message: gate.reason,
        });
      }
      const targetVersion =
        request.params.version === "latest" ? network.latestPublishedVersion : request.params.version;
      if (!targetVersion) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "No published version found." });
      }
      const ver = await publishes.findVersion(network.id, targetVersion);
      if (!ver) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Version not found." });
      }
      reply.header(
        "Cache-Control",
        network.visibility === "public" && network.pricingMode === "free_local"
          ? "public, max-age=300, immutable"
          : "private, no-store",
      );
      reply.header("ETag", `"${ver.checksumSha256}"`);
      reply.header("Content-Type", "application/json; charset=utf-8");
      return ver.resolvedNetworkJson;
    },
  );

  app.get<{ Params: { slug: string; version: string } }>(
    "/networks/:slug/:version/links.json",
    async (request, reply) => {
      setPublicCors(reply, request.headers.origin, config.corsAllowedOrigins);
      const network = await networks.findBySlug(request.params.slug);
      if (!network) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Network not found." });
      }
      const gate = await authorizeArtifactRead(network, request);
      if (!gate.allowed) {
        return reply.code(gate.status).send({
          error: gate.status === 403 ? "FORBIDDEN" : "NOT_FOUND",
          message: gate.reason,
        });
      }
      const targetVersion =
        request.params.version === "latest" ? network.latestPublishedVersion : request.params.version;
      if (!targetVersion) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "No published version found." });
      }
      const ver = await publishes.findVersion(network.id, targetVersion);
      if (!ver || !ver.linksJson) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "No links.json published for this version." });
      }
      reply.header("Content-Type", "application/json; charset=utf-8");
      return ver.linksJson;
    },
  );

  app.get<{ Params: { slug: string; version: string } }>(
    "/networks/:slug/:version/bundle",
    async (request, reply) => {
      setPublicCors(reply, request.headers.origin, config.corsAllowedOrigins);
      const network = await networks.findBySlug(request.params.slug);
      if (!network || network.visibility === "private" || network.status !== "published") {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Public bundle not found." });
      }
      const ver = await publishes.findVersion(network.id, request.params.version);
      if (!ver || !ver.manifestEntryJson) {
        return reply.code(404).send({ error: "NOT_FOUND", message: "Published version not found." });
      }
      const manifestEntry = JSON.parse(ver.manifestEntryJson) as ManifestNetworkEntry;
      return {
        spec_profile: WWAW_SPEC_PROFILE,
        slug: network.slug,
        version: ver.version,
        checksum_sha256: ver.checksumSha256,
        files: {
          "agent-manifest.json": {
            spec_profile: WWAW_SPEC_PROFILE,
            site: { name: network.title, origin: baseOrigin },
            generated_at: new Date().toISOString(),
            policies: {
              caller_controls_router: true,
              cross_origin_requires_consent: true,
              private_context_stripped: true,
            },
            allowed_peers: [],
            networks: [{ ...manifestEntry, network_url: `./${network.slug}.network.json` }],
          },
          [`${network.slug}.network.json`]: JSON.parse(ver.resolvedNetworkJson),
          ...(ver.linksJson ? { "links.json": JSON.parse(ver.linksJson) } : {}),
        },
      };
    },
  );

  // Explicit CORS preflight for public WWAW routes
  app.options("/networks/*", async (req, reply) => {
    setPublicCors(reply, req.headers.origin, config.corsAllowedOrigins);
    return reply.code(204).send();
  });
}
