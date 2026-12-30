import type { WalletSummary } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

export interface WalletDoc {
  _id: string; // user_id
  balance_microcredits: number;
  reserved_microcredits: number;
  currency: string;
  updated_at: string;
}

export class WalletRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public async findByUserId(userId: string): Promise<WalletSummary | null> {
    const col = await this.db.col<WalletDoc>("credit_wallets");
    const doc = await col.findOne({ _id: userId }, { session: this.db.session() });
    if (!doc) return null;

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
}
