import crypto from "node:crypto";
import type { UserRole } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

export interface ApiKeyMetadata {
  id: string;
  label: string;
  keyPrefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export class ApiKeyRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public create(input: {
    userId: string;
    label: string;
    scopes?: string[];
  }): { apiKey: ApiKeyMetadata; rawKey: string } {
    const id = crypto.randomUUID();
    const rawKey = `am_live_${crypto.randomBytes(24).toString("base64url")}`;
    const keyPrefix = rawKey.slice(0, 14);
    const keyHash = crypto.createHash("sha256").update(rawKey, "utf8").digest("hex");
    const scopes = input.scopes ?? ["execute", "read"];
    const now = new Date().toISOString();

    this.db.raw
      .prepare(
        `INSERT INTO user_api_keys (id, user_id, label, key_prefix, key_hash, scopes_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.userId, input.label, keyPrefix, keyHash, JSON.stringify(scopes), now);

    return {
      rawKey,
      apiKey: {
        id,
        label: input.label,
        keyPrefix,
        scopes,
        lastUsedAt: null,
        revokedAt: null,
        createdAt: now,
      },
    };
  }

  public listByUser(userId: string): ApiKeyMetadata[] {
    const rows = this.db.raw
      .prepare(
        `SELECT id, label, key_prefix, scopes_json, last_used_at, revoked_at, created_at
         FROM user_api_keys
         WHERE user_id = ?
         ORDER BY created_at DESC`,
      )
      .all<{
        id: string;
        label: string;
        key_prefix: string;
        scopes_json: string;
        last_used_at: string | null;
        revoked_at: string | null;
        created_at: string;
      }>(userId);
    return rows.map((r) => ({
      id: r.id,
      label: r.label,
      keyPrefix: r.key_prefix,
      scopes: JSON.parse(r.scopes_json) as string[],
      lastUsedAt: r.last_used_at,
      revokedAt: r.revoked_at,
      createdAt: r.created_at,
    }));
  }

  public revoke(id: string, userId: string): boolean {
    const now = new Date().toISOString();
    const res = this.db.raw
      .prepare("UPDATE user_api_keys SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL")
      .run(now, id, userId);
    return Number(res.changes) > 0;
  }

  public findActiveByHash(keyHash: string): {
    apiKeyId: string;
    userId: string;
    email: string;
    displayName: string;
    role: UserRole;
    scopes: string[];
  } | null {
    const row = this.db.raw
      .prepare(
        `SELECT k.id AS api_key_id, k.user_id, k.scopes_json, k.revoked_at,
                u.email, u.display_name, u.role, u.is_active
         FROM user_api_keys k
         INNER JOIN users u ON u.id = k.user_id
         WHERE k.key_hash = ?`,
      )
      .get<{
        api_key_id: string;
        user_id: string;
        scopes_json: string;
        revoked_at: string | null;
        email: string;
        display_name: string;
        role: UserRole;
        is_active: number;
      }>(keyHash);
    if (!row || row.revoked_at !== null || row.is_active !== 1) return null;

    this.db.raw
      .prepare("UPDATE user_api_keys SET last_used_at = ? WHERE id = ?")
      .run(new Date().toISOString(), row.api_key_id);

    return {
      apiKeyId: row.api_key_id,
      userId: row.user_id,
      email: row.email,
      displayName: row.display_name,
      role: row.role,
      scopes: JSON.parse(row.scopes_json) as string[],
    };
  }
}
