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

interface ApiKeyDoc {
  _id: string;
  user_id: string;
  label: string;
  key_prefix: string;
  key_hash: string;
  scopes: string[];
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

interface UserMinimalDoc {
  _id: string;
  email: string;
  display_name: string;
  role: UserRole;
  is_active: boolean;
}

export class ApiKeyRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public async create(input: {
    userId: string;
    label: string;
    scopes?: string[];
  }): Promise<{ apiKey: ApiKeyMetadata; rawKey: string }> {
    const id = crypto.randomUUID();
    const rawKey = `am_live_${crypto.randomBytes(24).toString("base64url")}`;
    const keyPrefix = rawKey.slice(0, 14);
    const keyHash = crypto.createHash("sha256").update(rawKey, "utf8").digest("hex");
    const scopes = input.scopes ?? ["execute", "read"];
    const now = new Date().toISOString();

    const col = await this.db.col<ApiKeyDoc>("user_api_keys");
    await col.insertOne(
      {
        _id: id,
        user_id: input.userId,
        label: input.label,
        key_prefix: keyPrefix,
        key_hash: keyHash,
        scopes,
        last_used_at: null,
        revoked_at: null,
        created_at: now,
      },
      { session: this.db.session() },
    );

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

  public async listByUser(userId: string): Promise<ApiKeyMetadata[]> {
    const col = await this.db.col<ApiKeyDoc>("user_api_keys");
    const docs = await col
      .find({ user_id: userId }, { session: this.db.session() })
      .sort({ created_at: -1 })
      .toArray();
    return docs.map((d) => ({
      id: d._id,
      label: d.label,
      keyPrefix: d.key_prefix,
      scopes: d.scopes ?? [],
      lastUsedAt: d.last_used_at,
      revokedAt: d.revoked_at,
      createdAt: d.created_at,
    }));
  }

  public async revoke(id: string, userId: string): Promise<boolean> {
    const col = await this.db.col<ApiKeyDoc>("user_api_keys");
    const res = await col.updateOne(
      { _id: id, user_id: userId, revoked_at: null },
      { $set: { revoked_at: new Date().toISOString() } },
      { session: this.db.session() },
    );
    return res.modifiedCount > 0;
  }

  public async findActiveByHash(keyHash: string): Promise<{
    apiKeyId: string;
    userId: string;
    email: string;
    displayName: string;
    role: UserRole;
    scopes: string[];
  } | null> {
    const keysCol = await this.db.col<ApiKeyDoc>("user_api_keys");
    const key = await keysCol.findOne({ key_hash: keyHash }, { session: this.db.session() });
    if (!key || key.revoked_at !== null) return null;

    const usersCol = await this.db.col<UserMinimalDoc>("users");
    const user = await usersCol.findOne({ _id: key.user_id }, { session: this.db.session() });
    if (!user || !user.is_active) return null;

    await keysCol.updateOne(
      { _id: key._id },
      { $set: { last_used_at: new Date().toISOString() } },
      { session: this.db.session() },
    );

    return {
      apiKeyId: key._id,
      userId: user._id,
      email: user.email,
      displayName: user.display_name,
      role: user.role,
      scopes: key.scopes ?? [],
    };
  }
}
