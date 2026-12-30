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
  emailVerifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SystemConfigPayload {
  appMode: "development" | "production";
  auth: {
    mailMode: "dev_outbox" | "resend" | "smtp" | "disabled";
    devOutboxAvailable: boolean;
    devSeedEnabled: boolean;
    devSeedEmails: string[];
  };
  payments: {
    provider: "stripe" | null;
    mode: "stripe" | "unavailable";
    webhookConfigured: boolean;
    devBypassEnabled: boolean;
    creditPriceUsdCents: number;
    microcreditsPerCredit: number;
  };
}

export interface DevOutboxMessage {
  id: string;
  to: string;
  from: string;
  subject: string;
  text: string;
  actionUrl: string | null;
  kind: string;
  sentAt: string;
}

export interface PaymentOrderRecord {
  id: string;
  provider: string;
  providerSessionId: string | null;
  amountCredits: number;
  amountMicrocredits: number;
  amountCents: number;
  currency: string;
  status: "pending" | "completed" | "expired" | "canceled";
  createdAt: string;
  settledAt: string | null;
}

export interface SubscriptionRecord {
  id: string;
  userId: string;
  pricingPlanId: string;
  networkId: string;
  networkSlug: string;
  planName: string;
  status: "active" | "canceled" | "past_due" | "expired";
  allowanceRemaining: number | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
}

export interface CreatorPayoutRecord {
  id: string;
  creatorUserId: string;
  creatorEmail?: string;
  creatorName?: string;
  amountMicrocredits: number;
  amountCents: number;
  currency: string;
  payoutMethod: "stripe_connect" | "bank_wire" | "manual";
  destinationLabel: string;
  stripeTransferId: string | null;
  status: "requested" | "approved" | "paid" | "rejected";
  notes: string;
  requestedAt: string;
  processedAt: string | null;
}

export interface DiscoveredMcpTool {
  name: string;
  description: string;
  isWriteOperation?: boolean;
  inputSchema: Record<string, unknown>;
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

export interface NetworkMcpServerLink {
  alias: string;
  url: string;
  description: string;
  allowedTools: string[];
  allowWrites: boolean;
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
  position?: { x: number; y: number };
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
  mcpServers?: NetworkMcpServerLink[];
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

export interface AgentInput {
  name: string;
  displayName: string;
  description: string;
  instructions: string;
  command: string;
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown> | null;
  modelTier: ModelTier;
  temperature?: number | null;
  maxTokens?: number | null;
  timeoutSeconds: number;
  maxInvocations: number;
  privateContextPolicy: PrivateContextPolicy;
  privateContextKeys: string[];
  mcpToolRefs: string[];
  subAgentRefs: string[];
}

export interface StoredAgent extends AgentInput {
  id: string;
  ownerUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApiKeyMetadata {
  id: string;
  label: string;
  keyPrefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface VersionMetadataSnapshot {
  pricingMode: PricingMode;
  priceMicrocredits: number;
  visibility: Visibility;
  frontAgent: string;
  agentCount: number;
  modelTier: string;
  maxSteps: number;
  maxDelegationDepth: number;
  maxExecutionSeconds: number;
  maxTokens: number;
  activePlans: Array<{
    name: string;
    billingMode: string;
    basePriceMicrocredits: number;
    per1kInputMicrocredits: number;
    per1kOutputMicrocredits: number;
    toolCallMicrocredits: number;
    monthlyAllowanceInvocations: number | null;
  }>;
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

export interface PlaygroundMessageRecord {
  id: string;
  role: "user" | "assistant";
  content: string;
  modelId: string | null;
  chargedMicrocredits: number | null;
  coveredBySubscription: boolean;
  createdAt: string;
}

export interface PlaygroundThreadSummary {
  id: string;
  title: string;
  mode: "browser" | "hosted";
  networkSlug: string;
  manifestUrl: string;
  modelId: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PlaygroundThreadDetail extends PlaygroundThreadSummary {
  messages: PlaygroundMessageRecord[];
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
  health: () => request<HealthPayload>("/health", { credentials: "omit" }),
  manifest: () => request<Record<string, unknown>>("/.well-known/agent-manifest.json", { credentials: "omit" }),
  models: () => request<{ providers: ModelProviderDescriptor[] }>("/api/v1/system/models"),
  systemConfig: () => request<SystemConfigPayload>("/api/v1/system/config"),
  verifyEmail: (token: string) =>
    request<{ ok: boolean; user: PublicUser }>("/api/v1/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token }),
    }),
  resendVerification: () =>
    request<{ ok: boolean; alreadyVerified: boolean; sent: boolean; mode?: string }>(
      "/api/v1/auth/resend-verification",
      { method: "POST" },
    ),
  forgotPassword: (email: string) =>
    request<{ ok: boolean; message: string }>("/api/v1/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  resetPassword: (payload: { token: string; newPassword: string }) =>
    request<{ ok: boolean; revokedSessions: number }>("/api/v1/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  devOutbox: () => request<{ messages: DevOutboxMessage[] }>("/api/v1/dev/outbox"),
  devTestTopup: (amountCredits: number) =>
    request<{ ok: boolean; devOnly: boolean; wallet: WalletSummary }>("/api/v1/dev/billing/test-topup", {
      method: "POST",
      body: JSON.stringify({ amountCredits }),
    }),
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
  publishNetwork: (
    id: string,
    payload: {
      version: string;
      documentationMd?: string;
      pricingMode?: PricingMode;
      priceMicrocredits?: number;
    },
  ) =>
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
        snapshot: VersionMetadataSnapshot | null;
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
        per1kInputMicrocredits?: number;
        per1kOutputMicrocredits?: number;
        toolCallMicrocredits?: number;
        monthlyAllowanceInvocations?: number | null;
      }>;
      reviews: Array<{
        id: string;
        authorName: string;
        rating: number;
        comment: string;
        updatedAt: string;
      }>;
      inputSchema?: Record<string, unknown> | null;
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
      paymentProvider: {
        status: "available" | "unavailable";
        mode?: "simulated" | "stripe" | "unavailable";
        provider: string | null;
        webhookConfigured?: boolean;
        devBypassEnabled?: boolean;
        creditPriceUsdCents?: number;
        reason: string | null;
      };
    }>("/api/v1/billing/wallet"),
  billingOrders: () => request<{ orders: PaymentOrderRecord[] }>("/api/v1/billing/orders"),
  billingSubscriptions: () => request<{ subscriptions: SubscriptionRecord[] }>("/api/v1/billing/subscriptions"),
  subscribeNetwork: (slug: string, planId: string) =>
    request<{ subscription: SubscriptionRecord; wallet: WalletSummary | null }>(
      `/api/v1/networks/${encodeURIComponent(slug)}/subscribe`,
      { method: "POST", body: JSON.stringify({ planId }) },
    ),
  cancelSubscription: (subscriptionId: string) =>
    request<{ ok: boolean }>(`/api/v1/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, {
      method: "POST",
    }),
  billingPayouts: () => request<{ payouts: CreatorPayoutRecord[] }>("/api/v1/billing/payouts"),
  requestPayout: (payload: {
    amountCredits: number;
    payoutMethod: "stripe_connect" | "bank_wire" | "manual";
    destinationLabel: string;
    notes?: string;
  }) =>
    request<{ payout: CreatorPayoutRecord; wallet: WalletSummary | null }>("/api/v1/billing/payouts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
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
    request<{
      simulated?: boolean;
      orderId: string;
      sessionId: string;
      url?: string;
      amountCredits: number;
      amountCents: number;
      currency: string;
      wallet?: WalletSummary;
    }>("/api/v1/billing/checkout", {
      method: "POST",
      body: JSON.stringify({ amountCredits }),
    }),
  billingConfirmCheckout: (sessionId: string) =>
    request<{
      ok: boolean;
      status: string;
      paymentStatus?: string | null;
      applied: boolean;
      orderId: string;
      amountCredits?: number;
      wallet: WalletSummary | null;
    }>("/api/v1/billing/checkout/confirm", {
      method: "POST",
      body: JSON.stringify({ sessionId }),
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

  // Enhancements: Creator Profile, Reusable Agents, API Keys, MCP CRUD, ACLs, Pricing Plans, Version Detail, Public Creator
  getCreatorProfile: () =>
    request<{
      profile: {
        userId: string;
        handle: string;
        bio: string;
        websiteUrl: string | null;
        isVerified: boolean;
      } | null;
    }>("/api/v1/profile/creator"),
  saveCreatorProfile: (payload: { handle: string; bio: string; websiteUrl?: string | null }) =>
    request<{
      profile: { userId: string; handle: string; bio: string; websiteUrl: string | null; isVerified: boolean };
    }>("/api/v1/profile/creator", { method: "PUT", body: JSON.stringify(payload) }),
  publicCreator: (handle: string) =>
    request<{
      creator: { handle: string; bio: string; websiteUrl: string | null; isVerified: boolean };
      networks: Array<{
        slug: string;
        title: string;
        description: string;
        category: string;
        visibility: Visibility;
        pricingMode: PricingMode;
        priceMicrocredits: number;
        latestPublishedVersion: string | null;
      }>;
    }>(`/api/v1/creators/${encodeURIComponent(handle)}`),

  listAgents: () => request<{ agents: StoredAgent[] }>("/api/v1/agents"),
  createAgent: (payload: AgentInput) =>
    request<{ agent: StoredAgent }>("/api/v1/agents", { method: "POST", body: JSON.stringify(payload) }),
  updateAgent: (id: string, payload: AgentInput) =>
    request<{ agent: StoredAgent }>(`/api/v1/agents/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteAgent: (id: string) =>
    request<{ ok: boolean }>(`/api/v1/agents/${encodeURIComponent(id)}`, { method: "DELETE" }),

  listApiKeys: () => request<{ apiKeys: ApiKeyMetadata[] }>("/api/v1/auth/api-keys"),
  createApiKey: (payload: { label: string; scopes: Array<"execute" | "read"> }) =>
    request<{ apiKey: ApiKeyMetadata; rawKey: string }>("/api/v1/auth/api-keys", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  revokeApiKey: (id: string) =>
    request<{ ok: boolean }>(`/api/v1/auth/api-keys/${encodeURIComponent(id)}`, { method: "DELETE" }),

  createMcpIntegration: (payload: {
    name: string;
    endpointUrl: string;
    description: string;
    authMode: "none" | "bearer_env" | "oauth" | "custom_header";
    authEnvRef?: string | null;
    approvedTools: string[];
    requiresWriteConfirmation: boolean;
    userConsented: boolean;
  }) =>
    request<{ integration: StoredMcpIntegration }>("/api/v1/mcp-integrations", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  revokeMcpIntegration: (id: string) =>
    request<{ ok: boolean }>(`/api/v1/mcp-integrations/${encodeURIComponent(id)}`, { method: "DELETE" }),
  previewDiscoverMcpTools: (endpointUrl: string) =>
    request<{ tools: DiscoveredMcpTool[] }>("/api/v1/mcp-integrations/preview-discover", {
      method: "POST",
      body: JSON.stringify({ endpointUrl }),
    }),
  discoverMcpTools: (id: string) =>
    request<{ tools: DiscoveredMcpTool[] }>(`/api/v1/mcp-integrations/${encodeURIComponent(id)}/discover`, {
      method: "POST",
    }),
  updateMcpTools: (id: string, approvedTools: string[]) =>
    request<{ integration: StoredMcpIntegration }>(`/api/v1/mcp-integrations/${encodeURIComponent(id)}/tools`, {
      method: "PATCH",
      body: JSON.stringify({ approvedTools }),
    }),
  testMcpTool: (
    id: string,
    payload: {
      toolName: string;
      args: Record<string, unknown>;
      isWriteOperation: boolean;
      writeConfirmed: boolean;
      idempotencyKey?: string;
    },
  ) =>
    request<{ ok: boolean; result: unknown }>(`/api/v1/mcp-integrations/${encodeURIComponent(id)}/test-tool`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  versionDetail: (networkId: string, version: string) =>
    request<{
      version: string;
      checksumSha256: string;
      publishedAt: string | null;
      snapshot: VersionMetadataSnapshot | null;
      hoconSource: string;
      resolvedJson: Record<string, unknown>;
      linksJson: Record<string, unknown> | null;
    }>(`/api/v1/networks/${encodeURIComponent(networkId)}/versions/${encodeURIComponent(version)}`),

  listNetworkPermissions: (networkId: string) =>
    request<{
      permissions: Array<{
        id: string;
        granteeUserId: string;
        granteeEmail: string;
        permission: "read" | "execute" | "manage";
        expiresAt: string | null;
      }>;
    }>(`/api/v1/networks/${encodeURIComponent(networkId)}/permissions`),
  grantNetworkPermission: (networkId: string, payload: { email: string; permission: "read" | "execute" | "manage" }) =>
    request<{ permissions: unknown[] }>(`/api/v1/networks/${encodeURIComponent(networkId)}/permissions`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  revokeNetworkPermission: (networkId: string, userId: string, permission: string) =>
    request<{ permissions: unknown[] }>(
      `/api/v1/networks/${encodeURIComponent(networkId)}/permissions/${encodeURIComponent(userId)}?permission=${encodeURIComponent(permission)}`,
      { method: "DELETE" },
    ),

  listPricingPlans: (networkId: string, includeInactive = false) =>
    request<{
      plans: Array<{
        id: string;
        name: string;
        billingMode: string;
        basePriceMicrocredits: number;
        per1kInputMicrocredits: number;
        per1kOutputMicrocredits: number;
        toolCallMicrocredits: number;
        monthlyAllowanceInvocations: number | null;
        isActive: boolean;
      }>;
    }>(`/api/v1/networks/${encodeURIComponent(networkId)}/pricing-plans${includeInactive ? "?includeInactive=true" : ""}`),
  updatePricingPlan: (
    networkId: string,
    planId: string,
    payload: {
      name?: string;
      billingMode?: "free" | "per_invocation" | "usage_based" | "monthly_subscription";
      basePriceMicrocredits?: number;
      per1kInputMicrocredits?: number;
      per1kOutputMicrocredits?: number;
      toolCallMicrocredits?: number;
      monthlyAllowanceInvocations?: number | null;
      isActive?: boolean;
    },
  ) =>
    request<{ plan: { id: string }; bumpedVersion?: string | null }>(
      `/api/v1/networks/${encodeURIComponent(networkId)}/pricing-plans/${encodeURIComponent(planId)}`,
      { method: "PATCH", body: JSON.stringify(payload) },
    ),
  deactivatePricingPlan: (networkId: string, planId: string) =>
    request<{ ok: boolean }>(
      `/api/v1/networks/${encodeURIComponent(networkId)}/pricing-plans/${encodeURIComponent(planId)}`,
      { method: "DELETE" },
    ),
  createPricingPlan: (
    networkId: string,
    payload: {
      name: string;
      billingMode: "free" | "per_invocation" | "usage_based" | "monthly_subscription";
      basePriceMicrocredits: number;
      per1kInputMicrocredits: number;
      per1kOutputMicrocredits: number;
      toolCallMicrocredits: number;
      monthlyAllowanceInvocations?: number | null;
    },
  ) =>
    request<{ plan: { id: string }; bumpedVersion?: string | null }>(`/api/v1/networks/${encodeURIComponent(networkId)}/pricing-plans`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Account-backed Playground chat history & hosted proxy
  playgroundThreads: () => request<{ threads: PlaygroundThreadSummary[] }>("/api/v1/playground/threads"),
  playgroundThread: (id: string) =>
    request<{ thread: PlaygroundThreadDetail }>(`/api/v1/playground/threads/${encodeURIComponent(id)}`),
  playgroundSaveTurn: (payload: {
    threadId?: string;
    mode: "browser" | "hosted";
    networkSlug: string;
    manifestUrl?: string;
    modelId?: string;
    userPrompt: string;
    assistantOutput: string;
    chargedMicrocredits?: number | null;
    coveredBySubscription?: boolean;
  }) =>
    request<{ thread: PlaygroundThreadDetail }>("/api/v1/playground/turns", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  playgroundDeleteThread: (id: string) =>
    request<{ ok: boolean }>(`/api/v1/playground/threads/${encodeURIComponent(id)}`, { method: "DELETE" }),
  playgroundClearThreads: () =>
    request<{ ok: boolean; deletedCount: number }>("/api/v1/playground/threads", { method: "DELETE" }),
  playgroundExecuteHosted: (payload: {
    networkSlug: string;
    version?: string;
    input: string;
    modelTier: "primary" | "premium" | "byok";
    apiKeyOverride?: string;
    byok?: { baseUrl: string; modelId: string; apiKey?: string };
  }) =>
    request<Record<string, unknown>>("/api/v1/playground/execute", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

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
  adminPayouts: (status?: "requested" | "approved" | "paid" | "rejected") =>
    request<{ payouts: CreatorPayoutRecord[] }>(
      `/api/v1/admin/payouts${status ? `?status=${encodeURIComponent(status)}` : ""}`,
    ),
  adminProcessPayout: (
    payoutId: string,
    payload: { status: "approved" | "paid" | "rejected"; notes?: string; stripeTransferId?: string | null },
  ) =>
    request<{ payout: CreatorPayoutRecord }>(`/api/v1/admin/payouts/${encodeURIComponent(payoutId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};

export function formatCredits(microcredits: number): string {
  if (microcredits === 0) return "0.0000";
  const value = microcredits / 1_000_000;
  // Preserve full 6-decimal precision whenever sub-0.0001 MESH digits exist
  // so small charges (e.g. 1 microcredit) never silently display as 0.0000 or -0.0000.
  return Math.abs(microcredits) % 100 === 0 ? value.toFixed(4) : value.toFixed(6);
}
