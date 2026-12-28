import crypto from "node:crypto";
import type { AgentMeshDatabase } from "../database.js";

export type AuthTokenPurpose = "email_verify" | "password_reset";

export interface AuthTokenRecord {
  id: string;
  userId: string;
  purpose: AuthTokenPurpose;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

export class AuthTokenRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public create(input: {
    userId: string;
    purpose: AuthTokenPurpose;
    tokenHash: string;
    ttlMinutes: number;
  }): AuthTokenRecord {
    const id = crypto.randomUUID();
    const now = Date.now();
    const createdAt = new Date(now).toISOString();
    const expiresAt = new Date(now + input.ttlMinutes * 60_000).toISOString();

    return this.db.transaction(() => {
      // Invalidate any previously unused tokens of the same purpose for this user.
      this.db.raw
        .prepare(
          `UPDATE auth_tokens
           SET used_at = ?
           WHERE user_id = ? AND purpose = ? AND used_at IS NULL`,
        )
        .run(createdAt, input.userId, input.purpose);

      this.db.raw
        .prepare(
          `INSERT INTO auth_tokens (id, user_id, purpose, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(id, input.userId, input.purpose, input.tokenHash, expiresAt, createdAt);

      return {
        id,
        userId: input.userId,
        purpose: input.purpose,
        expiresAt,
        usedAt: null,
        createdAt,
      };
    });
  }

  public consumeValid(tokenHash: string, purpose: AuthTokenPurpose): AuthTokenRecord | null {
    const nowIso = new Date().toISOString();
    return this.db.transaction(() => {
      const row = this.db.raw
        .prepare(
          `SELECT id, user_id, purpose, expires_at, used_at, created_at
           FROM auth_tokens
           WHERE token_hash = ? AND purpose = ?`,
        )
        .get<{
          id: string;
          user_id: string;
          purpose: AuthTokenPurpose;
          expires_at: string;
          used_at: string | null;
          created_at: string;
        }>(tokenHash, purpose);

      if (!row) return null;
      if (row.used_at !== null) return null;
      if (Date.parse(row.expires_at) <= Date.now()) return null;

      this.db.raw
        .prepare("UPDATE auth_tokens SET used_at = ? WHERE id = ?")
        .run(nowIso, row.id);

      return {
        id: row.id,
        userId: row.user_id,
        purpose: row.purpose,
        expiresAt: row.expires_at,
        usedAt: nowIso,
        createdAt: row.created_at,
      };
    });
  }
}
