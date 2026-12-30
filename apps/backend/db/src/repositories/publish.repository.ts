import crypto from "node:crypto";
import type { ResolvedNetwork } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";
import type { MarketplaceListingDoc } from "./marketplace.repository.js";
import type { NetworkDoc } from "./network.repository.js";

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

interface NetworkVersionDoc {
  _id: string;
  network_id: string;
  version: string;
  hocon_source: string;
  resolved_network: ResolvedNetwork;
  manifest_entry: Record<string, unknown> | null;
  links: Record<string, unknown> | null;
  checksum_sha256: string;
  is_published: boolean;
  published_at: string | null;
  created_at: string;
}

interface ArtifactDoc {
  _id: string;
  network_id: string;
  version: string;
  artifact_type: "network_json" | "agent_manifest" | "links_json" | "documentation";
  storage_key: string;
  public_url: string | null;
  visibility: "public" | "discoverable" | "private";
  content_type: string;
  checksum_sha256: string;
  size_bytes: number;
  created_at: string;
}

interface PermissionDoc {
  _id: string;
  network_id: string;
  grantee_user_id: string;
  permission: "read" | "execute" | "manage";
  granted_by_user_id: string | null;
  expires_at: string | null;
  created_at: string;
}

interface UserEmailDoc {
  _id: string;
  email: string;
}

export class PublishRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public async findVersion(networkId: string, version: string): Promise<{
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
  } | null> {
    const col = await this.db.col<NetworkVersionDoc>("network_versions");
    const doc = await col.findOne({ network_id: networkId, version }, { session: this.db.session() });
    if (!doc) return null;
    return {
      id: doc._id,
      networkId: doc.network_id,
      version: doc.version,
      hoconSource: doc.hocon_source,
      resolvedNetworkJson: JSON.stringify(doc.resolved_network, null, 2),
      manifestEntryJson: doc.manifest_entry ? JSON.stringify(doc.manifest_entry) : null,
      linksJson: doc.links ? JSON.stringify(doc.links, null, 2) : null,
      checksumSha256: doc.checksum_sha256,
      isPublished: Boolean(doc.is_published),
      publishedAt: doc.published_at,
    };
  }

  public async publishVersion(input: {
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
  }): Promise<PublishedVersionRecord> {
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

    return this.db.transaction(async () => {
      const [versCol, artsCol, netsCol, listingsCol] = await Promise.all([
        this.db.col<NetworkVersionDoc>("network_versions"),
        this.db.col<ArtifactDoc>("published_artifacts"),
        this.db.col<NetworkDoc>("networks"),
        this.db.col<MarketplaceListingDoc>("marketplace_listings"),
      ]);

      await versCol.insertOne(
        {
          _id: versionId,
          network_id: input.networkId,
          version: input.version,
          hocon_source: input.hoconSource,
          resolved_network: input.resolvedNetwork,
          manifest_entry: input.manifestEntry,
          links: input.linksJson,
          checksum_sha256: input.checksumSha256,
          is_published: true,
          published_at: now,
          created_at: now,
        },
        { session: this.db.session() },
      );

      if (input.artifacts.length > 0) {
        await artsCol.insertMany(
          input.artifacts.map((art) => ({
            _id: crypto.randomUUID(),
            network_id: input.networkId,
            version: input.version,
            artifact_type: art.artifactType,
            storage_key: art.storageKey,
            public_url: art.publicUrl,
            visibility: input.visibility,
            content_type: art.contentType,
            checksum_sha256: art.checksumSha256,
            size_bytes: art.sizeBytes,
            created_at: now,
          })),
          { session: this.db.session() },
        );
      }

      await netsCol.updateOne(
        { _id: input.networkId },
        {
          $set: {
            latest_published_version: input.version,
            status: "published",
            updated_at: now,
          },
        },
        { session: this.db.session() },
      );

      if (input.visibility !== "private") {
        await listingsCol.updateOne(
          { _id: input.networkId },
          {
            $set: {
              headline: input.resolvedNetwork.metadata?.description ?? "",
              documentation_md: input.documentationMd ?? "",
              capabilities,
              model_requirements: modelReqs,
              has_external_tools: hasExternalTools,
              execution_badge: executionBadge,
              updated_at: now,
            },
            $setOnInsert: {
              examples: [],
              featured: false,
            },
          },
          { upsert: true, session: this.db.session() },
        );
      } else {
        await listingsCol.deleteOne({ _id: input.networkId }, { session: this.db.session() });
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

  public async listVersions(networkId: string): Promise<PublishedVersionRecord[]> {
    const [versCol, artsCol] = await Promise.all([
      this.db.col<NetworkVersionDoc>("network_versions"),
      this.db.col<ArtifactDoc>("published_artifacts"),
    ]);

    const [vers, arts] = await Promise.all([
      versCol
        .find({ network_id: networkId }, { session: this.db.session() })
        .sort({ created_at: -1 })
        .toArray(),
      artsCol.find({ network_id: networkId }, { session: this.db.session() }).toArray(),
    ]);

    const byVersion = new Map<string, PublishedVersionRecord["artifacts"]>();
    for (const a of arts) {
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

    return vers.map((v) => {
      let snapshot: VersionMetadataSnapshot | null = null;
      if (v.manifest_entry && v.manifest_entry._snapshot && typeof v.manifest_entry._snapshot === "object") {
        snapshot = v.manifest_entry._snapshot as VersionMetadataSnapshot;
      } else if (v.resolved_network) {
        snapshot = {
          pricingMode: "free_local",
          priceMicrocredits: 0,
          visibility: "public",
          frontAgent: v.resolved_network.tools[0]?.name ?? "",
          agentCount: v.resolved_network.tools.length,
          modelTier: "caller_default",
          maxSteps: v.resolved_network.max_steps ?? 0,
          maxDelegationDepth: 0,
          maxExecutionSeconds: v.resolved_network.max_execution_seconds ?? 0,
          maxTokens: v.resolved_network.llm_config?.max_tokens ?? 0,
          activePlans: [],
        };
      }
      return {
        id: v._id,
        networkId: v.network_id,
        version: v.version,
        checksumSha256: v.checksum_sha256,
        isPublished: Boolean(v.is_published),
        publishedAt: v.published_at,
        createdAt: v.created_at,
        snapshot,
        artifacts: byVersion.get(v.version) ?? [],
      };
    });
  }

  public async listPublicManifestNetworks(): Promise<PublicNetworkCatalogRow[]> {
    const [netsCol, versCol] = await Promise.all([
      this.db.col<NetworkDoc>("networks"),
      this.db.col<NetworkVersionDoc>("network_versions"),
    ]);

    const nets = await netsCol
      .find(
        {
          status: "published",
          visibility: { $in: ["public", "discoverable"] },
          latest_published_version: { $ne: null },
        },
        { session: this.db.session() },
      )
      .sort({ updated_at: -1 })
      .toArray();

    const rows: PublicNetworkCatalogRow[] = [];
    for (const n of nets) {
      const ver = await versCol.findOne(
        { network_id: n._id, version: n.latest_published_version! },
        { session: this.db.session() },
      );
      if (!ver) continue;
      rows.push({
        networkId: n._id,
        slug: n.slug,
        title: n.title,
        description: n.description,
        category: n.category,
        visibility: n.visibility as "public" | "discoverable",
        frontAgent: n.front_agent ?? ver.resolved_network.tools[0]?.name ?? "",
        pricingMode: n.pricing_mode,
        priceMicrocredits: Number(n.price_microcredits),
        latestPublishedVersion: n.latest_published_version!,
        tags: ver.resolved_network.metadata?.tags ?? [],
        capabilities: ver.resolved_network.tools.map((a) => a.name),
        checksumSha256: ver.checksum_sha256,
        hasLinks: Boolean(ver.links),
      });
    }
    return rows;
  }

  public async unpublish(networkId: string, ownerUserId: string): Promise<boolean> {
    return this.db.transaction(async () => {
      const [netsCol, listingsCol] = await Promise.all([
        this.db.col<NetworkDoc>("networks"),
        this.db.col<MarketplaceListingDoc>("marketplace_listings"),
      ]);
      const res = await netsCol.updateOne(
        { _id: networkId, owner_user_id: ownerUserId },
        { $set: { status: "archived", updated_at: new Date().toISOString() } },
        { session: this.db.session() },
      );
      if (res.matchedCount === 0) return false;
      await listingsCol.deleteOne({ _id: networkId }, { session: this.db.session() });
      return true;
    });
  }

  public async grantPermission(input: {
    networkId: string;
    granteeUserId: string;
    permission: "read" | "execute" | "manage";
    grantedByUserId: string;
    expiresAt?: string | null;
  }): Promise<void> {
    const col = await this.db.col<PermissionDoc>("network_permissions");
    const now = new Date().toISOString();
    await col.updateOne(
      {
        network_id: input.networkId,
        grantee_user_id: input.granteeUserId,
        permission: input.permission,
      },
      {
        $set: {
          granted_by_user_id: input.grantedByUserId,
          expires_at: input.expiresAt ?? null,
          created_at: now,
        },
        $setOnInsert: { _id: crypto.randomUUID() },
      },
      { upsert: true, session: this.db.session() },
    );
  }

  public async revokePermission(networkId: string, granteeUserId: string, permission: string): Promise<boolean> {
    const col = await this.db.col<PermissionDoc>("network_permissions");
    const res = await col.deleteOne(
      { network_id: networkId, grantee_user_id: granteeUserId, permission: permission as PermissionDoc["permission"] },
      { session: this.db.session() },
    );
    return res.deletedCount > 0;
  }

  public async listPermissions(networkId: string): Promise<NetworkPermissionRecord[]> {
    const [permsCol, usersCol] = await Promise.all([
      this.db.col<PermissionDoc>("network_permissions"),
      this.db.col<UserEmailDoc>("users"),
    ]);
    const docs = await permsCol
      .find({ network_id: networkId }, { session: this.db.session() })
      .sort({ created_at: -1 })
      .toArray();
    const users = await usersCol
      .find({ _id: { $in: docs.map((d) => d.grantee_user_id) } }, { session: this.db.session() })
      .toArray();
    const emailById = new Map(users.map((u) => [u._id, u.email]));

    return docs.map((r) => ({
      id: r._id,
      networkId: r.network_id,
      granteeUserId: r.grantee_user_id,
      granteeEmail: emailById.get(r.grantee_user_id) ?? "",
      permission: r.permission,
      grantedByUserId: r.granted_by_user_id,
      expiresAt: r.expires_at,
      createdAt: r.created_at,
    }));
  }

  public async hasUserPermission(
    networkId: string,
    userId: string,
    permission: "read" | "execute" | "manage",
  ): Promise<boolean> {
    const col = await this.db.col<PermissionDoc>("network_permissions");
    const doc = await col.findOne(
      { network_id: networkId, grantee_user_id: userId, permission },
      { session: this.db.session() },
    );
    if (!doc) return false;
    if (doc.expires_at && Date.parse(doc.expires_at) <= Date.now()) return false;
    return true;
  }
}
