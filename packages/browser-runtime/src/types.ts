import type { AgentManifest, LinksManifest, ResolvedNetwork } from "@agentmesh/shared";

export interface ExecutionBudget {
  maxSteps: number;
  maxDelegationDepth: number;
  maxTokens: number;
  maxExecutionMs: number;
}

export const DEFAULT_BROWSER_BUDGET: ExecutionBudget = {
  maxSteps: 16,
  maxDelegationDepth: 3,
  maxTokens: 16_000,
  maxExecutionMs: 90_000,
};

export interface OriginConsentDecision {
  origin: string;
  approved: boolean;
  decidedAt: string;
}

/**
 * Caller-supplied inference router config (BYOK).
 * Lives strictly in memory — NEVER forwarded to peer sites, agent prompts, or logs.
 */
export interface CallerRouterConfig {
  baseUrl: string;
  modelId: string;
  apiKey?: string;
  headers?: Record<string, string>;
  /** Prefer SSE streaming when supported by the endpoint. */
  stream?: boolean;
}

export interface RuntimeToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface RuntimeMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
}

export interface LoadedNetworkBundle {
  manifestUrl: string;
  origin: string;
  networkName: string;
  version: string;
  manifest: AgentManifest;
  network: ResolvedNetwork;
  links: LinksManifest | null;
}

export type RuntimeEvent =
  | { type: "status"; message: string; timestamp: string }
  | { type: "consent_required"; origin: string; reason: string; timestamp: string }
  | { type: "consent_granted"; origin: string; timestamp: string }
  | { type: "consent_denied"; origin: string; timestamp: string }
  | { type: "delegation_start"; from: string; to: string; depth: number; input: string; timestamp: string }
  | { type: "delegation_end"; agent: string; depth: number; summary: string; timestamp: string }
  | { type: "llm_request"; agent: string; modelId: string; step: number; timestamp: string }
  | { type: "llm_chunk"; agent: string; delta: string; timestamp: string }
  | {
      type: "llm_complete";
      agent: string;
      modelId: string;
      inputTokens: number;
      outputTokens: number;
      timestamp: string;
    }
  | { type: "tool_call_request"; agent: string; toolName: string; args: Record<string, unknown>; timestamp: string }
  | { type: "tool_result"; agent: string; toolName: string; result: string; timestamp: string }
  | { type: "error"; code: string; message: string; timestamp: string }
  | { type: "done"; finalOutput: string; stepsUsed: number; tokensUsed: number; timestamp: string };

export type ConsentHandler = (request: { origin: string; url: string; reason: string }) => Promise<boolean>;

export type ToolConfirmationHandler = (request: {
  agent: string;
  toolName: string;
  args: Record<string, unknown>;
}) => Promise<boolean>;

export type ExternalToolExecutor = (request: {
  agent: string;
  toolName: string;
  args: Record<string, unknown>;
}) => Promise<string>;

export interface ExecutionOptions {
  userInput: string;
  router: CallerRouterConfig;
  budget?: Partial<ExecutionBudget>;
  privateContext?: Record<string, unknown>;
  /** Initial conversation history (bounded automatically). */
  history?: RuntimeMessage[];
  signal?: AbortSignal;
  onEvent?: (event: RuntimeEvent) => void;
  onOriginConsent?: ConsentHandler;
  onToolConfirm?: ToolConfirmationHandler;
  onExecuteTool?: ExternalToolExecutor;
  sameOrigin?: string;
  fetchImpl?: typeof fetch;
}

export interface ExecutionResult {
  finalOutput: string;
  stepsUsed: number;
  tokensUsed: number;
  maxDepthReached: number;
  modelUsed: string;
  history: RuntimeMessage[];
  events: RuntimeEvent[];
}
