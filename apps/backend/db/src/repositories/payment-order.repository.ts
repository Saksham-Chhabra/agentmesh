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

interface PaymentOrderDoc {
  _id: string;
  user_id: string;
  provider: string;
  provider_session_id?: string | null;
  amount_credits: number;
  amount_microcredits: number;
  amount_cents: number;
  currency: string;
  status: PaymentOrderStatus;
  metadata: Record<string, unknown>;
  created_at: string;
  settled_at: string | null;
}

function mapDoc(doc: PaymentOrderDoc): PaymentOrderRecord {
  return {
    id: doc._id,
    userId: doc.user_id,
    provider: doc.provider,
    providerSessionId: doc.provider_session_id ?? null,
    amountCredits: Number(doc.amount_credits),
    amountMicrocredits: Number(doc.amount_microcredits),
    amountCents: Number(doc.amount_cents),
    currency: doc.currency,
    status: doc.status,
    metadata: doc.metadata ?? {},
    createdAt: doc.created_at,
    settledAt: doc.settled_at,
  };
}

export class PaymentOrderRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public async create(input: {
    userId: string;
    provider: string;
    providerSessionId?: string | null;
    amountCredits: number;
    amountMicrocredits: number;
    amountCents: number;
    currency?: string;
    metadata?: Record<string, unknown>;
  }): Promise<PaymentOrderRecord> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const doc: PaymentOrderDoc = {
      _id: id,
      user_id: input.userId,
      provider: input.provider,
      ...(input.providerSessionId ? { provider_session_id: input.providerSessionId } : {}),
      amount_credits: input.amountCredits,
      amount_microcredits: input.amountMicrocredits,
      amount_cents: input.amountCents,
      currency: (input.currency ?? "usd").toLowerCase(),
      status: "pending",
      metadata: input.metadata ?? {},
      created_at: now,
      settled_at: null,
    };
    const col = await this.db.col<PaymentOrderDoc>("payment_orders");
    await col.insertOne(doc, { session: this.db.session() });
    return mapDoc(doc);
  }

  public async setProviderSessionId(orderId: string, providerSessionId: string): Promise<void> {
    const col = await this.db.col<PaymentOrderDoc>("payment_orders");
    await col.updateOne(
      { _id: orderId },
      { $set: { provider_session_id: providerSessionId } },
      { session: this.db.session() },
    );
  }

  public async findById(id: string): Promise<PaymentOrderRecord | null> {
    const col = await this.db.col<PaymentOrderDoc>("payment_orders");
    const doc = await col.findOne({ _id: id }, { session: this.db.session() });
    return doc ? mapDoc(doc) : null;
  }

  public async findByProviderSessionId(sessionId: string): Promise<PaymentOrderRecord | null> {
    const col = await this.db.col<PaymentOrderDoc>("payment_orders");
    const doc = await col.findOne({ provider_session_id: sessionId }, { session: this.db.session() });
    return doc ? mapDoc(doc) : null;
  }

  public async markStatus(orderId: string, status: PaymentOrderStatus): Promise<PaymentOrderRecord | null> {
    const col = await this.db.col<PaymentOrderDoc>("payment_orders");
    const update: Record<string, unknown> = { status };
    if (status !== "pending") {
      update.settled_at = new Date().toISOString();
    }
    const doc = await col.findOneAndUpdate(
      { _id: orderId },
      { $set: update },
      { returnDocument: "after", session: this.db.session() },
    );
    return doc ? mapDoc(doc) : null;
  }

  public async listByUser(userId: string, limit = 25): Promise<PaymentOrderRecord[]> {
    const col = await this.db.col<PaymentOrderDoc>("payment_orders");
    const docs = await col
      .find({ user_id: userId }, { session: this.db.session() })
      .sort({ created_at: -1 })
      .limit(limit)
      .toArray();
    return docs.map(mapDoc);
  }
}
