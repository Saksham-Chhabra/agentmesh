import crypto from "node:crypto";
import type { WalletSummary } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";
import type { NetworkDoc } from "./network.repository.js";
import type { WalletDoc } from "./wallet.repository.js";

export interface CreditTransactionRecord {
  id: string;
  userId: string;
  txType: "topup" | "reserve" | "capture" | "refund" | "creator_earning" | "platform_fee";
  amountMicrocredits: number;
  balanceAfterMicrocredits: number;
  idempotencyKey: string;
  referenceType: string | null;
  referenceId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface CreatorEarningRecord {
  id: string;
  creatorUserId: string;
  networkId: string;
  executionId: string;
  grossMicrocredits: number;
  platformFeeMicrocredits: number;
  netMicrocredits: number;
  status: "accrued" | "settled" | "reversed";
  createdAt: string;
}

export interface PricingPlanRecord {
  id: string;
  networkId: string;
  name: string;
  billingMode: "free" | "per_invocation" | "usage_based" | "monthly_subscription";
  basePriceMicrocredits: number;
  per1kInputMicrocredits: number;
  per1kOutputMicrocredits: number;
  toolCallMicrocredits: number;
  monthlyAllowanceInvocations: number | null;
  isActive: boolean;
  createdAt: string;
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
  processedByUserId: string | null;
}

export class InsufficientCreditsError extends Error {
  public readonly code = "INSUFFICIENT_CREDITS";
  constructor(available: number, required: number) {
    super(`Insufficient Mesh Credits. Available: ${available} microcredits, required: ${required}.`);
    this.name = "InsufficientCreditsError";
  }
}

interface TxDoc {
  _id: string;
  user_id: string;
  tx_type: CreditTransactionRecord["txType"];
  amount_microcredits: number;
  balance_after_microcredits: number;
  idempotency_key: string;
  reference_type: string | null;
  reference_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

interface ReservationDoc {
  _id: string;
  user_id: string;
  network_id: string | null;
  amount_microcredits: number;
  status: "pending" | "captured" | "released" | "expired";
  expires_at: string;
  settled_at: string | null;
  created_at: string;
}

interface TokenUsageDoc {
  _id: string;
  execution_id: string;
  provider_id: string;
  model_identifier: string;
  input_tokens: number;
  output_tokens: number;
  provider_cost_microusd: number;
  charged_microcredits: number;
  created_at: string;
}

interface EarningDoc {
  _id: string;
  creator_user_id: string;
  network_id: string;
  execution_id: string;
  gross_microcredits: number;
  platform_fee_microcredits: number;
  net_microcredits: number;
  status: CreatorEarningRecord["status"];
  created_at: string;
}

interface PricingPlanDoc {
  _id: string;
  network_id: string;
  name: string;
  billing_mode: PricingPlanRecord["billingMode"];
  base_price_microcredits: number;
  per_1k_input_microcredits: number;
  per_1k_output_microcredits: number;
  tool_call_microcredits: number;
  monthly_allowance_invocations: number | null;
  is_active: boolean;
  created_at: string;
}

interface SubscriptionDoc {
  _id: string;
  user_id: string;
  pricing_plan_id: string;
  network_id: string;
  status: SubscriptionRecord["status"];
  allowance_remaining: number | null;
  current_period_start: string;
  current_period_end: string;
  created_at: string;
  updated_at: string;
}

interface PayoutDoc {
  _id: string;
  creator_user_id: string;
  amount_microcredits: number;
  amount_cents: number;
  currency: string;
  payout_method: CreatorPayoutRecord["payoutMethod"];
  destination_label: string;
  stripe_transfer_id: string | null;
  status: CreatorPayoutRecord["status"];
  notes: string;
  requested_at: string;
  processed_at: string | null;
  processed_by_user_id: string | null;
}

interface ExecLogDoc {
  _id: string;
  network_id: string | null;
  network_version: string | null;
  caller_user_id: string | null;
  runtime_mode: "browser_local" | "hosted_authenticated";
  model_id: string | null;
  input_tokens: number;
  output_tokens: number;
  latency_ms: number;
  status: "success" | "error" | "budget_exceeded" | "unauthorized" | "unavailable";
  error_code: string | null;
  cost_microcredits: number;
  created_at: string;
}

interface UserBasicDoc {
  _id: string;
  email: string;
  display_name: string;
}

function mapWallet(doc: WalletDoc): WalletSummary {
  const balance = Number(doc.balance_microcredits);
  const reserved = Number(doc.reserved_microcredits);
  return {
    balanceMicrocredits: balance,
    reservedMicrocredits: reserved,
    availableMicrocredits: Math.max(0, balance - reserved),
    currency: doc.currency,
    updatedAt: doc.updated_at,
  };
}

function mapPlan(doc: PricingPlanDoc): PricingPlanRecord {
  return {
    id: doc._id,
    networkId: doc.network_id,
    name: doc.name,
    billingMode: doc.billing_mode,
    basePriceMicrocredits: Number(doc.base_price_microcredits),
    per1kInputMicrocredits: Number(doc.per_1k_input_microcredits),
    per1kOutputMicrocredits: Number(doc.per_1k_output_microcredits),
    toolCallMicrocredits: Number(doc.tool_call_microcredits),
    monthlyAllowanceInvocations: doc.monthly_allowance_invocations,
    isActive: Boolean(doc.is_active),
    createdAt: doc.created_at,
  };
}

export class BillingRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public async getWallet(userId: string): Promise<WalletSummary | null> {
    const col = await this.db.col<WalletDoc>("credit_wallets");
    const doc = await col.findOne({ _id: userId }, { session: this.db.session() });
    return doc ? mapWallet(doc) : null;
  }

  public async listTransactions(userId: string, limit: number, offset: number): Promise<{
    items: CreditTransactionRecord[];
    total: number;
  }> {
    const col = await this.db.col<TxDoc>("credit_transactions");
    const [docs, total] = await Promise.all([
      col
        .find({ user_id: userId }, { session: this.db.session() })
        .sort({ created_at: -1 })
        .skip(offset)
        .limit(limit)
        .toArray(),
      col.countDocuments({ user_id: userId }, { session: this.db.session() }),
    ]);

    return {
      items: docs.map((r) => ({
        id: r._id,
        userId: r.user_id,
        txType: r.tx_type,
        amountMicrocredits: Number(r.amount_microcredits),
        balanceAfterMicrocredits: Number(r.balance_after_microcredits),
        idempotencyKey: r.idempotency_key,
        referenceType: r.reference_type,
        referenceId: r.reference_id,
        metadata: r.metadata ?? {},
        createdAt: r.created_at,
      })),
      total,
    };
  }

  public async creditTopup(input: {
    userId: string;
    amountMicrocredits: number;
    idempotencyKey: string;
    referenceType: string;
    referenceId: string;
    metadata?: Record<string, unknown>;
  }): Promise<{ wallet: WalletSummary; applied: boolean }> {
    if (!Number.isInteger(input.amountMicrocredits) || input.amountMicrocredits <= 0) {
      throw new Error("Top-up amount must be a positive integer in microcredits.");
    }
    const now = new Date().toISOString();

    return this.db.transaction(async () => {
      const [txCol, walletsCol] = await Promise.all([
        this.db.col<TxDoc>("credit_transactions"),
        this.db.col<WalletDoc>("credit_wallets"),
      ]);

      const existing = await txCol.findOne(
        { idempotency_key: input.idempotencyKey },
        { session: this.db.session() },
      );
      if (existing) {
        return { wallet: (await this.getWallet(input.userId))!, applied: false };
      }

      const updatedWallet = await walletsCol.findOneAndUpdate(
        { _id: input.userId },
        {
          $inc: { balance_microcredits: input.amountMicrocredits },
          $set: { updated_at: now },
        },
        { returnDocument: "after", session: this.db.session() },
      );
      if (!updatedWallet) throw new Error("Wallet not found.");

      await txCol.insertOne(
        {
          _id: crypto.randomUUID(),
          user_id: input.userId,
          tx_type: "topup",
          amount_microcredits: input.amountMicrocredits,
          balance_after_microcredits: updatedWallet.balance_microcredits,
          idempotency_key: input.idempotencyKey,
          reference_type: input.referenceType,
          reference_id: input.referenceId,
          metadata: input.metadata ?? {},
          created_at: now,
        },
        { session: this.db.session() },
      );

      return { wallet: mapWallet(updatedWallet), applied: true };
    });
  }

  public async reserveCredits(input: {
    userId: string;
    networkId: string | null;
    amountMicrocredits: number;
    ttlSeconds?: number;
    idempotencyKey: string;
  }): Promise<{ reservationId: string; reservedMicrocredits: number }> {
    if (!Number.isInteger(input.amountMicrocredits) || input.amountMicrocredits <= 0) {
      throw new Error("Reservation amount must be a positive integer.");
    }
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const expiresAt = new Date(now + (input.ttlSeconds ?? 300) * 1000).toISOString();
    const reservationId = crypto.randomUUID();

    return this.db.transaction(async () => {
      const [txCol, walletsCol, resCol] = await Promise.all([
        this.db.col<TxDoc>("credit_transactions"),
        this.db.col<WalletDoc>("credit_wallets"),
        this.db.col<ReservationDoc>("credit_reservations"),
      ]);

      const existingTx = await txCol.findOne(
        { idempotency_key: input.idempotencyKey },
        { session: this.db.session() },
      );
      if (existingTx?.reference_id) {
        return { reservationId: existingTx.reference_id, reservedMicrocredits: input.amountMicrocredits };
      }

      // Atomic check-and-reserve using $expr (balance - reserved >= required)
      const updatedWallet = await walletsCol.findOneAndUpdate(
        {
          _id: input.userId,
          $expr: {
            $gte: [{ $subtract: ["$balance_microcredits", "$reserved_microcredits"] }, input.amountMicrocredits],
          },
        },
        {
          $inc: { reserved_microcredits: input.amountMicrocredits },
          $set: { updated_at: nowIso },
        },
        { returnDocument: "after", session: this.db.session() },
      );

      if (!updatedWallet) {
        const w = await this.getWallet(input.userId);
        if (!w) throw new Error("Wallet not found.");
        throw new InsufficientCreditsError(w.availableMicrocredits, input.amountMicrocredits);
      }

      await resCol.insertOne(
        {
          _id: reservationId,
          user_id: input.userId,
          network_id: input.networkId,
          amount_microcredits: input.amountMicrocredits,
          status: "pending",
          expires_at: expiresAt,
          settled_at: null,
          created_at: nowIso,
        },
        { session: this.db.session() },
      );

      await txCol.insertOne(
        {
          _id: crypto.randomUUID(),
          user_id: input.userId,
          tx_type: "reserve",
          amount_microcredits: -input.amountMicrocredits,
          balance_after_microcredits: updatedWallet.balance_microcredits,
          idempotency_key: input.idempotencyKey,
          reference_type: "reservation",
          reference_id: reservationId,
          metadata: { networkId: input.networkId },
          created_at: nowIso,
        },
        { session: this.db.session() },
      );

      return { reservationId, reservedMicrocredits: input.amountMicrocredits };
    });
  }

  public async captureReservation(input: {
    reservationId: string;
    executionId: string;
    actualCostMicrocredits: number;
    creatorUserId: string | null;
    commissionBps: number;
    providerId: string;
    modelIdentifier: string;
    inputTokens: number;
    outputTokens: number;
    providerCostMicrousd: number;
    explicitPlatformFeeMicrocredits?: number;
    explicitCreatorNetMicrocredits?: number;
    metadata?: Record<string, unknown>;
  }): Promise<{
    chargedMicrocredits: number;
    platformFeeMicrocredits: number;
    creatorNetMicrocredits: number;
    refundedHoldMicrocredits: number;
  }> {
    const nowIso = new Date().toISOString();

    return this.db.transaction(async () => {
      const [resCol, walletsCol, txCol, usageCol, earningsCol] = await Promise.all([
        this.db.col<ReservationDoc>("credit_reservations"),
        this.db.col<WalletDoc>("credit_wallets"),
        this.db.col<TxDoc>("credit_transactions"),
        this.db.col<TokenUsageDoc>("token_usage_records"),
        this.db.col<EarningDoc>("creator_earnings"),
      ]);

      const resDoc = await resCol.findOneAndUpdate(
        { _id: input.reservationId, status: "pending" },
        { $set: { status: "captured", settled_at: nowIso } },
        { returnDocument: "before", session: this.db.session() },
      );

      if (!resDoc) {
        const exists = await resCol.findOne({ _id: input.reservationId }, { session: this.db.session() });
        if (!exists) throw new Error("Credit reservation not found.");
        throw new Error(`Reservation already settled with status "${exists.status}".`);
      }

      const reservedAmount = Number(resDoc.amount_microcredits);
      const charged = Math.max(0, Math.min(reservedAmount, Math.trunc(input.actualCostMicrocredits)));
      const refundedHold = reservedAmount - charged;

      const updatedConsumer = await walletsCol.findOneAndUpdate(
        { _id: resDoc.user_id },
        {
          $inc: {
            balance_microcredits: -charged,
            reserved_microcredits: -reservedAmount,
          },
          $set: { updated_at: nowIso },
        },
        { returnDocument: "after", session: this.db.session() },
      );

      await txCol.insertOne(
        {
          _id: crypto.randomUUID(),
          user_id: resDoc.user_id,
          tx_type: "capture",
          amount_microcredits: -charged,
          balance_after_microcredits: updatedConsumer?.balance_microcredits ?? 0,
          idempotency_key: `capture:${input.executionId}`,
          reference_type: "execution",
          reference_id: input.executionId,
          metadata: {
            reservationId: input.reservationId,
            releasedHold: refundedHold,
            ...(input.metadata ?? {}),
          },
          created_at: nowIso,
        },
        { session: this.db.session() },
      );

      await usageCol.insertOne(
        {
          _id: crypto.randomUUID(),
          execution_id: input.executionId,
          provider_id: input.providerId,
          model_identifier: input.modelIdentifier,
          input_tokens: input.inputTokens,
          output_tokens: input.outputTokens,
          provider_cost_microusd: input.providerCostMicrousd,
          charged_microcredits: charged,
          created_at: nowIso,
        },
        { session: this.db.session() },
      );

      const safeBps = Math.max(0, Math.min(5000, Math.trunc(input.commissionBps)));
      const hasExplicitSplit =
        typeof input.explicitPlatformFeeMicrocredits === "number" &&
        typeof input.explicitCreatorNetMicrocredits === "number";
      const platformFee = hasExplicitSplit
        ? Math.max(0, Math.min(charged, Math.trunc(input.explicitPlatformFeeMicrocredits!)))
        : charged > 0 && safeBps > 0
          ? Math.min(charged, Math.ceil((charged * safeBps) / 10_000))
          : 0;
      const creatorNet = hasExplicitSplit
        ? Math.max(0, Math.min(charged - platformFee, Math.trunc(input.explicitCreatorNetMicrocredits!)))
        : charged - platformFee;

      if (creatorNet > 0 && input.creatorUserId && resDoc.network_id && input.creatorUserId !== resDoc.user_id) {
        await earningsCol.insertOne(
          {
            _id: crypto.randomUUID(),
            creator_user_id: input.creatorUserId,
            network_id: resDoc.network_id,
            execution_id: input.executionId,
            gross_microcredits: charged,
            platform_fee_microcredits: platformFee,
            net_microcredits: creatorNet,
            status: "accrued",
            created_at: nowIso,
          },
          { session: this.db.session() },
        );

        const updatedCreator = await walletsCol.findOneAndUpdate(
          { _id: input.creatorUserId },
          {
            $inc: { balance_microcredits: creatorNet },
            $set: { updated_at: nowIso },
          },
          { returnDocument: "after", session: this.db.session() },
        );
        if (updatedCreator) {
          await txCol.insertOne(
            {
              _id: crypto.randomUUID(),
              user_id: input.creatorUserId,
              tx_type: "creator_earning",
              amount_microcredits: creatorNet,
              balance_after_microcredits: updatedCreator.balance_microcredits,
              idempotency_key: `earning:${input.executionId}`,
              reference_type: "execution",
              reference_id: input.executionId,
              metadata: { platformFeeMicrocredits: platformFee, networkId: resDoc.network_id },
              created_at: nowIso,
            },
            { session: this.db.session() },
          );
        }
      }

      return {
        chargedMicrocredits: charged,
        platformFeeMicrocredits: platformFee,
        creatorNetMicrocredits: creatorNet,
        refundedHoldMicrocredits: refundedHold,
      };
    });
  }

  public async settleDelegatedPeerFee(input: {
    callerUserId: string;
    peerNetworkId: string;
    peerCreatorUserId: string;
    executionId: string;
    peerSlug: string;
    grossMicrocredits: number;
    commissionBps: number;
  }): Promise<{ chargedMicrocredits: number; platformFeeMicrocredits: number; creatorNetMicrocredits: number }> {
    const gross = Math.max(0, Math.trunc(input.grossMicrocredits));
    if (gross === 0 || input.callerUserId === input.peerCreatorUserId) {
      return { chargedMicrocredits: 0, platformFeeMicrocredits: 0, creatorNetMicrocredits: 0 };
    }
    const nowIso = new Date().toISOString();
    const safeBps = Math.max(0, Math.min(5000, Math.trunc(input.commissionBps)));
    const rawComm = Math.ceil((gross * safeBps) / 10_000);
    const platformFee = gross >= 2 ? Math.min(gross - 1, rawComm) : Math.min(gross, rawComm);
    const creatorNet = gross - platformFee;

    return this.db.transaction(async () => {
      const [walletsCol, txCol, earningsCol] = await Promise.all([
        this.db.col<WalletDoc>("credit_wallets"),
        this.db.col<TxDoc>("credit_transactions"),
        this.db.col<EarningDoc>("creator_earnings"),
      ]);

      const updatedCaller = await walletsCol.findOneAndUpdate(
        {
          _id: input.callerUserId,
          $expr: {
            $gte: [{ $subtract: ["$balance_microcredits", "$reserved_microcredits"] }, gross],
          },
        },
        {
          $inc: { balance_microcredits: -gross },
          $set: { updated_at: nowIso },
        },
        { returnDocument: "after", session: this.db.session() },
      );
      if (!updatedCaller) {
        return { chargedMicrocredits: 0, platformFeeMicrocredits: 0, creatorNetMicrocredits: 0 };
      }

      await txCol.insertOne(
        {
          _id: crypto.randomUUID(),
          user_id: input.callerUserId,
          tx_type: "capture",
          amount_microcredits: -gross,
          balance_after_microcredits: updatedCaller.balance_microcredits,
          idempotency_key: `peer_fee:${input.executionId}:${input.peerNetworkId}`,
          reference_type: "peer_execution",
          reference_id: input.executionId,
          metadata: { peerSlug: input.peerSlug, platformFeeMicrocredits: platformFee },
          created_at: nowIso,
        },
        { session: this.db.session() },
      );

      if (creatorNet > 0) {
        await earningsCol.insertOne(
          {
            _id: crypto.randomUUID(),
            creator_user_id: input.peerCreatorUserId,
            network_id: input.peerNetworkId,
            execution_id: crypto.randomUUID(),
            gross_microcredits: gross,
            platform_fee_microcredits: platformFee,
            net_microcredits: creatorNet,
            status: "accrued",
            created_at: nowIso,
          },
          { session: this.db.session() },
        );

        const updatedPeer = await walletsCol.findOneAndUpdate(
          { _id: input.peerCreatorUserId },
          {
            $inc: { balance_microcredits: creatorNet },
            $set: { updated_at: nowIso },
          },
          { returnDocument: "after", session: this.db.session() },
        );
        if (updatedPeer) {
          await txCol.insertOne(
            {
              _id: crypto.randomUUID(),
              user_id: input.peerCreatorUserId,
              tx_type: "creator_earning",
              amount_microcredits: creatorNet,
              balance_after_microcredits: updatedPeer.balance_microcredits,
              idempotency_key: `peer_earning:${input.executionId}:${input.peerNetworkId}`,
              reference_type: "peer_execution",
              reference_id: input.executionId,
              metadata: { peerSlug: input.peerSlug, platformFeeMicrocredits: platformFee },
              created_at: nowIso,
            },
            { session: this.db.session() },
          );
        }
      }

      return { chargedMicrocredits: gross, platformFeeMicrocredits: platformFee, creatorNetMicrocredits: creatorNet };
    });
  }

  public async releaseReservation(reservationId: string, reason: string): Promise<boolean> {
    const nowIso = new Date().toISOString();
    return this.db.transaction(async () => {
      const [resCol, walletsCol, txCol] = await Promise.all([
        this.db.col<ReservationDoc>("credit_reservations"),
        this.db.col<WalletDoc>("credit_wallets"),
        this.db.col<TxDoc>("credit_transactions"),
      ]);

      const resDoc = await resCol.findOneAndUpdate(
        { _id: reservationId, status: "pending" },
        { $set: { status: "released", settled_at: nowIso } },
        { returnDocument: "before", session: this.db.session() },
      );
      if (!resDoc) return false;

      const amount = Number(resDoc.amount_microcredits);
      const updatedWallet = await walletsCol.findOneAndUpdate(
        { _id: resDoc.user_id },
        {
          $inc: { reserved_microcredits: -amount },
          $set: { updated_at: nowIso },
        },
        { returnDocument: "after", session: this.db.session() },
      );
      if (!updatedWallet) return false;

      await txCol.insertOne(
        {
          _id: crypto.randomUUID(),
          user_id: resDoc.user_id,
          tx_type: "refund",
          amount_microcredits: amount,
          balance_after_microcredits: updatedWallet.balance_microcredits,
          idempotency_key: `release:${reservationId}`,
          reference_type: "reservation",
          reference_id: reservationId,
          metadata: { reason },
          created_at: nowIso,
        },
        { session: this.db.session() },
      );
      return true;
    });
  }

  public async listCreatorEarnings(creatorUserId: string): Promise<{
    items: CreatorEarningRecord[];
    totals: { grossMicrocredits: number; platformFeeMicrocredits: number; netMicrocredits: number };
  }> {
    const col = await this.db.col<EarningDoc>("creator_earnings");
    const docs = await col
      .find({ creator_user_id: creatorUserId }, { session: this.db.session() })
      .sort({ created_at: -1 })
      .limit(100)
      .toArray();

    const items = docs.map((r) => ({
      id: r._id,
      creatorUserId: r.creator_user_id,
      networkId: r.network_id,
      executionId: r.execution_id,
      grossMicrocredits: Number(r.gross_microcredits),
      platformFeeMicrocredits: Number(r.platform_fee_microcredits),
      netMicrocredits: Number(r.net_microcredits),
      status: r.status,
      createdAt: r.created_at,
    }));

    return {
      items,
      totals: items.reduce(
        (acc, cur) => ({
          grossMicrocredits: acc.grossMicrocredits + cur.grossMicrocredits,
          platformFeeMicrocredits: acc.platformFeeMicrocredits + cur.platformFeeMicrocredits,
          netMicrocredits: acc.netMicrocredits + cur.netMicrocredits,
        }),
        { grossMicrocredits: 0, platformFeeMicrocredits: 0, netMicrocredits: 0 },
      ),
    };
  }

  public async createPricingPlan(input: {
    networkId: string;
    name: string;
    billingMode: PricingPlanRecord["billingMode"];
    basePriceMicrocredits: number;
    per1kInputMicrocredits: number;
    per1kOutputMicrocredits: number;
    toolCallMicrocredits: number;
    monthlyAllowanceInvocations?: number | null;
  }): Promise<PricingPlanRecord> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const doc: PricingPlanDoc = {
      _id: id,
      network_id: input.networkId,
      name: input.name,
      billing_mode: input.billingMode,
      base_price_microcredits: input.basePriceMicrocredits,
      per_1k_input_microcredits: input.per1kInputMicrocredits,
      per_1k_output_microcredits: input.per1kOutputMicrocredits,
      tool_call_microcredits: input.toolCallMicrocredits,
      monthly_allowance_invocations: input.monthlyAllowanceInvocations ?? null,
      is_active: true,
      created_at: now,
    };
    const col = await this.db.col<PricingPlanDoc>("pricing_plans");
    await col.insertOne(doc, { session: this.db.session() });
    return mapPlan(doc);
  }

  public async getPricingPlan(id: string): Promise<PricingPlanRecord | null> {
    const col = await this.db.col<PricingPlanDoc>("pricing_plans");
    const doc = await col.findOne({ _id: id }, { session: this.db.session() });
    return doc ? mapPlan(doc) : null;
  }

  public async listPricingPlans(networkId: string, includeInactive = false): Promise<PricingPlanRecord[]> {
    const col = await this.db.col<PricingPlanDoc>("pricing_plans");
    const filter = includeInactive ? { network_id: networkId } : { network_id: networkId, is_active: true };
    const docs = await col
      .find(filter, { session: this.db.session() })
      .sort({ is_active: -1, created_at: -1 })
      .toArray();
    return docs.map(mapPlan);
  }

  public async updatePricingPlan(
    planId: string,
    networkId: string,
    patch: {
      name?: string;
      billingMode?: PricingPlanRecord["billingMode"];
      basePriceMicrocredits?: number;
      per1kInputMicrocredits?: number;
      per1kOutputMicrocredits?: number;
      toolCallMicrocredits?: number;
      monthlyAllowanceInvocations?: number | null;
      isActive?: boolean;
    },
  ): Promise<PricingPlanRecord | null> {
    const existing = await this.getPricingPlan(planId);
    if (!existing || existing.networkId !== networkId) return null;
    const col = await this.db.col<PricingPlanDoc>("pricing_plans");
    const doc = await col.findOneAndUpdate(
      { _id: planId, network_id: networkId },
      {
        $set: {
          name: patch.name ?? existing.name,
          billing_mode: patch.billingMode ?? existing.billingMode,
          base_price_microcredits: patch.basePriceMicrocredits ?? existing.basePriceMicrocredits,
          per_1k_input_microcredits: patch.per1kInputMicrocredits ?? existing.per1kInputMicrocredits,
          per_1k_output_microcredits: patch.per1kOutputMicrocredits ?? existing.per1kOutputMicrocredits,
          tool_call_microcredits: patch.toolCallMicrocredits ?? existing.toolCallMicrocredits,
          monthly_allowance_invocations:
            patch.monthlyAllowanceInvocations !== undefined
              ? patch.monthlyAllowanceInvocations
              : existing.monthlyAllowanceInvocations,
          is_active: patch.isActive !== undefined ? patch.isActive : existing.isActive,
        },
      },
      { returnDocument: "after", session: this.db.session() },
    );
    return doc ? mapPlan(doc) : null;
  }

  public async deactivatePricingPlan(planId: string, networkId: string): Promise<boolean> {
    const col = await this.db.col<PricingPlanDoc>("pricing_plans");
    const res = await col.updateOne(
      { _id: planId, network_id: networkId },
      { $set: { is_active: false } },
      { session: this.db.session() },
    );
    return res.matchedCount > 0;
  }

  public async subscribeWithCredits(input: {
    userId: string;
    networkId: string;
    creatorUserId: string;
    planId: string;
    commissionBps: number;
  }): Promise<SubscriptionRecord> {
    const now = Date.now();
    const startIso = new Date(now).toISOString();
    const endIso = new Date(now + 30 * 24 * 3600_000).toISOString();

    return this.db.transaction(async () => {
      const [subsCol, walletsCol, txCol] = await Promise.all([
        this.db.col<SubscriptionDoc>("subscriptions"),
        this.db.col<WalletDoc>("credit_wallets"),
        this.db.col<TxDoc>("credit_transactions"),
      ]);

      const plan = await this.getPricingPlan(input.planId);
      if (!plan || !plan.isActive || plan.networkId !== input.networkId) {
        throw new Error("Active pricing plan not found for this network.");
      }

      const existing = await subsCol.findOne(
        {
          user_id: input.userId,
          network_id: input.networkId,
          status: "active",
          current_period_end: { $gt: startIso },
        },
        { session: this.db.session() },
      );
      if (existing) {
        throw new Error("You already have an active subscription for this network.");
      }

      const subId = crypto.randomUUID();
      const price = Math.max(0, plan.basePriceMicrocredits);
      if (price > 0 && input.userId !== input.creatorUserId) {
        const updatedConsumer = await walletsCol.findOneAndUpdate(
          {
            _id: input.userId,
            $expr: {
              $gte: [{ $subtract: ["$balance_microcredits", "$reserved_microcredits"] }, price],
            },
          },
          { $inc: { balance_microcredits: -price }, $set: { updated_at: startIso } },
          { returnDocument: "after", session: this.db.session() },
        );
        if (!updatedConsumer) {
          const w = await this.getWallet(input.userId);
          if (!w) throw new Error("Wallet not found.");
          throw new InsufficientCreditsError(w.availableMicrocredits, price);
        }

        await txCol.insertOne(
          {
            _id: crypto.randomUUID(),
            user_id: input.userId,
            tx_type: "capture",
            amount_microcredits: -price,
            balance_after_microcredits: updatedConsumer.balance_microcredits,
            idempotency_key: `sub:${subId}`,
            reference_type: "subscription",
            reference_id: subId,
            metadata: { planId: plan.id, networkId: input.networkId, planName: plan.name },
            created_at: startIso,
          },
          { session: this.db.session() },
        );

        const safeBps = Math.max(0, Math.min(5000, Math.trunc(input.commissionBps)));
        const platformFee = Math.floor((price * safeBps) / 10_000);
        const creatorNet = price - platformFee;
        if (creatorNet > 0) {
          const updatedCreator = await walletsCol.findOneAndUpdate(
            { _id: input.creatorUserId },
            { $inc: { balance_microcredits: creatorNet }, $set: { updated_at: startIso } },
            { returnDocument: "after", session: this.db.session() },
          );
          if (updatedCreator) {
            await txCol.insertOne(
              {
                _id: crypto.randomUUID(),
                user_id: input.creatorUserId,
                tx_type: "creator_earning",
                amount_microcredits: creatorNet,
                balance_after_microcredits: updatedCreator.balance_microcredits,
                idempotency_key: `sub_earn:${subId}`,
                reference_type: "subscription",
                reference_id: subId,
                metadata: { planId: plan.id, platformFeeMicrocredits: platformFee },
                created_at: startIso,
              },
              { session: this.db.session() },
            );
          }
        }
      }

      await subsCol.insertOne(
        {
          _id: subId,
          user_id: input.userId,
          pricing_plan_id: plan.id,
          network_id: input.networkId,
          status: "active",
          allowance_remaining: plan.monthlyAllowanceInvocations,
          current_period_start: startIso,
          current_period_end: endIso,
          created_at: startIso,
          updated_at: startIso,
        },
        { session: this.db.session() },
      );

      const subs = await this.listSubscriptions(input.userId);
      return subs.find((s) => s.id === subId)!;
    });
  }

  public async cancelSubscription(subscriptionId: string, userId: string): Promise<boolean> {
    const col = await this.db.col<SubscriptionDoc>("subscriptions");
    const res = await col.updateOne(
      { _id: subscriptionId, user_id: userId, status: "active" },
      { $set: { status: "canceled", updated_at: new Date().toISOString() } },
      { session: this.db.session() },
    );
    return res.modifiedCount > 0;
  }

  public async consumeSubscriptionAllowance(
    userId: string,
    networkId: string,
  ): Promise<{ covered: boolean; subscriptionId: string | null }> {
    const nowIso = new Date().toISOString();
    const col = await this.db.col<SubscriptionDoc>("subscriptions");
    const sub = await col
      .find(
        {
          user_id: userId,
          network_id: networkId,
          status: "active",
          current_period_end: { $gt: nowIso },
        },
        { session: this.db.session() },
      )
      .sort({ current_period_end: -1 })
      .limit(1)
      .toArray();
    const row = sub[0];
    if (!row) return { covered: false, subscriptionId: null };
    if (row.allowance_remaining === null) return { covered: true, subscriptionId: row._id };

    const dec = await col.findOneAndUpdate(
      { _id: row._id, status: "active", allowance_remaining: { $gt: 0 } },
      { $inc: { allowance_remaining: -1 }, $set: { updated_at: nowIso } },
      { returnDocument: "after", session: this.db.session() },
    );
    if (!dec) return { covered: false, subscriptionId: row._id };
    return { covered: true, subscriptionId: row._id };
  }

  public async requestPayout(input: {
    creatorUserId: string;
    amountMicrocredits: number;
    amountCents: number;
    payoutMethod: CreatorPayoutRecord["payoutMethod"];
    destinationLabel: string;
    notes?: string;
  }): Promise<CreatorPayoutRecord> {
    if (!Number.isInteger(input.amountMicrocredits) || input.amountMicrocredits <= 0) {
      throw new Error("Payout amount must be positive.");
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    return this.db.transaction(async () => {
      const [walletsCol, txCol, payoutsCol] = await Promise.all([
        this.db.col<WalletDoc>("credit_wallets"),
        this.db.col<TxDoc>("credit_transactions"),
        this.db.col<PayoutDoc>("creator_payouts"),
      ]);

      const updatedWallet = await walletsCol.findOneAndUpdate(
        {
          _id: input.creatorUserId,
          $expr: {
            $gte: [{ $subtract: ["$balance_microcredits", "$reserved_microcredits"] }, input.amountMicrocredits],
          },
        },
        { $inc: { balance_microcredits: -input.amountMicrocredits }, $set: { updated_at: now } },
        { returnDocument: "after", session: this.db.session() },
      );
      if (!updatedWallet) {
        const w = await this.getWallet(input.creatorUserId);
        if (!w) throw new Error("Wallet not found.");
        throw new InsufficientCreditsError(w.availableMicrocredits, input.amountMicrocredits);
      }

      await txCol.insertOne(
        {
          _id: crypto.randomUUID(),
          user_id: input.creatorUserId,
          tx_type: "capture",
          amount_microcredits: -input.amountMicrocredits,
          balance_after_microcredits: updatedWallet.balance_microcredits,
          idempotency_key: `payout_req:${id}`,
          reference_type: "payout_request",
          reference_id: id,
          metadata: { payoutMethod: input.payoutMethod, destinationLabel: input.destinationLabel },
          created_at: now,
        },
        { session: this.db.session() },
      );

      await payoutsCol.insertOne(
        {
          _id: id,
          creator_user_id: input.creatorUserId,
          amount_microcredits: input.amountMicrocredits,
          amount_cents: input.amountCents,
          currency: "usd",
          payout_method: input.payoutMethod,
          destination_label: input.destinationLabel,
          stripe_transfer_id: null,
          status: "requested",
          notes: input.notes ?? "",
          requested_at: now,
          processed_at: null,
          processed_by_user_id: null,
        },
        { session: this.db.session() },
      );
      return (await this.getPayoutById(id))!;
    });
  }

  public async getPayoutById(id: string): Promise<CreatorPayoutRecord | null> {
    const [payoutsCol, usersCol] = await Promise.all([
      this.db.col<PayoutDoc>("creator_payouts"),
      this.db.col<UserBasicDoc>("users"),
    ]);
    const r = await payoutsCol.findOne({ _id: id }, { session: this.db.session() });
    if (!r) return null;
    const u = await usersCol.findOne({ _id: r.creator_user_id }, { session: this.db.session() });
    return {
      id: r._id,
      creatorUserId: r.creator_user_id,
      creatorEmail: u?.email,
      creatorName: u?.display_name,
      amountMicrocredits: Number(r.amount_microcredits),
      amountCents: Number(r.amount_cents),
      currency: r.currency,
      payoutMethod: r.payout_method,
      destinationLabel: r.destination_label,
      stripeTransferId: r.stripe_transfer_id,
      status: r.status,
      notes: r.notes,
      requestedAt: r.requested_at,
      processedAt: r.processed_at,
      processedByUserId: r.processed_by_user_id,
    };
  }

  public async listCreatorPayouts(creatorUserId: string): Promise<CreatorPayoutRecord[]> {
    const col = await this.db.col<PayoutDoc>("creator_payouts");
    const docs = await col
      .find({ creator_user_id: creatorUserId }, { session: this.db.session() })
      .sort({ requested_at: -1 })
      .limit(100)
      .toArray();
    const out: CreatorPayoutRecord[] = [];
    for (const d of docs) {
      const p = await this.getPayoutById(d._id);
      if (p) out.push(p);
    }
    return out;
  }

  public async listAllPayouts(status?: CreatorPayoutRecord["status"]): Promise<CreatorPayoutRecord[]> {
    const col = await this.db.col<PayoutDoc>("creator_payouts");
    const filter = status ? { status } : {};
    const docs = await col
      .find(filter, { session: this.db.session() })
      .sort({ requested_at: -1 })
      .limit(200)
      .toArray();
    const out: CreatorPayoutRecord[] = [];
    for (const d of docs) {
      const p = await this.getPayoutById(d._id);
      if (p) out.push(p);
    }
    return out;
  }

  public async processPayout(input: {
    payoutId: string;
    adminUserId: string;
    status: "approved" | "paid" | "rejected";
    notes?: string;
    stripeTransferId?: string | null;
  }): Promise<CreatorPayoutRecord | null> {
    const now = new Date().toISOString();
    return this.db.transaction(async () => {
      const [payoutsCol, walletsCol, txCol] = await Promise.all([
        this.db.col<PayoutDoc>("creator_payouts"),
        this.db.col<WalletDoc>("credit_wallets"),
        this.db.col<TxDoc>("credit_transactions"),
      ]);

      const setFields: Record<string, unknown> = {
        status: input.status,
        processed_at: now,
        processed_by_user_id: input.adminUserId,
      };
      if (input.notes !== undefined) setFields.notes = input.notes;
      if (input.stripeTransferId !== undefined) setFields.stripe_transfer_id = input.stripeTransferId;

      const updated = await payoutsCol.findOneAndUpdate(
        { _id: input.payoutId, status: { $in: ["requested", "approved"] } },
        { $set: setFields },
        { returnDocument: "before", session: this.db.session() },
      );

      if (!updated) {
        const exists = await payoutsCol.findOne({ _id: input.payoutId }, { session: this.db.session() });
        if (!exists) return null;
        throw new Error(`Payout already finalized with status "${exists.status}".`);
      }

      if (input.status === "rejected") {
        const updatedWallet = await walletsCol.findOneAndUpdate(
          { _id: updated.creator_user_id },
          { $inc: { balance_microcredits: updated.amount_microcredits }, $set: { updated_at: now } },
          { returnDocument: "after", session: this.db.session() },
        );
        if (updatedWallet) {
          await txCol.insertOne(
            {
              _id: crypto.randomUUID(),
              user_id: updated.creator_user_id,
              tx_type: "refund",
              amount_microcredits: updated.amount_microcredits,
              balance_after_microcredits: updatedWallet.balance_microcredits,
              idempotency_key: `payout_refund:${updated._id}`,
              reference_type: "payout_rejected",
              reference_id: updated._id,
              metadata: { notes: input.notes ?? "" },
              created_at: now,
            },
            { session: this.db.session() },
          );
        }
      }

      return this.getPayoutById(input.payoutId);
    });
  }

  public async listSubscriptions(userId: string): Promise<SubscriptionRecord[]> {
    const [subsCol, netsCol, plansCol] = await Promise.all([
      this.db.col<SubscriptionDoc>("subscriptions"),
      this.db.col<NetworkDoc>("networks"),
      this.db.col<PricingPlanDoc>("pricing_plans"),
    ]);

    const docs = await subsCol
      .find({ user_id: userId }, { session: this.db.session() })
      .sort({ created_at: -1 })
      .toArray();

    const [nets, plans] = await Promise.all([
      netsCol.find({ _id: { $in: docs.map((d) => d.network_id) } }, { session: this.db.session() }).toArray(),
      plansCol.find({ _id: { $in: docs.map((d) => d.pricing_plan_id) } }, { session: this.db.session() }).toArray(),
    ]);
    const slugById = new Map(nets.map((n) => [n._id, n.slug]));
    const nameById = new Map(plans.map((p) => [p._id, p.name]));

    return docs.map((r) => ({
      id: r._id,
      userId: r.user_id,
      pricingPlanId: r.pricing_plan_id,
      networkId: r.network_id,
      networkSlug: slugById.get(r.network_id) ?? "",
      planName: nameById.get(r.pricing_plan_id) ?? "",
      status: r.status,
      allowanceRemaining: r.allowance_remaining,
      currentPeriodStart: r.current_period_start,
      currentPeriodEnd: r.current_period_end,
    }));
  }

  public async logExecution(input: {
    executionId: string;
    networkId: string | null;
    networkVersion: string | null;
    callerUserId: string | null;
    runtimeMode: "browser_local" | "hosted_authenticated";
    modelId: string | null;
    inputTokens: number;
    outputTokens: number;
    latencyMs: number;
    status: "success" | "error" | "budget_exceeded" | "unauthorized" | "unavailable";
    errorCode?: string | null;
    costMicrocredits: number;
  }): Promise<void> {
    const col = await this.db.col<ExecLogDoc>("execution_logs");
    await col.insertOne(
      {
        _id: input.executionId,
        network_id: input.networkId,
        network_version: input.networkVersion,
        caller_user_id: input.callerUserId,
        runtime_mode: input.runtimeMode,
        model_id: input.modelId,
        input_tokens: input.inputTokens,
        output_tokens: input.outputTokens,
        latency_ms: input.latencyMs,
        status: input.status,
        error_code: input.errorCode ?? null,
        cost_microcredits: input.costMicrocredits,
        created_at: new Date().toISOString(),
      },
      { session: this.db.session() },
    );
  }
}
