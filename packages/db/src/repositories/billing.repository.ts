import crypto from "node:crypto";
import type { WalletSummary } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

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

export class InsufficientCreditsError extends Error {
  public readonly code = "INSUFFICIENT_CREDITS";
  constructor(available: number, required: number) {
    super(`Insufficient Mesh Credits. Available: ${available} microcredits, required: ${required}.`);
    this.name = "InsufficientCreditsError";
  }
}

export class BillingRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public getWallet(userId: string): WalletSummary | null {
    const row = this.db.raw
      .prepare("SELECT * FROM credit_wallets WHERE user_id = ?")
      .get<{
        user_id: string;
        balance_microcredits: number;
        reserved_microcredits: number;
        currency: string;
        updated_at: string;
      }>(userId);
    if (!row) return null;
    const balance = Number(row.balance_microcredits);
    const reserved = Number(row.reserved_microcredits);
    return {
      balanceMicrocredits: balance,
      reservedMicrocredits: reserved,
      availableMicrocredits: Math.max(0, balance - reserved),
      currency: row.currency,
      updatedAt: row.updated_at,
    };
  }

  public listTransactions(userId: string, limit: number, offset: number): {
    items: CreditTransactionRecord[];
    total: number;
  } {
    const rows = this.db.raw
      .prepare(
        `SELECT * FROM credit_transactions
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all<{
        id: string;
        user_id: string;
        tx_type: CreditTransactionRecord["txType"];
        amount_microcredits: number;
        balance_after_microcredits: number;
        idempotency_key: string;
        reference_type: string | null;
        reference_id: string | null;
        metadata_json: string;
        created_at: string;
      }>(userId, limit, offset);
    const totalRow = this.db.raw
      .prepare("SELECT COUNT(*) AS count FROM credit_transactions WHERE user_id = ?")
      .get<{ count: number }>(userId);

    return {
      items: rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        txType: r.tx_type,
        amountMicrocredits: Number(r.amount_microcredits),
        balanceAfterMicrocredits: Number(r.balance_after_microcredits),
        idempotencyKey: r.idempotency_key,
        referenceType: r.reference_type,
        referenceId: r.reference_id,
        metadata: JSON.parse(r.metadata_json) as Record<string, unknown>,
        createdAt: r.created_at,
      })),
      total: Number(totalRow?.count ?? 0),
    };
  }

  /**
   * Idempotent wallet credit top-up — callable ONLY from backend-verified payment webhooks
   * or explicit admin adjustments. Never trust client-supplied credit amounts.
   */
  public creditTopup(input: {
    userId: string;
    amountMicrocredits: number;
    idempotencyKey: string;
    referenceType: string;
    referenceId: string;
    metadata?: Record<string, unknown>;
  }): { wallet: WalletSummary; applied: boolean } {
    if (!Number.isInteger(input.amountMicrocredits) || input.amountMicrocredits <= 0) {
      throw new Error("Top-up amount must be a positive integer in microcredits.");
    }
    const now = new Date().toISOString();

    return this.db.transaction(() => {
      const existing = this.db.raw
        .prepare("SELECT id FROM credit_transactions WHERE idempotency_key = ?")
        .get<{ id: string }>(input.idempotencyKey);
      if (existing) {
        return { wallet: this.getWallet(input.userId)!, applied: false };
      }

      const wallet = this.getWallet(input.userId);
      if (!wallet) throw new Error("Wallet not found.");
      const nextBalance = wallet.balanceMicrocredits + input.amountMicrocredits;

      this.db.raw
        .prepare("UPDATE credit_wallets SET balance_microcredits = ?, updated_at = ? WHERE user_id = ?")
        .run(nextBalance, now, input.userId);

      this.db.raw
        .prepare(
          `INSERT INTO credit_transactions
           (id, user_id, tx_type, amount_microcredits, balance_after_microcredits,
            idempotency_key, reference_type, reference_id, metadata_json, created_at)
           VALUES (?, ?, 'topup', ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          crypto.randomUUID(),
          input.userId,
          input.amountMicrocredits,
          nextBalance,
          input.idempotencyKey,
          input.referenceType,
          input.referenceId,
          JSON.stringify(input.metadata ?? {}),
          now,
        );

      return { wallet: this.getWallet(input.userId)!, applied: true };
    });
  }

  /**
   * Atomically reserves credits before hosted execution begins.
   * Prevents concurrent overspending and double-charging.
   */
  public reserveCredits(input: {
    userId: string;
    networkId: string | null;
    amountMicrocredits: number;
    ttlSeconds?: number;
    idempotencyKey: string;
  }): { reservationId: string; reservedMicrocredits: number } {
    if (!Number.isInteger(input.amountMicrocredits) || input.amountMicrocredits <= 0) {
      throw new Error("Reservation amount must be a positive integer.");
    }
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const expiresAt = new Date(now + (input.ttlSeconds ?? 300) * 1000).toISOString();
    const reservationId = crypto.randomUUID();

    return this.db.transaction(() => {
      const existingTx = this.db.raw
        .prepare("SELECT reference_id FROM credit_transactions WHERE idempotency_key = ?")
        .get<{ reference_id: string | null }>(input.idempotencyKey);
      if (existingTx?.reference_id) {
        return { reservationId: existingTx.reference_id, reservedMicrocredits: input.amountMicrocredits };
      }

      const wallet = this.getWallet(input.userId);
      if (!wallet) throw new Error("Wallet not found.");
      if (wallet.availableMicrocredits < input.amountMicrocredits) {
        throw new InsufficientCreditsError(wallet.availableMicrocredits, input.amountMicrocredits);
      }

      const nextReserved = wallet.reservedMicrocredits + input.amountMicrocredits;
      this.db.raw
        .prepare("UPDATE credit_wallets SET reserved_microcredits = ?, updated_at = ? WHERE user_id = ?")
        .run(nextReserved, nowIso, input.userId);

      this.db.raw
        .prepare(
          `INSERT INTO credit_reservations
           (id, user_id, network_id, amount_microcredits, status, expires_at, created_at)
           VALUES (?, ?, ?, ?, 'pending', ?, ?)`,
        )
        .run(reservationId, input.userId, input.networkId, input.amountMicrocredits, expiresAt, nowIso);

      this.db.raw
        .prepare(
          `INSERT INTO credit_transactions
           (id, user_id, tx_type, amount_microcredits, balance_after_microcredits,
            idempotency_key, reference_type, reference_id, metadata_json, created_at)
           VALUES (?, ?, 'reserve', ?, ?, ?, 'reservation', ?, ?, ?)`,
        )
        .run(
          crypto.randomUUID(),
          input.userId,
          -input.amountMicrocredits,
          wallet.balanceMicrocredits,
          input.idempotencyKey,
          reservationId,
          JSON.stringify({ networkId: input.networkId }),
          nowIso,
        );

      return { reservationId, reservedMicrocredits: input.amountMicrocredits };
    });
  }

  /**
   * Atomically settles a pending reservation: charges actual cost (capped at reserved),
   * releases unused hold, records provider cost separately in `token_usage_records`,
   * splits platform commission, and credits creator earnings.
   */
  public captureReservation(input: {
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
  }): { chargedMicrocredits: number; platformFeeMicrocredits: number; creatorNetMicrocredits: number } {
    const nowIso = new Date().toISOString();

    return this.db.transaction(() => {
      const resRow = this.db.raw
        .prepare("SELECT * FROM credit_reservations WHERE id = ?")
        .get<{
          id: string;
          user_id: string;
          network_id: string | null;
          amount_microcredits: number;
          status: string;
        }>(input.reservationId);

      if (!resRow) throw new Error("Credit reservation not found.");
      if (resRow.status !== "pending") {
        throw new Error(`Reservation already settled with status "${resRow.status}".`);
      }

      const reservedAmount = Number(resRow.amount_microcredits);
      const charged = Math.max(0, Math.min(reservedAmount, Math.trunc(input.actualCostMicrocredits)));
      const refundedHold = reservedAmount - charged;

      const consumerWallet = this.getWallet(resRow.user_id)!;
      const nextBalance = consumerWallet.balanceMicrocredits - charged;
      const nextReserved = Math.max(0, consumerWallet.reservedMicrocredits - reservedAmount);

      this.db.raw
        .prepare(
          "UPDATE credit_wallets SET balance_microcredits = ?, reserved_microcredits = ?, updated_at = ? WHERE user_id = ?",
        )
        .run(nextBalance, nextReserved, nowIso, resRow.user_id);

      this.db.raw
        .prepare("UPDATE credit_reservations SET status = 'captured', settled_at = ? WHERE id = ?")
        .run(nowIso, input.reservationId);

      this.db.raw
        .prepare(
          `INSERT INTO credit_transactions
           (id, user_id, tx_type, amount_microcredits, balance_after_microcredits,
            idempotency_key, reference_type, reference_id, metadata_json, created_at)
           VALUES (?, ?, 'capture', ?, ?, ?, 'execution', ?, ?, ?)`,
        )
        .run(
          crypto.randomUUID(),
          resRow.user_id,
          -charged,
          nextBalance,
          `capture:${input.executionId}`,
          input.executionId,
          JSON.stringify({ reservationId: input.reservationId, releasedHold: refundedHold }),
          nowIso,
        );

      // Record provider usage separately from Mesh Credits
      this.db.raw
        .prepare(
          `INSERT INTO token_usage_records
           (id, execution_id, provider_id, model_identifier, input_tokens, output_tokens,
            provider_cost_microusd, charged_microcredits, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          crypto.randomUUID(),
          input.executionId,
          input.providerId,
          input.modelIdentifier,
          input.inputTokens,
          input.outputTokens,
          input.providerCostMicrousd,
          charged,
          nowIso,
        );

      const safeBps = Math.max(0, Math.min(5000, Math.trunc(input.commissionBps)));
      const platformFee = Math.floor((charged * safeBps) / 10_000);
      const creatorNet = charged - platformFee;

      if (charged > 0 && input.creatorUserId && resRow.network_id && input.creatorUserId !== resRow.user_id) {
        this.db.raw
          .prepare(
            `INSERT INTO creator_earnings
             (id, creator_user_id, network_id, execution_id, gross_microcredits,
              platform_fee_microcredits, net_microcredits, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'accrued', ?)`,
          )
          .run(
            crypto.randomUUID(),
            input.creatorUserId,
            resRow.network_id,
            input.executionId,
            charged,
            platformFee,
            creatorNet,
            nowIso,
          );

        const creatorWallet = this.getWallet(input.creatorUserId);
        if (creatorWallet && creatorNet > 0) {
          const creatorNextBal = creatorWallet.balanceMicrocredits + creatorNet;
          this.db.raw
            .prepare("UPDATE credit_wallets SET balance_microcredits = ?, updated_at = ? WHERE user_id = ?")
            .run(creatorNextBal, nowIso, input.creatorUserId);

          this.db.raw
            .prepare(
              `INSERT INTO credit_transactions
               (id, user_id, tx_type, amount_microcredits, balance_after_microcredits,
                idempotency_key, reference_type, reference_id, metadata_json, created_at)
               VALUES (?, ?, 'creator_earning', ?, ?, ?, 'execution', ?, ?, ?)`,
            )
            .run(
              crypto.randomUUID(),
              input.creatorUserId,
              creatorNet,
              creatorNextBal,
              `earning:${input.executionId}`,
              input.executionId,
              JSON.stringify({ platformFeeMicrocredits: platformFee, networkId: resRow.network_id }),
              nowIso,
            );
        }
      }

      return { chargedMicrocredits: charged, platformFeeMicrocredits: platformFee, creatorNetMicrocredits: creatorNet };
    });
  }

  /** Releases a credit reservation cleanly when execution fails or a provider is unavailable. */
  public releaseReservation(reservationId: string, reason: string): boolean {
    const nowIso = new Date().toISOString();
    return this.db.transaction(() => {
      const resRow = this.db.raw
        .prepare("SELECT * FROM credit_reservations WHERE id = ?")
        .get<{ id: string; user_id: string; amount_microcredits: number; status: string }>(reservationId);
      if (!resRow || resRow.status !== "pending") return false;

      const wallet = this.getWallet(resRow.user_id);
      if (!wallet) return false;
      const amount = Number(resRow.amount_microcredits);
      const nextReserved = Math.max(0, wallet.reservedMicrocredits - amount);

      this.db.raw
        .prepare("UPDATE credit_wallets SET reserved_microcredits = ?, updated_at = ? WHERE user_id = ?")
        .run(nextReserved, nowIso, resRow.user_id);

      this.db.raw
        .prepare("UPDATE credit_reservations SET status = 'released', settled_at = ? WHERE id = ?")
        .run(nowIso, reservationId);

      this.db.raw
        .prepare(
          `INSERT INTO credit_transactions
           (id, user_id, tx_type, amount_microcredits, balance_after_microcredits,
            idempotency_key, reference_type, reference_id, metadata_json, created_at)
           VALUES (?, ?, 'refund', ?, ?, ?, 'reservation', ?, ?, ?)`,
        )
        .run(
          crypto.randomUUID(),
          resRow.user_id,
          amount,
          wallet.balanceMicrocredits,
          `release:${reservationId}`,
          reservationId,
          JSON.stringify({ reason }),
          nowIso,
        );
      return true;
    });
  }

  public listCreatorEarnings(creatorUserId: string): {
    items: CreatorEarningRecord[];
    totals: { grossMicrocredits: number; platformFeeMicrocredits: number; netMicrocredits: number };
  } {
    const rows = this.db.raw
      .prepare("SELECT * FROM creator_earnings WHERE creator_user_id = ? ORDER BY created_at DESC LIMIT 100")
      .all<{
        id: string;
        creator_user_id: string;
        network_id: string;
        execution_id: string;
        gross_microcredits: number;
        platform_fee_microcredits: number;
        net_microcredits: number;
        status: CreatorEarningRecord["status"];
        created_at: string;
      }>(creatorUserId);

    const items = rows.map((r) => ({
      id: r.id,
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

  public createPricingPlan(input: {
    networkId: string;
    name: string;
    billingMode: PricingPlanRecord["billingMode"];
    basePriceMicrocredits: number;
    per1kInputMicrocredits: number;
    per1kOutputMicrocredits: number;
    toolCallMicrocredits: number;
    monthlyAllowanceInvocations?: number | null;
  }): PricingPlanRecord {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db.raw
      .prepare(
        `INSERT INTO pricing_plans (
          id, network_id, name, billing_mode, base_price_microcredits,
          per_1k_input_microcredits, per_1k_output_microcredits, tool_call_microcredits,
          monthly_allowance_invocations, is_active, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      )
      .run(
        id,
        input.networkId,
        input.name,
        input.billingMode,
        input.basePriceMicrocredits,
        input.per1kInputMicrocredits,
        input.per1kOutputMicrocredits,
        input.toolCallMicrocredits,
        input.monthlyAllowanceInvocations ?? null,
        now,
      );
    return this.getPricingPlan(id)!;
  }

  public getPricingPlan(id: string): PricingPlanRecord | null {
    const r = this.db.raw.prepare("SELECT * FROM pricing_plans WHERE id = ?").get<{
      id: string;
      network_id: string;
      name: string;
      billing_mode: PricingPlanRecord["billingMode"];
      base_price_microcredits: number;
      per_1k_input_microcredits: number;
      per_1k_output_microcredits: number;
      tool_call_microcredits: number;
      monthly_allowance_invocations: number | null;
      is_active: number;
      created_at: string;
    }>(id);
    if (!r) return null;
    return {
      id: r.id,
      networkId: r.network_id,
      name: r.name,
      billingMode: r.billing_mode,
      basePriceMicrocredits: Number(r.base_price_microcredits),
      per1kInputMicrocredits: Number(r.per_1k_input_microcredits),
      per1kOutputMicrocredits: Number(r.per_1k_output_microcredits),
      toolCallMicrocredits: Number(r.tool_call_microcredits),
      monthlyAllowanceInvocations: r.monthly_allowance_invocations,
      isActive: r.is_active === 1,
      createdAt: r.created_at,
    };
  }

  public listPricingPlans(networkId: string): PricingPlanRecord[] {
    const rows = this.db.raw
      .prepare("SELECT id FROM pricing_plans WHERE network_id = ? AND is_active = 1 ORDER BY created_at DESC")
      .all<{ id: string }>(networkId);
    return rows.map((r) => this.getPricingPlan(r.id)!);
  }

  public listSubscriptions(userId: string): SubscriptionRecord[] {
    const rows = this.db.raw
      .prepare(
        `SELECT s.*, n.slug AS network_slug, p.name AS plan_name
         FROM subscriptions s
         INNER JOIN networks n ON n.id = s.network_id
         INNER JOIN pricing_plans p ON p.id = s.pricing_plan_id
         WHERE s.user_id = ?
         ORDER BY s.created_at DESC`,
      )
      .all<{
        id: string;
        user_id: string;
        pricing_plan_id: string;
        network_id: string;
        network_slug: string;
        plan_name: string;
        status: SubscriptionRecord["status"];
        allowance_remaining: number | null;
        current_period_start: string;
        current_period_end: string;
      }>(userId);
    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      pricingPlanId: r.pricing_plan_id,
      networkId: r.network_id,
      networkSlug: r.network_slug,
      planName: r.plan_name,
      status: r.status,
      allowanceRemaining: r.allowance_remaining,
      currentPeriodStart: r.current_period_start,
      currentPeriodEnd: r.current_period_end,
    }));
  }

  public logExecution(input: {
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
  }): void {
    this.db.raw
      .prepare(
        `INSERT INTO execution_logs (
          id, network_id, network_version, caller_user_id, runtime_mode, model_id,
          input_tokens, output_tokens, latency_ms, status, error_code, cost_microcredits, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.executionId,
        input.networkId,
        input.networkVersion,
        input.callerUserId,
        input.runtimeMode,
        input.modelId,
        input.inputTokens,
        input.outputTokens,
        input.latencyMs,
        input.status,
        input.errorCode ?? null,
        input.costMicrocredits,
        new Date().toISOString(),
      );
  }
}
