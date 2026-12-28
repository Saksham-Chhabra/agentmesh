import crypto from "node:crypto";
import type {
  NetworkDraftDefinition,
  NetworkValidationResult,
  StoredNetwork,
} from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

interface NetworkRow {
  id: string;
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
  draft_definition_json: string | null;
  draft_hocon: string | null;
  draft_links_json: string | null;
  last_validation_json: string | null;
  created_at: string;
  updated_at: string;
}

function mapNetwork(row: NetworkRow): StoredNetwork {
  return {
    id: row.id,
    ownerUserId: row.owner_user_id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    category: row.category,
    visibility: row.visibility,
    frontAgent: row.front_agent,
    pricingMode: row.pricing_mode,
    priceMicrocredits: Number(row.price_microcredits),
    latestPublishedVersion: row.latest_published_version,
    status: row.status,
    maxDelegationDepth: Number(row.max_delegation_depth),
    maxExecutionSeconds: Number(row.max_execution_seconds),
    maxSteps: Number(row.max_steps),
    maxBudgetMicrocredits: Number(row.max_budget_microcredits),
    draftDefinition: row.draft_definition_json
      ? (JSON.parse(row.draft_definition_json) as NetworkDraftDefinition)
      : null,
    draftHocon: row.draft_hocon,
    draftLinks: row.draft_links_json ? (JSON.parse(row.draft_links_json) as Record<string, unknown>) : null,
    lastValidation: row.last_validation_json
      ? (JSON.parse(row.last_validation_json) as NetworkValidationResult)
      : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class NetworkRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  private syncDependencies(networkId: string, draft: NetworkDraftDefinition, now: string): void {
    this.db.raw.prepare("DELETE FROM agent_dependencies WHERE network_id = ?").run(networkId);
    const insert = this.db.raw.prepare(
      `INSERT OR IGNORE INTO agent_dependencies (id, network_id, source_agent_name, target_type, target_ref, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    for (const agent of draft.agents) {
      for (const target of agent.delegatesTo) {
        insert.run(crypto.randomUUID(), networkId, agent.name, "sub_agent", target, now);
      }
      for (const tool of agent.mcpToolRefs) {
        insert.run(crypto.randomUUID(), networkId, agent.name, "mcp_tool", tool, now);
      }
      for (const peer of agent.peerRefs) {
        insert.run(crypto.randomUUID(), networkId, agent.name, "peer_network", peer, now);
      }
    }
  }

  public create(input: {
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
  }): StoredNetwork {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    return this.db.transaction(() => {
      this.db.raw
        .prepare(
          `INSERT INTO networks (
            id, owner_user_id, slug, title, description, category, visibility, front_agent,
            pricing_mode, price_microcredits, status, max_delegation_depth, max_execution_seconds,
            max_steps, max_budget_microcredits, draft_definition_json, draft_hocon, draft_links_json,
            last_validation_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          input.ownerUserId,
          input.slug,
          input.title,
          input.description,
          input.category,
          input.visibility,
          input.draftDefinition.frontAgent,
          input.pricingMode,
          input.priceMicrocredits,
          input.draftDefinition.maxDelegationDepth,
          input.draftDefinition.maxExecutionSeconds,
          input.draftDefinition.maxSteps,
          input.draftDefinition.maxBudgetMicrocredits,
          JSON.stringify(input.draftDefinition),
          input.draftHocon,
          input.draftLinks ? JSON.stringify(input.draftLinks) : null,
          JSON.stringify(input.validation),
          now,
          now,
        );

      this.syncDependencies(id, input.draftDefinition, now);
      return this.findById(id)!;
    });
  }

  public findById(id: string): StoredNetwork | null {
    const row = this.db.raw.prepare("SELECT * FROM networks WHERE id = ?").get<NetworkRow>(id);
    return row ? mapNetwork(row) : null;
  }

  public findBySlug(slug: string): StoredNetwork | null {
    const row = this.db.raw
      .prepare("SELECT * FROM networks WHERE slug = ?")
      .get<NetworkRow>(slug.trim().toLowerCase());
    return row ? mapNetwork(row) : null;
  }

  public listByOwner(ownerUserId: string): StoredNetwork[] {
    const rows = this.db.raw
      .prepare("SELECT * FROM networks WHERE owner_user_id = ? ORDER BY updated_at DESC")
      .all<NetworkRow>(ownerUserId);
    return rows.map(mapNetwork);
  }

  public listAll(limit: number, offset: number): { items: StoredNetwork[]; total: number } {
    const rows = this.db.raw
      .prepare("SELECT * FROM networks ORDER BY updated_at DESC LIMIT ? OFFSET ?")
      .all<NetworkRow>(limit, offset);
    const totalRow = this.db.raw.prepare("SELECT COUNT(*) AS count FROM networks").get<{ count: number }>();
    return {
      items: rows.map(mapNetwork),
      total: Number(totalRow?.count ?? 0),
    };
  }

  public update(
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
  ): StoredNetwork | null {
    const existing = this.findById(id);
    if (!existing) return null;
    const now = new Date().toISOString();

    return this.db.transaction(() => {
      const def = patch.draftDefinition ?? existing.draftDefinition;
      this.db.raw
        .prepare(
          `UPDATE networks SET
            title = ?, description = ?, category = ?, visibility = ?, front_agent = ?,
            pricing_mode = ?, price_microcredits = ?, status = ?, max_delegation_depth = ?,
            max_execution_seconds = ?, max_steps = ?, max_budget_microcredits = ?,
            draft_definition_json = ?, draft_hocon = ?, draft_links_json = ?,
            last_validation_json = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(
          patch.title ?? existing.title,
          patch.description ?? existing.description,
          patch.category ?? existing.category,
          patch.visibility ?? existing.visibility,
          def?.frontAgent ?? existing.frontAgent,
          patch.pricingMode ?? existing.pricingMode,
          patch.priceMicrocredits ?? existing.priceMicrocredits,
          patch.status ?? existing.status,
          def?.maxDelegationDepth ?? existing.maxDelegationDepth,
          def?.maxExecutionSeconds ?? existing.maxExecutionSeconds,
          def?.maxSteps ?? existing.maxSteps,
          def?.maxBudgetMicrocredits ?? existing.maxBudgetMicrocredits,
          def ? JSON.stringify(def) : null,
          patch.draftHocon ?? existing.draftHocon,
          patch.draftLinks !== undefined
            ? patch.draftLinks
              ? JSON.stringify(patch.draftLinks)
              : null
            : existing.draftLinks
              ? JSON.stringify(existing.draftLinks)
              : null,
          patch.validation
            ? JSON.stringify(patch.validation)
            : existing.lastValidation
              ? JSON.stringify(existing.lastValidation)
              : null,
          now,
          id,
        );

      if (patch.draftDefinition) {
        this.syncDependencies(id, patch.draftDefinition, now);
      }
      return this.findById(id);
    });
  }

  public updateStatusAdmin(id: string, status: StoredNetwork["status"]): StoredNetwork | null {
    const now = new Date().toISOString();
    const res = this.db.raw
      .prepare("UPDATE networks SET status = ?, updated_at = ? WHERE id = ?")
      .run(status, now, id);
    if (Number(res.changes) === 0) return null;
    return this.findById(id);
  }

  public deleteByOwner(id: string, ownerUserId: string): boolean {
    const res = this.db.raw
      .prepare("DELETE FROM networks WHERE id = ? AND owner_user_id = ?")
      .run(id, ownerUserId);
    return Number(res.changes) > 0;
  }
}
