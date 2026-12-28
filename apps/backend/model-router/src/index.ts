import type { ModelPreferenceTier } from "@agentmesh/shared";

export interface ModelProviderDescriptor {
  id: "deepseek-flash" | "oss-120b" | "byok";
  tier: ModelPreferenceTier;
  displayName: string;
  modelIdentifier: string;
  providerLabel: string;
  executionScope: "platform_hosted" | "caller_direct";
  status: "available" | "unavailable" | "caller_supplied";
  reason: string | null;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  name?: string;
  tool_call_id?: string;
}

export interface InferenceRequest {
  tier: ModelPreferenceTier;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  stream?: boolean;
  /** Caller-scoped BYOK overrides; never persisted or logged. */
  byok?: {
    baseUrl: string;
    apiKey: string;
    modelId: string;
  };
}

export interface InferenceResponse {
  modelId: string;
  providerId: string;
  content: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
}

export interface InferenceProvider {
  readonly descriptor: ModelProviderDescriptor;
  complete(request: InferenceRequest): Promise<InferenceResponse>;
}

export class ProviderUnavailableError extends Error {
  public readonly code = "MODEL_PROVIDER_UNAVAILABLE";
  constructor(
    public readonly providerId: string,
    message: string,
  ) {
    super(message);
    this.name = "ProviderUnavailableError";
  }
}

export interface ModelRouterEnv {
  DEEPSEEK_API_KEY?: string;
  DEEPSEEK_BASE_URL?: string;
  DEEPSEEK_MODEL_ID?: string;
  OSS_120B_API_KEY?: string;
  OSS_120B_BASE_URL?: string;
  OSS_120B_MODEL_ID?: string;
  OSS_120B_PROVIDER_LABEL?: string;
}

function isNonEmpty(value: string | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Builds public, secret-free status descriptors for all supported inference tiers.
 * Never returns API keys, auth headers, or unconfigured internal URLs.
 */
export function inspectModelProviders(env: ModelRouterEnv = process.env): ModelProviderDescriptor[] {
  const deepseekModelId = isNonEmpty(env.DEEPSEEK_MODEL_ID) ? env.DEEPSEEK_MODEL_ID.trim() : "deepseek-flash";
  const deepseekBaseUrl = isNonEmpty(env.DEEPSEEK_BASE_URL) ? env.DEEPSEEK_BASE_URL.trim() : "https://api.deepseek.com";
  const deepseekConfigured = isNonEmpty(env.DEEPSEEK_API_KEY) && deepseekBaseUrl.startsWith("https://");

  const ossModelId = isNonEmpty(env.OSS_120B_MODEL_ID) ? env.OSS_120B_MODEL_ID.trim() : "openai/gpt-oss-120b";
  const ossBaseUrl = isNonEmpty(env.OSS_120B_BASE_URL) ? env.OSS_120B_BASE_URL.trim() : "";
  const ossProviderLabel = isNonEmpty(env.OSS_120B_PROVIDER_LABEL)
    ? env.OSS_120B_PROVIDER_LABEL.trim()
    : ossBaseUrl
      ? safeHostname(ossBaseUrl)
      : "Unconfigured OpenAI-compatible endpoint";
  const ossConfigured = isNonEmpty(env.OSS_120B_API_KEY) && isNonEmpty(ossBaseUrl);

  const deepseekReason = !isNonEmpty(env.DEEPSEEK_API_KEY)
    ? "DEEPSEEK_API_KEY is not configured on the server."
    : !deepseekBaseUrl.startsWith("https://")
      ? "DEEPSEEK_BASE_URL must use HTTPS."
      : null;

  const ossReason = !isNonEmpty(env.OSS_120B_API_KEY) && !isNonEmpty(env.OSS_120B_BASE_URL)
    ? "OSS_120B_API_KEY and OSS_120B_BASE_URL are not configured on the server."
    : !isNonEmpty(env.OSS_120B_API_KEY)
      ? "OSS_120B_API_KEY is not configured on the server."
      : "OSS_120B_BASE_URL is not configured on the server.";

  return [
    {
      id: "deepseek-flash",
      tier: "primary",
      displayName: "DeepSeek Flash V4",
      modelIdentifier: deepseekModelId,
      providerLabel: "DeepSeek API (OpenAI-compatible)",
      executionScope: "platform_hosted",
      status: deepseekConfigured ? "available" : "unavailable",
      reason: deepseekConfigured ? null : deepseekReason,
    },
    {
      id: "oss-120b",
      tier: "premium",
      displayName: "OpenAI OSS 120B",
      modelIdentifier: ossModelId,
      providerLabel: ossProviderLabel,
      executionScope: "platform_hosted",
      status: ossConfigured ? "available" : "unavailable",
      reason: ossConfigured ? null : ossReason,
    },
    {
      id: "byok",
      tier: "byok",
      displayName: "Bring Your Own Key (BYOK)",
      modelIdentifier: "caller-defined",
      providerLabel: "Any OpenAI-compatible HTTPS API",
      executionScope: "caller_direct",
      status: "caller_supplied",
      reason: "Caller supplies endpoint, model ID, and API key at runtime. Credentials stay isolated from agent definitions and platform logs.",
    },
  ];
}

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "Custom endpoint";
  }
}

/**
 * Caller-precedence router skeleton. Full streaming + OpenAI-compatible dispatch
 * activates in Phase 4 (browser) and Phase 5 (hosted runtime).
 */
export class ModelRouter {
  constructor(private readonly env: ModelRouterEnv = process.env) {}

  public listStatuses(): ModelProviderDescriptor[] {
    return inspectModelProviders(this.env);
  }

  public resolveActiveTier(requestedTier: ModelPreferenceTier, callerOverride?: ModelPreferenceTier): ModelProviderDescriptor {
    // Active caller router always overrides peer network preferences.
    const effectiveTier = callerOverride ?? (requestedTier === "caller_default" ? "primary" : requestedTier);
    const statuses = this.listStatuses();
    const match = statuses.find((s) => s.tier === effectiveTier) ?? statuses[0]!;
    return match;
  }

  public async complete(request: InferenceRequest): Promise<InferenceResponse> {
    const descriptor = this.resolveActiveTier(request.tier);
    if (descriptor.status === "unavailable") {
      throw new ProviderUnavailableError(
        descriptor.id,
        descriptor.reason ?? `Provider "${descriptor.id}" is unavailable.`,
      );
    }
    throw new ProviderUnavailableError(
      descriptor.id,
      "Live inference execution activates in Phase 4 (browser runtime) and Phase 5 (hosted execution service).",
    );
  }
}
