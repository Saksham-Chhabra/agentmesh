import crypto from "node:crypto";
import type { McpIntegrationInput, StoredMcpIntegration } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

interface McpDoc {
  _id: string;
  owner_user_id: string;
  name: string;
  endpoint_url: string;
  description: string;
  auth_mode: StoredMcpIntegration["authMode"];
  auth_env_ref: string | null;
  approved_tools: string[];
  requires_write_confirmation: boolean;
  user_consented: boolean;
  status: StoredMcpIntegration["status"];
  created_at: string;
  updated_at: string;
}

function mapMcp(doc: McpDoc): StoredMcpIntegration {
  return {
    id: doc._id,
    ownerUserId: doc.owner_user_id,
    name: doc.name,
    endpointUrl: doc.endpoint_url,
    description: doc.description,
    authMode: doc.auth_mode,
    authEnvRef: doc.auth_env_ref,
    approvedTools: doc.approved_tools ?? [],
    requiresWriteConfirmation: Boolean(doc.requires_write_confirmation),
    userConsented: Boolean(doc.user_consented),
    status: doc.status,
    createdAt: doc.created_at,
    updatedAt: doc.updated_at,
  };
}

export class McpIntegrationRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public async create(ownerUserId: string, input: McpIntegrationInput): Promise<StoredMcpIntegration> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const doc: McpDoc = {
      _id: id,
      owner_user_id: ownerUserId,
      name: input.name,
      endpoint_url: input.endpointUrl,
      description: input.description,
      auth_mode: input.authMode,
      auth_env_ref: input.authEnvRef ?? null,
      approved_tools: [...input.approvedTools],
      requires_write_confirmation: Boolean(input.requiresWriteConfirmation),
      user_consented: Boolean(input.userConsented),
      status: input.userConsented ? "active" : "pending_approval",
      created_at: now,
      updated_at: now,
    };
    const col = await this.db.col<McpDoc>("mcp_integrations");
    await col.insertOne(doc, { session: this.db.session() });
    return mapMcp(doc);
  }

  public async findById(id: string): Promise<StoredMcpIntegration | null> {
    const col = await this.db.col<McpDoc>("mcp_integrations");
    const doc = await col.findOne({ _id: id }, { session: this.db.session() });
    return doc ? mapMcp(doc) : null;
  }

  public async listByOwner(ownerUserId: string): Promise<StoredMcpIntegration[]> {
    const col = await this.db.col<McpDoc>("mcp_integrations");
    const docs = await col
      .find({ owner_user_id: ownerUserId }, { session: this.db.session() })
      .sort({ updated_at: -1 })
      .toArray();
    return docs.map(mapMcp);
  }

  public async updateApprovedTools(
    id: string,
    ownerUserId: string,
    approvedTools: string[],
  ): Promise<StoredMcpIntegration | null> {
    const col = await this.db.col<McpDoc>("mcp_integrations");
    const doc = await col.findOneAndUpdate(
      { _id: id, owner_user_id: ownerUserId },
      { $set: { approved_tools: [...approvedTools], updated_at: new Date().toISOString() } },
      { returnDocument: "after", session: this.db.session() },
    );
    return doc ? mapMcp(doc) : null;
  }

  public async revoke(id: string, ownerUserId: string): Promise<boolean> {
    const col = await this.db.col<McpDoc>("mcp_integrations");
    const res = await col.updateOne(
      { _id: id, owner_user_id: ownerUserId },
      { $set: { status: "revoked", updated_at: new Date().toISOString() } },
      { session: this.db.session() },
    );
    return res.matchedCount > 0;
  }
}
