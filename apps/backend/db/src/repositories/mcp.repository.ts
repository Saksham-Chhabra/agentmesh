import crypto from "node:crypto";
import type { McpIntegrationInput, StoredMcpIntegration } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

interface McpRow {
  id: string;
  owner_user_id: string;
  name: string;
  endpoint_url: string;
  description: string;
  auth_mode: StoredMcpIntegration["authMode"];
  auth_env_ref: string | null;
  approved_tools_json: string;
  requires_write_confirmation: number;
  user_consented: number;
  status: StoredMcpIntegration["status"];
  created_at: string;
  updated_at: string;
}

function mapMcp(row: McpRow): StoredMcpIntegration {
  return {
    id: row.id,
    ownerUserId: row.owner_user_id,
    name: row.name,
    endpointUrl: row.endpoint_url,
    description: row.description,
    authMode: row.auth_mode,
    authEnvRef: row.auth_env_ref,
    approvedTools: JSON.parse(row.approved_tools_json) as string[],
    requiresWriteConfirmation: row.requires_write_confirmation === 1,
    userConsented: row.user_consented === 1,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class McpIntegrationRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public create(ownerUserId: string, input: McpIntegrationInput): StoredMcpIntegration {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const status = input.userConsented ? "active" : "pending_approval";
    this.db.raw
      .prepare(
        `INSERT INTO mcp_integrations (
          id, owner_user_id, name, endpoint_url, description, auth_mode, auth_env_ref,
          approved_tools_json, requires_write_confirmation, user_consented, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        ownerUserId,
        input.name,
        input.endpointUrl,
        input.description,
        input.authMode,
        input.authEnvRef ?? null,
        JSON.stringify(input.approvedTools),
        input.requiresWriteConfirmation ? 1 : 0,
        input.userConsented ? 1 : 0,
        status,
        now,
        now,
      );
    return this.findById(id)!;
  }

  public findById(id: string): StoredMcpIntegration | null {
    const row = this.db.raw.prepare("SELECT * FROM mcp_integrations WHERE id = ?").get<McpRow>(id);
    return row ? mapMcp(row) : null;
  }

  public listByOwner(ownerUserId: string): StoredMcpIntegration[] {
    const rows = this.db.raw
      .prepare("SELECT * FROM mcp_integrations WHERE owner_user_id = ? ORDER BY updated_at DESC")
      .all<McpRow>(ownerUserId);
    return rows.map(mapMcp);
  }

  public updateApprovedTools(id: string, ownerUserId: string, approvedTools: string[]): StoredMcpIntegration | null {
    const now = new Date().toISOString();
    const res = this.db.raw
      .prepare("UPDATE mcp_integrations SET approved_tools_json = ?, updated_at = ? WHERE id = ? AND owner_user_id = ?")
      .run(JSON.stringify(approvedTools), now, id, ownerUserId);
    if (Number(res.changes) === 0) return null;
    return this.findById(id);
  }

  public revoke(id: string, ownerUserId: string): boolean {
    const now = new Date().toISOString();
    const res = this.db.raw
      .prepare("UPDATE mcp_integrations SET status = 'revoked', updated_at = ? WHERE id = ? AND owner_user_id = ?")
      .run(now, id, ownerUserId);
    return Number(res.changes) > 0;
  }
}
