import crypto from "node:crypto";
import type { AgentDefinitionInput, StoredAgent } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

interface AgentRow {
  id: string;
  owner_user_id: string;
  name: string;
  display_name: string;
  description: string;
  instructions: string;
  command: string;
  input_schema_json: string;
  output_schema_json: string | null;
  model_tier: StoredAgent["modelTier"];
  temperature: number | null;
  max_tokens: number | null;
  timeout_seconds: number;
  max_invocations: number;
  private_context_policy: StoredAgent["privateContextPolicy"];
  private_context_keys_json: string;
  mcp_tool_refs_json: string;
  sub_agent_refs_json: string;
  created_at: string;
  updated_at: string;
}

function mapAgent(row: AgentRow): StoredAgent {
  return {
    id: row.id,
    ownerUserId: row.owner_user_id,
    name: row.name,
    displayName: row.display_name,
    description: row.description,
    instructions: row.instructions,
    command: row.command,
    inputSchema: JSON.parse(row.input_schema_json) as StoredAgent["inputSchema"],
    outputSchema: row.output_schema_json ? (JSON.parse(row.output_schema_json) as StoredAgent["outputSchema"]) : null,
    modelTier: row.model_tier,
    temperature: row.temperature,
    maxTokens: row.max_tokens,
    timeoutSeconds: Number(row.timeout_seconds),
    maxInvocations: Number(row.max_invocations),
    privateContextPolicy: row.private_context_policy,
    privateContextKeys: JSON.parse(row.private_context_keys_json) as string[],
    mcpToolRefs: JSON.parse(row.mcp_tool_refs_json) as string[],
    subAgentRefs: JSON.parse(row.sub_agent_refs_json) as string[],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class AgentRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public create(ownerUserId: string, input: AgentDefinitionInput): StoredAgent {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db.raw
      .prepare(
        `INSERT INTO agents (
          id, owner_user_id, name, display_name, description, instructions, command,
          input_schema_json, output_schema_json, model_tier, temperature, max_tokens,
          timeout_seconds, max_invocations, private_context_policy, private_context_keys_json,
          mcp_tool_refs_json, sub_agent_refs_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        ownerUserId,
        input.name,
        input.displayName,
        input.description,
        input.instructions,
        input.command,
        JSON.stringify(input.inputSchema),
        input.outputSchema ? JSON.stringify(input.outputSchema) : null,
        input.modelTier,
        input.temperature ?? null,
        input.maxTokens ?? null,
        input.timeoutSeconds,
        input.maxInvocations,
        input.privateContextPolicy,
        JSON.stringify(input.privateContextKeys),
        JSON.stringify(input.mcpToolRefs),
        JSON.stringify(input.subAgentRefs),
        now,
        now,
      );
    return this.findById(id)!;
  }

  public findById(id: string): StoredAgent | null {
    const row = this.db.raw.prepare("SELECT * FROM agents WHERE id = ?").get<AgentRow>(id);
    return row ? mapAgent(row) : null;
  }

  public listByOwner(ownerUserId: string): StoredAgent[] {
    const rows = this.db.raw
      .prepare("SELECT * FROM agents WHERE owner_user_id = ? ORDER BY updated_at DESC")
      .all<AgentRow>(ownerUserId);
    return rows.map(mapAgent);
  }

  public update(id: string, ownerUserId: string, input: AgentDefinitionInput): StoredAgent | null {
    const now = new Date().toISOString();
    const res = this.db.raw
      .prepare(
        `UPDATE agents SET
          name = ?, display_name = ?, description = ?, instructions = ?, command = ?,
          input_schema_json = ?, output_schema_json = ?, model_tier = ?, temperature = ?, max_tokens = ?,
          timeout_seconds = ?, max_invocations = ?, private_context_policy = ?, private_context_keys_json = ?,
          mcp_tool_refs_json = ?, sub_agent_refs_json = ?, updated_at = ?
         WHERE id = ? AND owner_user_id = ?`,
      )
      .run(
        input.name,
        input.displayName,
        input.description,
        input.instructions,
        input.command,
        JSON.stringify(input.inputSchema),
        input.outputSchema ? JSON.stringify(input.outputSchema) : null,
        input.modelTier,
        input.temperature ?? null,
        input.maxTokens ?? null,
        input.timeoutSeconds,
        input.maxInvocations,
        input.privateContextPolicy,
        JSON.stringify(input.privateContextKeys),
        JSON.stringify(input.mcpToolRefs),
        JSON.stringify(input.subAgentRefs),
        now,
        id,
        ownerUserId,
      );
    if (Number(res.changes) === 0) return null;
    return this.findById(id);
  }

  public delete(id: string, ownerUserId: string): boolean {
    const res = this.db.raw
      .prepare("DELETE FROM agents WHERE id = ? AND owner_user_id = ?")
      .run(id, ownerUserId);
    return Number(res.changes) > 0;
  }
}
