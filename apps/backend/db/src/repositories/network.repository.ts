import crypto from "node:crypto";
import type {
  NetworkDraftDefinition,
  NetworkValidationResult,
  StoredNetwork,
} from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

export interface NetworkDoc {
  _id: string;
  owner_user_id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  visibility: StoredNetwork["visibility"];
  front_agent: string | null;
  pricing_mode: StoredNetwork["pricingMode"];
  price_microcredits: number;
  latest_published_version: string | null;
  status: StoredNetwork["status"];
  max_delegation_depth: number;
  max_execution_seconds: number;
  max_steps: number;
  max_budget_microcredits: number;
  draft_definition: NetworkDraftDefinition | null;
  draft_hocon: string | null;
  draft_links: Record<string, unknown> | null;
  last_validation: NetworkValidationResult | null;
  created_at: string;
  updated_at: string;
}

interface DependencyDoc {
  _id: string;
  network_id: string;
  source_agent_name: string;
  target_type: "sub_agent" | "mcp_tool" | "peer_network";
  target_ref: string;
  created_at: string;
}

function mapNetwork(doc: NetworkDoc): StoredNetwork {
  return {
    id: doc._id,
    ownerUserId: doc.owner_user_id,
    slug: doc.slug,
    title: doc.title,
    description: doc.description,
    category: doc.category,
    visibility: doc.visibility,
    frontAgent: doc.front_agent,
    pricingMode: doc.pricing_mode,
    priceMicrocredits: Number(doc.price_microcredits),
    latestPublishedVersion: doc.latest_published_version,
    status: doc.status,
    maxDelegationDepth: Number(doc.max_delegation_depth),
    maxExecutionSeconds: Number(doc.max_execution_seconds),
    maxSteps: Number(doc.max_steps),
    maxBudgetMicrocredits: Number(doc.max_budget_microcredits),
    draftDefinition: doc.draft_definition ?? null,
    draftHocon: doc.draft_hocon ?? null,
    draftLinks: doc.draft_links ?? null,
    lastValidation: doc.last_validation ?? null,
    createdAt: doc.created_at,
    updatedAt: doc.updated_at,
  };
}

export class NetworkRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  private async syncDependencies(
    networkId: string,
    draft: NetworkDraftDefinition,
    now: string,
  ): Promise<void> {
    const col = await this.db.col<DependencyDoc>("agent_dependencies");
    await col.deleteMany({ network_id: networkId }, { session: this.db.session() });

    const seen = new Set<string>();
    const docs: DependencyDoc[] = [];
    const push = (src: string, type: DependencyDoc["target_type"], ref: string) => {
      const key = `${src}|${type}|${ref}`;
      if (seen.has(key)) return;
      seen.add(key);
      docs.push({
        _id: crypto.randomUUID(),
        network_id: networkId,
        source_agent_name: src,
        target_type: type,
        target_ref: ref,
        created_at: now,
      });
    };

    for (const agent of draft.agents) {
      for (const target of agent.delegatesTo) push(agent.name, "sub_agent", target);
      for (const tool of agent.mcpToolRefs) push(agent.name, "mcp_tool", tool);
      for (const peer of agent.peerRefs) push(agent.name, "peer_network", peer);
    }
    if (docs.length > 0) {
      await col.insertMany(docs, { session: this.db.session() });
    }
  }

  public async create(input: {
    ownerUserId: string;
    slug: string;
    title: string;
    description: string;
    category: string;
    visibility: StoredNetwork["visibility"];
    pricingMode: StoredNetwork["pricingMode"];
    priceMicrocredits: number;
    draftDefinition: NetworkDraftDefinition;
    draftHocon: string;
    draftLinks: Record<string, unknown> | null;
    validation: NetworkValidationResult;
  }): Promise<StoredNetwork> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const doc: NetworkDoc = {
      _id: id,
      owner_user_id: input.ownerUserId,
      slug: input.slug,
      title: input.title,
      description: input.description,
      category: input.category,
      visibility: input.visibility,
      front_agent: input.draftDefinition.frontAgent,
      pricing_mode: input.pricingMode,
      price_microcredits: input.priceMicrocredits,
      latest_published_version: null,
      status: "draft",
      max_delegation_depth: input.draftDefinition.maxDelegationDepth,
      max_execution_seconds: input.draftDefinition.maxExecutionSeconds,
      max_steps: input.draftDefinition.maxSteps,
      max_budget_microcredits: input.draftDefinition.maxBudgetMicrocredits,
      draft_definition: input.draftDefinition,
      draft_hocon: input.draftHocon,
      draft_links: input.draftLinks,
      last_validation: input.validation,
      created_at: now,
      updated_at: now,
    };

    return this.db.transaction(async () => {
      const col = await this.db.col<NetworkDoc>("networks");
      await col.insertOne(doc, { session: this.db.session() });
      await this.syncDependencies(id, input.draftDefinition, now);
      return mapNetwork(doc);
    });
  }

  public async findById(id: string): Promise<StoredNetwork | null> {
    const col = await this.db.col<NetworkDoc>("networks");
    const doc = await col.findOne({ _id: id }, { session: this.db.session() });
    return doc ? mapNetwork(doc) : null;
  }

  public async findBySlug(slug: string): Promise<StoredNetwork | null> {
    const col = await this.db.col<NetworkDoc>("networks");
    const doc = await col.findOne({ slug: slug.trim().toLowerCase() }, { session: this.db.session() });
    return doc ? mapNetwork(doc) : null;
  }

  public async listByOwner(ownerUserId: string): Promise<StoredNetwork[]> {
    const col = await this.db.col<NetworkDoc>("networks");
    const docs = await col
      .find({ owner_user_id: ownerUserId }, { session: this.db.session() })
      .sort({ updated_at: -1 })
      .toArray();
    return docs.map(mapNetwork);
  }

  public async listAll(limit: number, offset: number): Promise<{ items: StoredNetwork[]; total: number }> {
    const col = await this.db.col<NetworkDoc>("networks");
    const [docs, total] = await Promise.all([
      col
        .find({}, { session: this.db.session() })
        .sort({ updated_at: -1 })
        .skip(offset)
        .limit(limit)
        .toArray(),
      col.countDocuments({}, { session: this.db.session() }),
    ]);
    return { items: docs.map(mapNetwork), total };
  }

  public async update(
    id: string,
    patch: {
      title?: string;
      description?: string;
      category?: string;
      visibility?: StoredNetwork["visibility"];
      pricingMode?: StoredNetwork["pricingMode"];
      priceMicrocredits?: number;
      status?: "draft" | "archived";
      draftDefinition?: NetworkDraftDefinition;
      draftHocon?: string;
      draftLinks?: Record<string, unknown> | null;
      validation?: NetworkValidationResult;
    },
  ): Promise<StoredNetwork | null> {
    const existing = await this.findById(id);
    if (!existing) return null;
    const now = new Date().toISOString();

    return this.db.transaction(async () => {
      const def = patch.draftDefinition ?? existing.draftDefinition;
      const col = await this.db.col<NetworkDoc>("networks");
      const doc = await col.findOneAndUpdate(
        { _id: id },
        {
          $set: {
            title: patch.title ?? existing.title,
            description: patch.description ?? existing.description,
            category: patch.category ?? existing.category,
            visibility: patch.visibility ?? existing.visibility,
            front_agent: def?.frontAgent ?? existing.frontAgent,
            pricing_mode: patch.pricingMode ?? existing.pricingMode,
            price_microcredits: patch.priceMicrocredits ?? existing.priceMicrocredits,
            status: patch.status ?? existing.status,
            max_delegation_depth: def?.maxDelegationDepth ?? existing.maxDelegationDepth,
            max_execution_seconds: def?.maxExecutionSeconds ?? existing.maxExecutionSeconds,
            max_steps: def?.maxSteps ?? existing.maxSteps,
            max_budget_microcredits: def?.maxBudgetMicrocredits ?? existing.maxBudgetMicrocredits,
            draft_definition: def ?? null,
            draft_hocon: patch.draftHocon ?? existing.draftHocon,
            draft_links: patch.draftLinks !== undefined ? patch.draftLinks : existing.draftLinks,
            last_validation: patch.validation ?? existing.lastValidation,
            updated_at: now,
          },
        },
        { returnDocument: "after", session: this.db.session() },
      );

      if (patch.draftDefinition) {
        await this.syncDependencies(id, patch.draftDefinition, now);
      }
      return doc ? mapNetwork(doc) : null;
    });
  }

  public async updateStatusAdmin(id: string, status: StoredNetwork["status"]): Promise<StoredNetwork | null> {
    const col = await this.db.col<NetworkDoc>("networks");
    const doc = await col.findOneAndUpdate(
      { _id: id },
      { $set: { status, updated_at: new Date().toISOString() } },
      { returnDocument: "after", session: this.db.session() },
    );
    return doc ? mapNetwork(doc) : null;
  }

  public async deleteByOwner(id: string, ownerUserId: string): Promise<boolean> {
    const col = await this.db.col<NetworkDoc>("networks");
    const res = await col.deleteOne({ _id: id, owner_user_id: ownerUserId }, { session: this.db.session() });
    if (res.deletedCount === 0) return false;
    const depsCol = await this.db.col<DependencyDoc>("agent_dependencies");
    await depsCol.deleteMany({ network_id: id }, { session: this.db.session() });
    return true;
  }
}
