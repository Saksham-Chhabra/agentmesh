export type UserRole = "consumer" | "developer" | "admin";
export type Visibility = "public" | "discoverable" | "private";
export type PricingMode = "free_local" | "per_execution" | "subscription";
export type ModelTier = "primary" | "premium" | "byok" | "caller_default";
export type PrivateContextPolicy = "deny_by_default" | "allowlist";

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WalletSummary {
  balanceMicrocredits: number;
  reservedMicrocredits: number;
  availableMicrocredits: number;
  currency: string;
  updatedAt: string;
}

export interface SessionInfo {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface ModelProviderDescriptor {
  id: "deepseek-flash" | "oss-120b" | "byok";
  tier: ModelTier;
  displayName: string;
  modelIdentifier: string;
  providerLabel: string;
  executionScope: "platform_hosted" | "caller_direct";
  status: "available" | "unavailable" | "caller_supplied";
  reason: string | null;
}

export interface AuditLogEntry {
  id: string;
  actorUserId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  status: "success" | "failure" | "denied";
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface HealthPayload {
  service: string;
  status: string;
  phase: number;
  database: string;
  timestamp: string;
}

export interface NetworkPeerLink {
  alias: string;
  manifestUrl: string;
  networkName: string;
  description: string;
  requiresConsent: boolean;
}

export interface NetworkAgentNode {
  name: string;
  description: string;
  instructions: string;
  command: string;
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown> | null;
  modelTier: ModelTier;
  timeoutSeconds: number;
  maxInvocations: number;
  privateContextPolicy: PrivateContextPolicy;
  privateContextKeys: string[];
  mcpToolRefs: string[];
  delegatesTo: string[];
  peerRefs: string[];
}

export interface NetworkDraftDefinition {
  frontAgent: string;
  tags: string[];
  license: string;
  modelTier: ModelTier;
  temperature: number;
  maxTokens: number;
  maxSteps: number;
  maxIterations: number;
  maxDelegationDepth: number;
  maxExecutionSeconds: number;
  maxAttempts: number;
  maxBudgetMicrocredits: number;
  commonReplacements: Record<string, string>;
  privateContextPolicy: PrivateContextPolicy;
  slyDataSchema?: Record<string, unknown> | null;
  peers: NetworkPeerLink[];
  agents: NetworkAgentNode[];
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
  visibility: Visibility;
  frontAgent: string | null;
  pricingMode: PricingMode;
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

export interface StoredMcpIntegration {
  id: string;
  name: string;
  endpointUrl: string;
  description: string;
  authMode: "none" | "bearer_env" | "oauth" | "custom_header";
  authEnvRef: string | null;
  approvedTools: string[];
  requiresWriteConfirmation: boolean;
  userConsented: boolean;
  status: "pending_approval" | "active" | "revoked";
}

export interface MarketplaceListingItem {
  networkId: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  visibility: "public" | "discoverable";
  frontAgent: string | null;
  pricingMode: PricingMode;
  priceMicrocredits: number;
  latestPublishedVersion: string;
  executionBadge: "browser_public" | "hosted_paid" | "private_auth" | "hybrid";
  hasExternalTools: boolean;
  capabilities: string[];
  modelRequirements: string[];
  creatorName: string;
  creatorHandle: string | null;
  creatorVerified: boolean;
  avgRating: number | null;
  reviewCount: number;
  executionCount: number;
  updatedAt: string;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(
      res.status,
      typeof data.error === "string" ? data.error : "REQUEST_FAILED",
      typeof data.message === "string" ? data.message : `Request failed with status ${res.status}`,
    );
  }
  return data as T;
}

export const api = {
  health: () => request<HealthPayload>("/health"),
  manifest: () => request<Record<string, unknown>>("/.well-known/agent-manifest.json"),
  models: () => request<{ providers: ModelProviderDescriptor[] }>("/api/v1/system/models"),
  session: () =>
    request<{
      authenticated: boolean;
      user: PublicUser | null;
      wallet: WalletSummary | null;
      currentSessionId: string | null;
    }>("/api/v1/auth/session"),
  me: () =>
    request<{ user: PublicUser; wallet: WalletSummary | null; currentSessionId: string }>("/api/v1/auth/me"),
  register: (payload: {
    email: string;
    password: string;
    displayName: string;
    role: "consumer" | "developer";
  }) =>
    request<{ user: PublicUser; wallet: WalletSummary | null }>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    request<{ user: PublicUser; wallet: WalletSummary | null }>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ ok: boolean }>("/api/v1/auth/logout", { method: "POST" }),
  logoutAll: () =>
    request<{ ok: boolean; revokedCount: number }>("/api/v1/auth/logout-all", { method: "POST" }),
  sessions: () => request<{ sessions: SessionInfo[] }>("/api/v1/auth/sessions"),
  revokeSession: (sessionId: string) =>
    request<{ ok: boolean }>(`/api/v1/auth/sessions/${encodeURIComponent(sessionId)}`, {
      method: "DELETE",
    }),

  // Phase 2 Studio
  listNetworks: () => request<{ networks: StoredNetwork[] }>("/api/v1/networks"),
  createNetwork: (payload: {
    slug: string;
    title: string;
    description: string;
    category: string;
    visibility: Visibility;
    pricingMode: PricingMode;
    priceMicrocredits: number;
    draftDefinition: NetworkDraftDefinition;
  }) =>
    request<{
      network: StoredNetwork;
      resolvedJson: Record<string, unknown> | null;
      validation: NetworkValidationResult;
    }>("/api/v1/networks", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateNetwork: (
    id: string,
    payload: {
      title?: string;
      description?: string;
      category?: string;
      visibility?: Visibility;
      pricingMode?: PricingMode;
      priceMicrocredits?: number;
      status?: "draft" | "archived";
      draftDefinition?: NetworkDraftDefinition;
    },
  ) =>
    request<{
      network: StoredNetwork;
      resolvedJson: Record<string, unknown> | null;
      validation: NetworkValidationResult | null;
    }>(`/api/v1/networks/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteNetwork: (id: string) =>
    request<{ ok: boolean }>(`/api/v1/networks/${encodeURIComponent(id)}`, { method: "DELETE" }),
  exportNetwork: (id: string) =>
    request<{
      slug: string;
      hocon: string;
      resolvedJson: Record<string, unknown> | null;
      linksJson: Record<string, unknown> | null;
      validation: NetworkValidationResult;
    }>(`/api/v1/networks/${encodeURIComponent(id)}/export`),
  compileHocon: (hocon: string, maxDelegationDepth: number) =>
    request<{
      resolvedJson: Record<string, unknown> | null;
      validation: NetworkValidationResult;
    }>("/api/v1/studio/compile-hocon", {
      method: "POST",
      body: JSON.stringify({ hocon, maxDelegationDepth }),
    }),
  listMcpIntegrations: () =>
    request<{ integrations: StoredMcpIntegration[] }>("/api/v1/mcp-integrations"),

  // Phase 3 Publishing
  publishNetwork: (id: string, payload: { version: string; documentationMd?: string }) =>
    request<{
      version: {
        id: string;
        version: string;
        checksumSha256: string;
        publishedAt: string | null;
      };
      publicUrls: {
        manifest: string;
        networkJson: string;
        linksJson: string | null;
        bundle: string;
      } | null;
    }>(`/api/v1/networks/${encodeURIComponent(id)}/publish`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listVersions: (id: string) =>
    request<{
      versions: Array<{
        id: string;
        version: string;
        checksumSha256: string;
        publishedAt: string | null;
        artifacts: Array<{
          artifactType: string;
          publicUrl: string | null;
          visibility: string;
          sizeBytes: number;
        }>;
      }>;
    }>(`/api/v1/networks/${encodeURIComponent(id)}/versions`),
  unpublishNetwork: (id: string) =>
    request<{ ok: boolean }>(`/api/v1/networks/${encodeURIComponent(id)}/unpublish`, {
      method: "POST",
    }),

  // Phase 6 Marketplace
  marketplace: (params?: { q?: string; category?: string; executionBadge?: string }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set("q", params.q);
    if (params?.category && params.category !== "all") sp.set("category", params.category);
    if (params?.executionBadge && params.executionBadge !== "all") {
      sp.set("executionBadge", params.executionBadge);
    }
    const qs = sp.toString();
    return request<{
      items: MarketplaceListingItem[];
      total: number;
      categories: Array<{ category: string; count: number }>;
    }>(`/api/v1/marketplace${qs ? `?${qs}` : ""}`);
  },
  marketplaceDetail: (slug: string) =>
    request<{
      listing: MarketplaceListingItem & { documentationMd: string };
      pricingPlans: Array<{
        id: string;
        name: string;
        billingMode: string;
        basePriceMicrocredits: number;
      }>;
      reviews: Array<{
        id: string;
        authorName: string;
        rating: number;
        comment: string;
        updatedAt: string;
      }>;
      urls: { manifest: string; networkJson: string | null; bundle: string };
    }>(`/api/v1/marketplace/${encodeURIComponent(slug)}`),
  postReview: (slug: string, payload: { rating: number; comment: string }) =>
    request<{ review: { id: string } }>(`/api/v1/marketplace/${encodeURIComponent(slug)}/reviews`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Phase 7 Billing & Earnings
  billingWallet: () =>
    request<{
      wallet: WalletSummary | null;
      paymentProvider: { status: "available" | "unavailable"; provider: string | null; reason: string | null };
    }>("/api/v1/billing/wallet"),
  billingTransactions: () =>
    request<{
      items: Array<{
        id: string;
        txType: string;
        amountMicrocredits: number;
        balanceAfterMicrocredits: number;
        referenceType: string | null;
        createdAt: string;
      }>;
      total: number;
    }>("/api/v1/billing/transactions?limit=50&offset=0"),
  billingEarnings: () =>
    request<{
      items: Array<{
        id: string;
        executionId: string;
        grossMicrocredits: number;
        platformFeeMicrocredits: number;
        netMicrocredits: number;
        status: string;
        createdAt: string;
      }>;
      totals: { grossMicrocredits: number; platformFeeMicrocredits: number; netMicrocredits: number };
    }>("/api/v1/billing/earnings"),
  billingCheckout: (amountCredits: number) =>
    request<{ url?: string }>("/api/v1/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ amountCredits }),
    }),

  // Phase 9 Analytics
  developerAnalytics: () =>
    request<{
      networks: { total: number; published: number; draft: number; archived: number; suspended: number };
      executions: {
        total: number;
        succeeded: number;
        failed: number;
        errorRate: number;
        avgLatencyMs: number;
        activeCallers: number;
      };
      tokens: { inputTokens: number; outputTokens: number };
      modelBreakdown: Array<{
        modelId: string;
        executions: number;
        inputTokens: number;
        outputTokens: number;
        revenueMicrocredits: number;
      }>;
      earnings: { grossMicrocredits: number; platformFeeMicrocredits: number; netMicrocredits: number };
      recentExecutions: Array<{
        id: string;
        networkSlug: string | null;
        networkVersion: string | null;
        runtimeMode: string;
        modelId: string | null;
        inputTokens: number;
        outputTokens: number;
        latencyMs: number;
        status: string;
        errorCode: string | null;
        costMicrocredits: number;
        createdAt: string;
      }>;
    }>("/api/v1/developer/analytics"),
  adminOverview: () =>
    request<{
      totalUsers: number;
      totalNetworks: number;
      suspendedNetworks: number;
      totalExecutions: number;
      providerCostMicrousd: number;
      chargedMicrocredits: number;
    }>("/api/v1/admin/overview"),

  // Admin
  adminUsers: () => request<{ items: PublicUser[]; total: number }>("/api/v1/admin/users?limit=50&offset=0"),
  adminUpdateRole: (userId: string, role: UserRole) =>
    request<{ user: PublicUser }>(`/api/v1/admin/users/${encodeURIComponent(userId)}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }),
  adminAuditLogs: () =>
    request<{ items: AuditLogEntry[]; total: number }>("/api/v1/admin/audit-logs?limit=50&offset=0"),
  adminNetworks: () => request<{ items: StoredNetwork[]; total: number }>("/api/v1/admin/networks?limit=50&offset=0"),
  adminUpdateNetworkStatus: (networkId: string, status: StoredNetwork["status"]) =>
    request<{ network: StoredNetwork }>(`/api/v1/admin/networks/${encodeURIComponent(networkId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  adminSettings: () => request<{ settings: Record<string, unknown> }>("/api/v1/admin/settings"),
  adminUpdateSettings: (payload: { platformCommissionBps?: number; microcreditsPerUsd?: number }) =>
    request<{ settings: Record<string, unknown> }>("/api/v1/admin/settings", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};

export function formatCredits(microcredits: number): string {
  return (microcredits / 1_000_000).toFixed(4);
}
