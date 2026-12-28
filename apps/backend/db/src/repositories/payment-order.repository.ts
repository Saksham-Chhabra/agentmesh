import crypto from "node:crypto";
import type { AgentMeshDatabase } from "../database.js";

export type PaymentOrderStatus = "pending" | "completed" | "expired" | "canceled";

export interface PaymentOrderRecord {
  id: string;
  userId: string;
  provider: string;
  providerSessionId: string | null;
  amountCredits: number;
  amountMicrocredits: number;
  amountCents: number;
  currency: string;
  status: PaymentOrderStatus;
  metadata: Record<string, unknown>;
  createdAt: string;
  settledAt: string | null;
}

interface PaymentOrderRow {
  id: string;
  user_id: string;
  provider: string;
  provider_session_id: string | null;
  amount_credits: number;
  amount_microcredits: number;
  amount_cents: number;
  currency: string;
  status: PaymentOrderStatus;
  metadata_json: string;
  created_at: string;
  settled_at: string | null;
}

function mapRow(row: PaymentOrderRow): PaymentOrderRecord {
  return {
    id: row.id,
    userId: row.user_id,
    provider: row.provider,
    providerSessionId: row.provider_session_id,
    amountCredits: Number(row.amount_credits),
    amountMicrocredits: Number(row.amount_microcredits),
    amountCents: Number(row.amount_cents),
    currency: row.currency,
    status: row.status,
    metadata: JSON.parse(row.metadata_json) as Record<string, unknown>,
    createdAt: row.created_at,
    settledAt: row.settled_at,
  };
}

export class PaymentOrderRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public create(input: {
    userId: string;
    provider: string;
    providerSessionId?: string | null;
    amountCredits: number;
    amountMicrocredits: number;
    amountCents: number;
    currency?: string;
    metadata?: Record<string, unknown>;
  }): PaymentOrderRecord {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const currency = (input.currency ?? "usd").toLowerCase();

    this.db.raw
      .prepare(
        `INSERT INTO payment_orders (
          id, user_id, provider, provider_session_id, amount_credits, amount_microcredits,
          amount_cents, currency, status, metadata_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
      )
      .run(
        id,
        input.userId,
        input.provider,
        input.providerSessionId ?? null,
        input.amountCredits,
        input.amountMicrocredits,
        input.amountCents,
        currency,
        JSON.stringify(input.metadata ?? {}),
        now,
      );

    return this.findById(id)!;
  }

  public setProviderSessionId(orderId: string, providerSessionId: string): void {
    this.db.raw
      .prepare("UPDATE payment_orders SET provider_session_id = ? WHERE id = ?")
      .run(providerSessionId, orderId);
  }

  public findById(id: string): PaymentOrderRecord | null {
    const row = this.db.raw.prepare("SELECT * FROM payment_orders WHERE id = ?").get<PaymentOrderRow>(id);
    return row ? mapRow(row) : null;
  }

  public findByProviderSessionId(sessionId: string): PaymentOrderRecord | null {
    const row = this.db.raw
      .prepare("SELECT * FROM payment_orders WHERE provider_session_id = ?")
      .get<PaymentOrderRow>(sessionId);
    return row ? mapRow(row) : null;
  }

  public markStatus(orderId: string, status: PaymentOrderStatus): PaymentOrderRecord | null {
    const settledAt = status === "pending" ? null : new Date().toISOString();
    this.db.raw
      .prepare("UPDATE payment_orders SET status = ?, settled_at = COALESCE(?, settled_at) WHERE id = ?")
      .run(status, settledAt, orderId);
    return this.findById(orderId);
  }

  public listByUser(userId: string, limit = 25): PaymentOrderRecord[] {
    const rows = this.db.raw
      .prepare("SELECT * FROM payment_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT ?")
      .all<PaymentOrderRow>(userId, limit);
    return rows.map(mapRow);
  }
}
