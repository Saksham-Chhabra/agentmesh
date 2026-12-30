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

interface AuthTokenDoc {
  _id: string;
  user_id: string;
  purpose: AuthTokenPurpose;
  token_hash: string;
  expires_at: string;
  used_at: string | null;
  created_at: string;
}

export class AuthTokenRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public async create(input: {
    userId: string;
    purpose: AuthTokenPurpose;
    tokenHash: string;
    ttlMinutes: number;
  }): Promise<AuthTokenRecord> {
    const id = crypto.randomUUID();
    const now = Date.now();
    const createdAt = new Date(now).toISOString();
    const expiresAt = new Date(now + input.ttlMinutes * 60_000).toISOString();

    return this.db.transaction(async () => {
      const col = await this.db.col<AuthTokenDoc>("auth_tokens");
      await col.updateMany(
        { user_id: input.userId, purpose: input.purpose, used_at: null },
        { $set: { used_at: createdAt } },
        { session: this.db.session() },
      );
      await col.insertOne(
        {
          _id: id,
          user_id: input.userId,
          purpose: input.purpose,
          token_hash: input.tokenHash,
          expires_at: expiresAt,
          used_at: null,
          created_at: createdAt,
        },
        { session: this.db.session() },
      );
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

  public async consumeValid(tokenHash: string, purpose: AuthTokenPurpose): Promise<AuthTokenRecord | null> {
    const nowIso = new Date().toISOString();
    const col = await this.db.col<AuthTokenDoc>("auth_tokens");
    const doc = await col.findOneAndUpdate(
      {
        token_hash: tokenHash,
        purpose,
        used_at: null,
        expires_at: { $gt: nowIso },
      },
      { $set: { used_at: nowIso } },
      { returnDocument: "after", session: this.db.session() },
    );
    if (!doc) return null;
    return {
      id: doc._id,
      userId: doc.user_id,
      purpose: doc.purpose,
      expiresAt: doc.expires_at,
      usedAt: doc.used_at,
      createdAt: doc.created_at,
    };
  }
}
