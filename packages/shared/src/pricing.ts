export type BillingModelTier = "primary" | "premium" | "byok";

export interface ModelRateCard {
  tier: BillingModelTier;
  /** Provider input cost in micro-USD per 1,000,000 input tokens ($1 = 1,000,000 micro-USD). */
  inputMicrousdPer1M: number;
  /** Provider output cost in micro-USD per 1,000,000 output tokens. */
  outputMicrousdPer1M: number;
  /** Fixed orchestration / server overhead in micro-USD per hosted task. */
  infraOverheadMicrousd: number;
  /** Minimum platform compute fee in microcredits so tiny requests never lose money. */
  minComputeFeeMicrocredits: number;
}

/**
 * Default unit-economics rate cards.
 * Platform guarantees profit by multiplying total direct cost (tokens + infra)
 * by `marginMultiplier` (default 1.45x = 45% markup / ~31% gross margin).
 */
export const DEFAULT_MODEL_RATE_CARDS: Record<BillingModelTier, ModelRateCard> = {
  primary: {
    tier: "primary",
    inputMicrousdPer1M: 280_000, // $0.28 / 1M input tokens (DeepSeek-class primary tier)
    outputMicrousdPer1M: 420_000, // $0.42 / 1M output tokens
    infraOverheadMicrousd: 500, // $0.0005 fixed orchestration/runtime overhead per call
    minComputeFeeMicrocredits: 800, // 0.0008 MESH minimum floor
  },
  premium: {
    tier: "premium",
    inputMicrousdPer1M: 1_500_000, // $1.50 / 1M input tokens (120B-class premium tier)
    outputMicrousdPer1M: 4_500_000, // $4.50 / 1M output tokens
    infraOverheadMicrousd: 1_000, // $0.0010 fixed overhead per call
    minComputeFeeMicrocredits: 2_500, // 0.0025 MESH minimum floor
  },
  byok: {
    tier: "byok",
    inputMicrousdPer1M: 0, // Caller pays their own LLM provider directly
    outputMicrousdPer1M: 0,
    infraOverheadMicrousd: 200, // $0.0002 hosted routing overhead
    minComputeFeeMicrocredits: 200, // 0.0002 MESH minimum routing floor
  },
};

export interface CreatorPlanRates {
  billingMode: "free" | "per_invocation" | "usage_based" | "monthly_subscription";
  basePriceMicrocredits: number;
  per1kInputMicrocredits: number;
  per1kOutputMicrocredits: number;
  toolCallMicrocredits: number;
}

export interface DynamicPricingInput {
  modelTier: BillingModelTier;
  inputTokens: number;
  outputTokens: number;
  toolCalls?: number;
  agentCount?: number;
  /** Default network flat price used when no active pricing_plan row exists. */
  networkPriceMicrocredits: number;
  networkPricingMode: "free_local" | "per_execution" | "subscription";
  activePlan?: CreatorPlanRates | null;
  isOwner: boolean;
  coveredBySubscription: boolean;
  commissionBps?: number;
  microcreditsPerUsd?: number;
  /** Markup multiplier applied to platform compute + infra cost (must be >= 1.0). */
  marginMultiplier?: number;
}

export interface DynamicPricingBreakdown {
  modelTier: BillingModelTier;
  inputTokens: number;
  outputTokens: number;
  toolCalls: number;
  agentCount: number;
  complexityMultiplier: number;
  marginMultiplier: number;
  rawProviderCostMicrousd: number;
  infraOverheadMicrousd: number;
  totalDirectCostMicrousd: number;
  platformComputeFeeMicrocredits: number;
  creatorFeeMicrocredits: number;
  platformCommissionMicrocredits: number;
  creatorNetMicrocredits: number;
  /** Total charged to consumer = platformComputeFee + creatorFee. */
  totalChargedMicrocredits: number;
  /** Total kept by platform = platformComputeFee + platformCommission. */
  totalPlatformFeeMicrocredits: number;
  /** Estimated net profit in microcredits (totalPlatformFee - directCostInMicrocredits). */
  estimatedProfitMicrocredits: number;
}

export const DEFAULT_MARGIN_MULTIPLIER = 1.45;
/** Matches seeded `platform_settings.microcredits_per_usd` in `002_spec_entities.sql` (10 MESH = $1.00). */
export const DEFAULT_MICROCREDITS_PER_USD = 10_000_000;
export const DEFAULT_COMMISSION_BPS = 1500; // 15%

export function computeComplexityMultiplier(input: {
  agentCount: number;
  inputTokens: number;
  outputTokens: number;
  toolCalls: number;
}): number {
  let mult = 1.0;
  // Multi-agent orchestration adds coordination overhead
  if (input.agentCount > 1) {
    mult += Math.min(0.5, (input.agentCount - 1) * 0.05);
  }
  // Larger context windows increase KV cache / latency cost
  if (input.inputTokens > 800) mult += 0.1;
  if (input.inputTokens > 4_000) mult += 0.15;
  // Longer generations increase compute time
  if (input.outputTokens > 1_000) mult += 0.1;
  // External tool calls add round-trip & validation overhead
  if (input.toolCalls > 0) {
    mult += Math.min(0.4, input.toolCalls * 0.08);
  }
  return Math.round(Math.min(2.0, Math.max(1.0, mult)) * 100) / 100;
}

export function calculateDynamicExecutionCost(input: DynamicPricingInput): DynamicPricingBreakdown {
  const rate = DEFAULT_MODEL_RATE_CARDS[input.modelTier];
  const inputTokens = Math.max(0, Math.trunc(input.inputTokens));
  const outputTokens = Math.max(0, Math.trunc(input.outputTokens));
  const toolCalls = Math.max(0, Math.trunc(input.toolCalls ?? 0));
  const agentCount = Math.max(1, Math.trunc(input.agentCount ?? 1));
  const microcreditsPerUsd = Math.max(100_000, input.microcreditsPerUsd ?? DEFAULT_MICROCREDITS_PER_USD);
  // Never allow below break-even margin (hard floor 1.05x)
  const marginMultiplier = Math.max(1.05, input.marginMultiplier ?? DEFAULT_MARGIN_MULTIPLIER);
  const commissionBps = Math.max(0, Math.min(5000, Math.trunc(input.commissionBps ?? DEFAULT_COMMISSION_BPS)));

  const complexityMultiplier = computeComplexityMultiplier({
    agentCount,
    inputTokens,
    outputTokens,
    toolCalls,
  });

  const rawProviderCostMicrousd = Math.ceil(
    (inputTokens * rate.inputMicrousdPer1M + outputTokens * rate.outputMicrousdPer1M) / 1_000_000,
  );
  const infraOverheadMicrousd = rate.infraOverheadMicrousd;
  const totalDirectCostMicrousd = rawProviderCostMicrousd + infraOverheadMicrousd;

  const usdToMicrocredits = microcreditsPerUsd / 1_000_000;
  const directCostMicrocredits = Math.ceil(totalDirectCostMicrousd * usdToMicrocredits);

  // Every hosted execution covers its real platform cost + margin (even for network owners)
  // so no caller can run up server or LLM bills for free. Browser Local (BYOK) remains 0 MESH.
  const computedPlatformFee = Math.max(
    rate.minComputeFeeMicrocredits,
    Math.ceil(directCostMicrocredits * marginMultiplier * complexityMultiplier),
    Math.ceil(directCostMicrocredits * 1.05),
  );

  // Creator fee: waived for owners, free_local networks, or active monthly subscriptions
  let creatorFeeMicrocredits = 0;
  if (!input.isOwner && !input.coveredBySubscription && input.networkPricingMode !== "free_local") {
    if (input.activePlan) {
      if (input.activePlan.billingMode === "free") {
        creatorFeeMicrocredits = 0;
      } else {
        const inputFee = Math.ceil((inputTokens * Math.max(0, input.activePlan.per1kInputMicrocredits)) / 1000);
        const outputFee = Math.ceil((outputTokens * Math.max(0, input.activePlan.per1kOutputMicrocredits)) / 1000);
        const toolFee = toolCalls * Math.max(0, input.activePlan.toolCallMicrocredits);
        creatorFeeMicrocredits = Math.max(0, input.activePlan.basePriceMicrocredits) + inputFee + outputFee + toolFee;
      }
    } else {
      creatorFeeMicrocredits = Math.max(0, Math.trunc(input.networkPriceMicrocredits));
    }
  }

  // Round platform commission UP so non-zero sales contribute to platform revenue,
  // while leaving creators at least 1 microcredit whenever creatorFee >= 2.
  const rawCommission =
    creatorFeeMicrocredits > 0 && commissionBps > 0
      ? Math.ceil((creatorFeeMicrocredits * commissionBps) / 10_000)
      : 0;
  const platformCommissionMicrocredits =
    creatorFeeMicrocredits >= 2
      ? Math.min(creatorFeeMicrocredits - 1, rawCommission)
      : Math.min(creatorFeeMicrocredits, rawCommission);
  const creatorNetMicrocredits = creatorFeeMicrocredits - platformCommissionMicrocredits;

  const totalChargedMicrocredits = computedPlatformFee + creatorFeeMicrocredits;
  const totalPlatformFeeMicrocredits = computedPlatformFee + platformCommissionMicrocredits;
  const estimatedProfitMicrocredits = totalPlatformFeeMicrocredits - directCostMicrocredits;

  return {
    modelTier: input.modelTier,
    inputTokens,
    outputTokens,
    toolCalls,
    agentCount,
    complexityMultiplier,
    marginMultiplier,
    rawProviderCostMicrousd,
    infraOverheadMicrousd,
    totalDirectCostMicrousd,
    platformComputeFeeMicrocredits: computedPlatformFee,
    creatorFeeMicrocredits,
    platformCommissionMicrocredits,
    creatorNetMicrocredits,
    totalChargedMicrocredits,
    totalPlatformFeeMicrocredits,
    estimatedProfitMicrocredits,
  };
}

/**
 * Computes a conservative upfront credit reservation before calling the LLM.
 * Unused credits are refunded atomically during `captureReservation()`.
 */
export function estimateMaxReservation(
  input: Omit<DynamicPricingInput, "outputTokens"> & { maxOutputTokens: number },
): DynamicPricingBreakdown {
  const safeMaxOutput = Math.max(64, Math.min(8_192, Math.trunc(input.maxOutputTokens)));
  return calculateDynamicExecutionCost({
    ...input,
    outputTokens: safeMaxOutput,
  });
}
