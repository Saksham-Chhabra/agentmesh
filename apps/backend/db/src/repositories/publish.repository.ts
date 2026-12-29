import crypto from "node:crypto";
import type { ResolvedNetwork } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

export interface VersionMetadataSnapshot {
  pricingMode: "free_local" | "per_execution" | "subscription";
  priceMicrocredits: number;
  visibility: "public" | "discoverable" | "private";
  frontAgent: string;
  agentCount: number;
  modelTier: string;
  maxSteps: number;
  maxDelegationDepth: number;
  maxExecutionSeconds: number;
  maxTokens: number;
  activePlans: Array<{
    name: string;
    billingMode: string;
    basePriceMicrocredits: number;
    per1kInputMicrocredits: number;
    per1kOutputMicrocredits: number;
    toolCallMicrocredits: number;
    monthlyAllowanceInvocations: number | null;
  }>;
}

export interface PublishedVersionRecord {
  id: string;
  networkId: string;
  version: string;
  checksumSha256: string;
  isPublished: boolean;
  publishedAt: string | null;
  createdAt: string;
  snapshot: VersionMetadataSnapshot | null;
  artifacts: Array<{
    artifactType: "network_json" | "agent_manifest" | "links_json" | "documentation";
    publicUrl: string | null;
    visibility: "public" | "discoverable" | "private";
    checksumSha256: string;
    sizeBytes: number;
  }>;
}

export interface PublicNetworkCatalogRow {
  networkId: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  visibility: "public" | "discoverable" | "private";
  frontAgent: string;
  pricingMode: "free_local" | "per_execution" | "subscription";
  priceMicrocredits: number;
  latestPublishedVersion: string;
  tags: string[];
  capabilities: string[];
  checksumSha256: string;
  hasLinks: boolean;
}

export interface NetworkPermissionRecord {
  id: string;
  networkId: string;
  granteeUserId: string;
  granteeEmail: string;
  permission: "read" | "execute" | "manage";
  grantedByUserId: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export class PublishRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public findVersion(networkId: string, version: string): {
    id: string;
    networkId: string;
    version: string;
    hoconSource: string;
    resolvedNetworkJson: string;
    manifestEntryJson: string | null;
    linksJson: string | null;
    checksumSha256: string;
    isPublished: boolean;
    publishedAt: string | null;
  } | null {
    const row = this.db.raw
      .prepare(
        `SELECT id, network_id, version, hocon_source, resolved_network_json, manifest_entry_json, links_json,
                checksum_sha256, is_published, published_at
         FROM network_versions
         WHERE network_id = ? AND version = ?`,
      )
      .get<{
        id: string;
        network_id: string;
        version: string;
        hocon_source: string;
        resolved_network_json: string;
        manifest_entry_json: string | null;
        links_json: string | null;
        checksum_sha256: string;
        is_published: number;
        published_at: string | null;
      }>(networkId, version);
    if (!row) return null;
    return {
      id: row.id,
      networkId: row.network_id,
      version: row.version,
      hoconSource: row.hocon_source,
      resolvedNetworkJson: row.resolved_network_json,
      manifestEntryJson: row.manifest_entry_json,
      linksJson: row.links_json,
      checksumSha256: row.checksum_sha256,
      isPublished: row.is_published === 1,
      publishedAt: row.published_at,
    };
  }

  public publishVersion(input: {
    networkId: string;
    slug: string;
    version: string;
    visibility: "public" | "discoverable" | "private";
    pricingMode: "free_local" | "per_execution" | "subscription";
    hoconSource: string;
    resolvedNetwork: ResolvedNetwork;
    manifestEntry: Record<string, unknown>;
    linksJson: Record<string, unknown> | null;
    documentationMd: string | null;
    artifacts: Array<{
      artifactType: "network_json" | "agent_manifest" | "links_json" | "documentation";
      storageKey: string;
      publicUrl: string | null;
      contentType: string;
      checksumSha256: string;
      sizeBytes: number;
    }>;
    checksumSha256: string;
  }): PublishedVersionRecord {
    const now = new Date().toISOString();
    const versionId = crypto.randomUUID();
    const hasExternalTools = input.resolvedNetwork.tools.some((a) =>
      a.tools.some((t) => t.startsWith("mcp:") || t.startsWith("peer:")),
    );
    const executionBadge =
      input.visibility === "private"
        ? "private_auth"
        : input.pricingMode === "free_local"
          ? "browser_public"
          : "hosted_paid";

    const capabilities = input.resolvedNetwork.tools.map((a) => a.name);
    const modelReqs = Array.from(
      new Set(
        input.resolvedNetwork.tools
          .map((a) => a.model_preference ?? input.resolvedNetwork.llm_config?.tier ?? "caller_default"),
      ),
    );

    return this.db.transaction(() => {
      this.db.raw
        .prepare(
          `INSERT INTO network_versions (
            id, network_id, version, hocon_source, resolved_network_json,
            manifest_entry_json, links_json, checksum_sha256, is_published, published_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        )
        .run(
          versionId,
          input.networkId,
          input.version,
          input.hoconSource,
          JSON.stringify(input.resolvedNetwork, null, 2),
          JSON.stringify(input.manifestEntry),
          input.linksJson ? JSON.stringify(input.linksJson, null, 2) : null,
          input.checksumSha256,
          now,
          now,
        );

      const insertArtifact = this.db.raw.prepare(
        `INSERT INTO published_artifacts (
          id, network_id, version, artifact_type, storage_key, public_url,
          visibility, content_type, checksum_sha256, size_bytes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );

      for (const art of input.artifacts) {
        insertArtifact.run(
          crypto.randomUUID(),
          input.networkId,
          input.version,
          art.artifactType,
          art.storageKey,
          art.publicUrl,
          input.visibility,
          art.contentType,
          art.checksumSha256,
          art.sizeBytes,
          now,
        );
      }

      this.db.raw
        .prepare(
          `UPDATE networks
           SET latest_published_version = ?, status = 'published', updated_at = ?
           WHERE id = ?`,
        )
        .run(input.version, now, input.networkId);

      // Update marketplace listing metadata for public & discoverable networks
      if (input.visibility !== "private") {
        this.db.raw
          .prepare(
            `INSERT INTO marketplace_listings (
              network_id, headline, documentation_md, examples_json, capabilities_json,
              model_requirements_json, has_external_tools, execution_badge, featured, updated_at
            ) VALUES (?, ?, ?, '[]', ?, ?, ?, ?, 0, ?)
            ON CONFLICT(network_id) DO UPDATE SET
              headline = excluded.headline,
              documentation_md = excluded.documentation_md,
              capabilities_json = excluded.capabilities_json,
              model_requirements_json = excluded.model_requirements_json,
              has_external_tools = excluded.has_external_tools,
              execution_badge = excluded.execution_badge,
              updated_at = excluded.updated_at`,
          )
          .run(
            input.networkId,
            input.resolvedNetwork.metadata?.description ?? "",
            input.documentationMd ?? "",
            JSON.stringify(capabilities),
            JSON.stringify(modelReqs),
            hasExternalTools ? 1 : 0,
            executionBadge,
            now,
          );
      } else {
        this.db.raw.prepare("DELETE FROM marketplace_listings WHERE network_id = ?").run(input.networkId);
      }

      return {
        id: versionId,
        networkId: input.networkId,
        version: input.version,
        checksumSha256: input.checksumSha256,
        isPublished: true,
        publishedAt: now,
        createdAt: now,
        snapshot: (input.manifestEntry._snapshot as VersionMetadataSnapshot | undefined) ?? null,
        artifacts: input.artifacts.map((a) => ({
          artifactType: a.artifactType,
          publicUrl: a.publicUrl,
          visibility: input.visibility,
          checksumSha256: a.checksumSha256,
          sizeBytes: a.sizeBytes,
        })),
      };
    });
  }

  public listVersions(networkId: string): PublishedVersionRecord[] {
    const versionRows = this.db.raw
      .prepare(
        `SELECT id, network_id, version, checksum_sha256, is_published, published_at, created_at,
                manifest_entry_json, resolved_network_json
         FROM network_versions
         WHERE network_id = ?
         ORDER BY created_at DESC`,
      )
      .all<{
        id: string;
        network_id: string;
        version: string;
        checksum_sha256: string;
        is_published: number;
        published_at: string | null;
        created_at: string;
        manifest_entry_json: string | null;
        resolved_network_json: string | null;
      }>(networkId);

    const artifactRows = this.db.raw
      .prepare(
        `SELECT version, artifact_type, public_url, visibility, checksum_sha256, size_bytes
         FROM published_artifacts
         WHERE network_id = ?`,
      )
      .all<{
        version: string;
        artifact_type: PublishedVersionRecord["artifacts"][number]["artifactType"];
        public_url: string | null;
        visibility: "public" | "discoverable" | "private";
        checksum_sha256: string;
        size_bytes: number;
      }>(networkId);

    const byVersion = new Map<string, PublishedVersionRecord["artifacts"]>();
    for (const a of artifactRows) {
      const list = byVersion.get(a.version) ?? [];
      list.push({
        artifactType: a.artifact_type,
        publicUrl: a.public_url,
        visibility: a.visibility,
        checksumSha256: a.checksum_sha256,
        sizeBytes: Number(a.size_bytes),
      });
      byVersion.set(a.version, list);
    }

    return versionRows.map((v) => {
      let snapshot: VersionMetadataSnapshot | null = null;
      try {
        const entry = v.manifest_entry_json ? (JSON.parse(v.manifest_entry_json) as Record<string, unknown>) : null;
        if (entry && entry._snapshot && typeof entry._snapshot === "object") {
          snapshot = entry._snapshot as VersionMetadataSnapshot;
        } else if (v.resolved_network_json) {
          const resolved = JSON.parse(v.resolved_network_json) as ResolvedNetwork;
          snapshot = {
            pricingMode: "free_local",
            priceMicrocredits: 0,
            visibility: "public",
            frontAgent: resolved.tools[0]?.name ?? "",
            agentCount: resolved.tools.length,
            modelTier: "caller_default",
            maxSteps: resolved.max_steps ?? 0,
            maxDelegationDepth: 0,
            maxExecutionSeconds: resolved.max_execution_seconds ?? 0,
            maxTokens: resolved.llm_config?.max_tokens ?? 0,
            activePlans: [],
          };
        }
      } catch {
        snapshot = null;
      }
      return {
        id: v.id,
        networkId: v.network_id,
        version: v.version,
        checksumSha256: v.checksum_sha256,
        isPublished: v.is_published === 1,
        publishedAt: v.published_at,
        createdAt: v.created_at,
        snapshot,
        artifacts: byVersion.get(v.version) ?? [],
      };
    });
  }

  public listPublicManifestNetworks(): PublicNetworkCatalogRow[] {
    const rows = this.db.raw
      .prepare(
        `SELECT n.id AS network_id, n.slug, n.title, n.description, n.category, n.visibility,
                n.front_agent, n.pricing_mode, n.price_microcredits, n.latest_published_version,
                nv.checksum_sha256, nv.links_json, nv.resolved_network_json
         FROM networks n
         INNER JOIN network_versions nv
           ON nv.network_id = n.id AND nv.version = n.latest_published_version
         WHERE n.status = 'published'
           AND n.visibility IN ('public', 'discoverable')
           AND n.latest_published_version IS NOT NULL
         ORDER BY n.updated_at DESC`,
      )
      .all<{
        network_id: string;
        slug: string;
        title: string;
        description: string;
        category: string;
        visibility: "public" | "discoverable";
        front_agent: string;
        pricing_mode: "free_local" | "per_execution" | "subscription";
        price_microcredits: number;
        latest_published_version: string;
        checksum_sha256: string;
        links_json: string | null;
        resolved_network_json: string;
      }>();

    return rows.map((r) => {
      const resolved = JSON.parse(r.resolved_network_json) as ResolvedNetwork;
      return {
        networkId: r.network_id,
        slug: r.slug,
        title: r.title,
        description: r.description,
        category: r.category,
        visibility: r.visibility,
        frontAgent: r.front_agent,
        pricingMode: r.pricing_mode,
        priceMicrocredits: Number(r.price_microcredits),
        latestPublishedVersion: r.latest_published_version,
        tags: resolved.metadata?.tags ?? [],
        capabilities: resolved.tools.map((a) => a.name),
        checksumSha256: r.checksum_sha256,
        hasLinks: Boolean(r.links_json),
      };
    });
  }

  public unpublish(networkId: string, ownerUserId: string): boolean {
    const now = new Date().toISOString();
    return this.db.transaction(() => {
      const res = this.db.raw
        .prepare("UPDATE networks SET status = 'archived', updated_at = ? WHERE id = ? AND owner_user_id = ?")
        .run(now, networkId, ownerUserId);
      if (Number(res.changes) === 0) return false;
      this.db.raw.prepare("DELETE FROM marketplace_listings WHERE network_id = ?").run(networkId);
      return true;
    });
  }

  // ---------------------------------------------------------------------------
  // Network ACL Permissions (for Private & Discoverable Access Control)
  // ---------------------------------------------------------------------------
  public grantPermission(input: {
    networkId: string;
    granteeUserId: string;
    permission: "read" | "execute" | "manage";
    grantedByUserId: string;
    expiresAt?: string | null;
  }): void {
    const now = new Date().toISOString();
    this.db.raw
      .prepare(
        `INSERT OR REPLACE INTO network_permissions
         (id, network_id, grantee_user_id, permission, granted_by_user_id, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        crypto.randomUUID(),
        input.networkId,
        input.granteeUserId,
        input.permission,
        input.grantedByUserId,
        input.expiresAt ?? null,
        now,
      );
  }

  public revokePermission(networkId: string, granteeUserId: string, permission: string): boolean {
    const res = this.db.raw
      .prepare("DELETE FROM network_permissions WHERE network_id = ? AND grantee_user_id = ? AND permission = ?")
      .run(networkId, granteeUserId, permission);
    return Number(res.changes) > 0;
  }

  public listPermissions(networkId: string): NetworkPermissionRecord[] {
    const rows = this.db.raw
      .prepare(
        `SELECT p.id, p.network_id, p.grantee_user_id, u.email AS grantee_email,
                p.permission, p.granted_by_user_id, p.expires_at, p.created_at
         FROM network_permissions p
         INNER JOIN users u ON u.id = p.grantee_user_id
         WHERE p.network_id = ?
         ORDER BY p.created_at DESC`,
      )
      .all<{
        id: string;
        network_id: string;
        grantee_user_id: string;
        grantee_email: string;
        permission: "read" | "execute" | "manage";
        granted_by_user_id: string | null;
        expires_at: string | null;
        created_at: string;
      }>(networkId);
    return rows.map((r) => ({
      id: r.id,
      networkId: r.network_id,
      granteeUserId: r.grantee_user_id,
      granteeEmail: r.grantee_email,
      permission: r.permission,
      grantedByUserId: r.granted_by_user_id,
      expiresAt: r.expires_at,
      createdAt: r.created_at,
    }));
  }

  public hasUserPermission(networkId: string, userId: string, permission: "read" | "execute" | "manage"): boolean {
    const row = this.db.raw
      .prepare(
        `SELECT expires_at FROM network_permissions
         WHERE network_id = ? AND grantee_user_id = ? AND permission = ?`,
      )
      .get<{ expires_at: string | null }>(networkId, userId, permission);
    if (!row) return false;
    if (row.expires_at && Date.parse(row.expires_at) <= Date.now()) return false;
    return true;
  }
}
