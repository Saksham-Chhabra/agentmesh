import { z } from "zod";
import { PricingModeSchema, VisibilitySchema } from "./auth.js";
import {
  HttpUrlSchema,
  JsonSchemaObjectSchema,
  ModelPreferenceTierSchema,
} from "./wwaw.js";

export const SlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Slug must be at least 2 characters.")
  .max(80, "Slug must be at most 80 characters.")
  .regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/, "Slug must contain lowercase letters, numbers, and hyphens only.");

export const AgentHandleSchema = z
  .string()
  .trim()
  .min(2, "Agent name must be at least 2 characters.")
  .max(80, "Agent name must be at most 80 characters.")
  .regex(/^[a-zA-Z][a-zA-Z0-9_-]*$/, "Agent name must start with a letter and use letters, numbers, _ or -.");

export const PrivateContextPolicySchema = z.enum(["deny_by_default", "allowlist"]);
export type PrivateContextPolicy = z.infer<typeof PrivateContextPolicySchema>;

export const CreatorProfileInputSchema = z
  .object({
    handle: SlugSchema,
    bio: z.string().trim().max(1000).default(""),
    websiteUrl: HttpUrlSchema.nullable().optional(),
    avatarUrl: HttpUrlSchema.nullable().optional(),
  })
  .strict();
export type CreatorProfileInput = z.infer<typeof CreatorProfileInputSchema>;

export interface CreatorProfile {
  userId: string;
  handle: string;
  bio: string;
  websiteUrl: string | null;
  avatarUrl: string | null;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

export const AgentDefinitionInputSchema = z
  .object({
    name: AgentHandleSchema,
    displayName: z.string().trim().min(2).max(120),
    description: z.string().trim().max(2000).default(""),
    instructions: z.string().max(32000).default(""),
    command: z.string().max(4000).default(""),
    inputSchema: JsonSchemaObjectSchema.default({ type: "object", properties: {} }),
    outputSchema: JsonSchemaObjectSchema.nullable().optional(),
    modelTier: ModelPreferenceTierSchema.default("caller_default"),
    temperature: z.number().min(0).max(2).nullable().optional(),
    maxTokens: z.number().int().positive().max(128000).nullable().optional(),
    timeoutSeconds: z.number().int().min(5).max(600).default(60),
    maxInvocations: z.number().int().min(1).max(100).default(10),
    privateContextPolicy: PrivateContextPolicySchema.default("deny_by_default"),
    privateContextKeys: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
    mcpToolRefs: z.array(z.string().trim().min(1).max(200)).max(50).default([]),
    subAgentRefs: z.array(AgentHandleSchema).max(50).default([]),
  })
  .strict();
export type AgentDefinitionInput = z.infer<typeof AgentDefinitionInputSchema>;

export interface StoredAgent extends AgentDefinitionInput {
  id: string;
  ownerUserId: string;
  createdAt: string;
  updatedAt: string;
}

export const NetworkPeerLinkSchema = z
  .object({
    alias: AgentHandleSchema,
    manifestUrl: HttpUrlSchema,
    networkName: z.string().trim().min(1).max(120),
    description: z.string().trim().max(500).default(""),
    requiresConsent: z.boolean().default(true),
  })
  .strict();
export type NetworkPeerLink = z.infer<typeof NetworkPeerLinkSchema>;

export const NetworkMcpServerLinkSchema = z
  .object({
    alias: AgentHandleSchema,
    url: HttpUrlSchema,
    description: z.string().trim().max(500).default(""),
    allowedTools: z.array(z.string().trim().min(1).max(120)).max(64).default([]),
    allowWrites: z.boolean().default(false),
  })
  .strict();
export type NetworkMcpServerLink = z.infer<typeof NetworkMcpServerLinkSchema>;

export const NetworkAgentNodeSchema = z
  .object({
    name: AgentHandleSchema,
    description: z.string().trim().min(1, "Each agent needs a description.").max(2000),
    instructions: z.string().max(32000).default(""),
    command: z.string().max(4000).default(""),
    inputSchema: JsonSchemaObjectSchema.default({ type: "object", properties: {} }),
    outputSchema: JsonSchemaObjectSchema.nullable().optional(),
    modelTier: ModelPreferenceTierSchema.default("caller_default"),
    timeoutSeconds: z.number().int().min(5).max(600).default(60),
    maxInvocations: z.number().int().min(1).max(100).default(10),
    privateContextPolicy: PrivateContextPolicySchema.default("deny_by_default"),
    privateContextKeys: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
    mcpToolRefs: z.array(z.string().trim().min(1).max(200)).max(50).default([]),
    delegatesTo: z.array(AgentHandleSchema).max(50).default([]),
    peerRefs: z.array(AgentHandleSchema).max(20).default([]),
    position: z
      .object({
        x: z.number().finite(),
        y: z.number().finite(),
      })
      .optional(),
  })
  .strict();
export type NetworkAgentNode = z.infer<typeof NetworkAgentNodeSchema>;

export const NetworkDraftDefinitionSchema = z
  .object({
    frontAgent: AgentHandleSchema,
    tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    license: z.string().trim().max(64).default("Apache-2.0"),
    modelTier: ModelPreferenceTierSchema.default("caller_default"),
    temperature: z.number().min(0).max(2).default(0.2),
    maxTokens: z.number().int().positive().max(128000).default(4096),
    maxSteps: z.number().int().min(1).max(200).default(25),
    maxIterations: z.number().int().min(1).max(100).default(20),
    maxDelegationDepth: z.number().int().min(1).max(10).default(3),
    maxExecutionSeconds: z.number().int().min(5).max(600).default(120),
    maxAttempts: z.number().int().min(1).max(5).default(2),
    maxBudgetMicrocredits: z.number().int().min(0).default(0),
    commonReplacements: z.record(z.string().max(1000)).default({}),
    privateContextPolicy: PrivateContextPolicySchema.default("deny_by_default"),
    slyDataSchema: JsonSchemaObjectSchema.nullable().optional(),
    peers: z.array(NetworkPeerLinkSchema).max(25).default([]),
    mcpServers: z.array(NetworkMcpServerLinkSchema).max(25).optional(),
    agents: z.array(NetworkAgentNodeSchema).min(1, "A network must contain at least one agent.").max(50),
  })
  .strict();
export type NetworkDraftDefinition = z.infer<typeof NetworkDraftDefinitionSchema>;

export const CreateNetworkRequestSchema = z
  .object({
    slug: SlugSchema,
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().max(2000).default(""),
    category: z.string().trim().min(2).max(64).default("general"),
    visibility: VisibilitySchema.default("private"),
    pricingMode: PricingModeSchema.default("free_local"),
    priceMicrocredits: z.number().int().min(0).default(0),
    draftDefinition: NetworkDraftDefinitionSchema,
  })
  .strict();
export type CreateNetworkRequest = z.infer<typeof CreateNetworkRequestSchema>;

export const UpdateNetworkRequestSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(2000).optional(),
    category: z.string().trim().min(2).max(64).optional(),
    visibility: VisibilitySchema.optional(),
    pricingMode: PricingModeSchema.optional(),
    priceMicrocredits: z.number().int().min(0).optional(),
    status: z.enum(["draft", "archived"]).optional(),
    draftDefinition: NetworkDraftDefinitionSchema.optional(),
  })
  .strict();
export type UpdateNetworkRequest = z.infer<typeof UpdateNetworkRequestSchema>;

export const CompileHoconRequestSchema = z
  .object({
    hocon: z.string().min(1).max(250_000),
    maxDelegationDepth: z.number().int().min(1).max(10).default(3),
  })
  .strict();

export const McpIntegrationInputSchema = z
  .object({
    name: SlugSchema,
    endpointUrl: HttpUrlSchema,
    description: z.string().trim().max(1000).default(""),
    authMode: z.enum(["none", "bearer_env", "oauth", "custom_header"]).default("none"),
    authEnvRef: z
      .string()
      .trim()
      .regex(/^[A-Z][A-Z0-9_]*$/, "Auth env ref must be an uppercase env var name (never a raw key!).")
      .nullable()
      .optional(),
    approvedTools: z.array(z.string().trim().min(1).max(120)).max(100).default([]),
    requiresWriteConfirmation: z.boolean().default(true),
    userConsented: z.boolean().default(false),
  })
  .strict();
export type McpIntegrationInput = z.infer<typeof McpIntegrationInputSchema>;

export interface StoredMcpIntegration extends McpIntegrationInput {
  id: string;
  ownerUserId: string;
  status: "pending_approval" | "active" | "revoked";
  createdAt: string;
  updatedAt: string;
}

export interface NetworkValidationIssue {
  severity: "error" | "warning";
  code: string;
  message: string;
  agent?: string;
}

export interface NetworkValidationResult {
  valid: boolean;
  frontAgent: string | null;
  agentCount: number;
  edgeCount: number;
  maxDetectedDepth: number;
  issues: NetworkValidationIssue[];
  checksumSha256: string | null;
}

export interface StoredNetwork {
  id: string;
  ownerUserId: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  visibility: "public" | "discoverable" | "private";
  frontAgent: string | null;
  pricingMode: "free_local" | "per_execution" | "subscription";
  priceMicrocredits: number;
  latestPublishedVersion: string | null;
  status: "draft" | "published" | "archived" | "suspended";
  maxDelegationDepth: number;
  maxExecutionSeconds: number;
  maxSteps: number;
  maxBudgetMicrocredits: number;
  draftDefinition: NetworkDraftDefinition | null;
  draftHocon: string | null;
  draftLinks: Record<string, unknown> | null;
  lastValidation: NetworkValidationResult | null;
  createdAt: string;
  updatedAt: string;
}

export const AdminNetworkStatusSchema = z
  .object({
    status: z.enum(["draft", "published", "archived", "suspended"]),
  })
  .strict();

export const AdminPlatformSettingsSchema = z
  .object({
    platformCommissionBps: z.number().int().min(0).max(5000).optional(),
    microcreditsPerUsd: z.number().int().positive().max(1_000_000_000).optional(),
  })
  .strict();
