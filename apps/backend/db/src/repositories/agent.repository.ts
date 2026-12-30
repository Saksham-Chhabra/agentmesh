import crypto from "node:crypto";
import type { AgentDefinitionInput, StoredAgent } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

interface AgentDoc {
  _id: string;
  owner_user_id: string;
  name: string;
  display_name: string;
  description: string;
  instructions: string;
  command: string;
  input_schema: StoredAgent["inputSchema"];
  output_schema: StoredAgent["outputSchema"];
  model_tier: StoredAgent["modelTier"];
  temperature: number | null;
  max_tokens: number | null;
  timeout_seconds: number;
  max_invocations: number;
  private_context_policy: StoredAgent["privateContextPolicy"];
  private_context_keys: string[];
  mcp_tool_refs: string[];
  sub_agent_refs: string[];
  created_at: string;
  updated_at: string;
}

function mapAgent(doc: AgentDoc): StoredAgent {
  return {
    id: doc._id,
    ownerUserId: doc.owner_user_id,
    name: doc.name,
    displayName: doc.display_name,
    description: doc.description,
    instructions: doc.instructions,
    command: doc.command,
    inputSchema: doc.input_schema ?? { type: "object", properties: {} },
    outputSchema: doc.output_schema ?? null,
    modelTier: doc.model_tier,
    temperature: doc.temperature ?? null,
    maxTokens: doc.max_tokens ?? null,
    timeoutSeconds: Number(doc.timeout_seconds),
    maxInvocations: Number(doc.max_invocations),
    privateContextPolicy: doc.private_context_policy,
    privateContextKeys: doc.private_context_keys ?? [],
    mcpToolRefs: doc.mcp_tool_refs ?? [],
    subAgentRefs: doc.sub_agent_refs ?? [],
    createdAt: doc.created_at,
    updatedAt: doc.updated_at,
  };
}

export class AgentRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public async create(ownerUserId: string, input: AgentDefinitionInput): Promise<StoredAgent> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const doc: AgentDoc = {
      _id: id,
      owner_user_id: ownerUserId,
      name: input.name,
      display_name: input.displayName,
      description: input.description,
      instructions: input.instructions,
      command: input.command,
      input_schema: input.inputSchema,
      output_schema: input.outputSchema ?? null,
      model_tier: input.modelTier,
      temperature: input.temperature ?? null,
      max_tokens: input.maxTokens ?? null,
      timeout_seconds: input.timeoutSeconds,
      max_invocations: input.maxInvocations,
      private_context_policy: input.privateContextPolicy,
      private_context_keys: [...input.privateContextKeys],
      mcp_tool_refs: [...input.mcpToolRefs],
      sub_agent_refs: [...input.subAgentRefs],
      created_at: now,
      updated_at: now,
    };
    const col = await this.db.col<AgentDoc>("agents");
    await col.insertOne(doc, { session: this.db.session() });
    return mapAgent(doc);
  }

  public async findById(id: string): Promise<StoredAgent | null> {
    const col = await this.db.col<AgentDoc>("agents");
    const doc = await col.findOne({ _id: id }, { session: this.db.session() });
    return doc ? mapAgent(doc) : null;
  }

  public async listByOwner(ownerUserId: string): Promise<StoredAgent[]> {
    const col = await this.db.col<AgentDoc>("agents");
    const docs = await col
      .find({ owner_user_id: ownerUserId }, { session: this.db.session() })
      .sort({ updated_at: -1 })
      .toArray();
    return docs.map(mapAgent);
  }

  public async update(id: string, ownerUserId: string, input: AgentDefinitionInput): Promise<StoredAgent | null> {
    const col = await this.db.col<AgentDoc>("agents");
    const doc = await col.findOneAndUpdate(
      { _id: id, owner_user_id: ownerUserId },
      {
        $set: {
          name: input.name,
          display_name: input.displayName,
          description: input.description,
          instructions: input.instructions,
          command: input.command,
          input_schema: input.inputSchema,
          output_schema: input.outputSchema ?? null,
          model_tier: input.modelTier,
          temperature: input.temperature ?? null,
          max_tokens: input.maxTokens ?? null,
          timeout_seconds: input.timeoutSeconds,
          max_invocations: input.maxInvocations,
          private_context_policy: input.privateContextPolicy,
          private_context_keys: [...input.privateContextKeys],
          mcp_tool_refs: [...input.mcpToolRefs],
          sub_agent_refs: [...input.subAgentRefs],
          updated_at: new Date().toISOString(),
        },
      },
      { returnDocument: "after", session: this.db.session() },
    );
    return doc ? mapAgent(doc) : null;
  }

  public async delete(id: string, ownerUserId: string): Promise<boolean> {
    const col = await this.db.col<AgentDoc>("agents");
    const res = await col.deleteOne({ _id: id, owner_user_id: ownerUserId }, { session: this.db.session() });
    return res.deletedCount > 0;
  }
}
