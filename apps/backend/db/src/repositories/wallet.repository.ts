import type { WalletSummary } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

interface WalletRow {
  user_id: string;
  balance_microcredits: number;
  reserved_microcredits: number;
  currency: string;
  updated_at: string;
}

export class WalletRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public findByUserId(userId: string): WalletSummary | null {
    const row = this.db.raw
      .prepare("SELECT * FROM credit_wallets WHERE user_id = ?")
      .get<WalletRow>(userId);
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
}
