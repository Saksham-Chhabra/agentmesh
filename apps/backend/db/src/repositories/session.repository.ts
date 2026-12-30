import crypto from "node:crypto";
import type { SessionInfo, UserRole } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

interface SessionDoc {
  _id: string;
  user_id: string;
  token_hash: string;
  user_agent: string | null;
  ip_address: string | null;
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
}

interface UserDocMinimal {
  _id: string;
  email: string;
  display_name: string;
  role: UserRole;
  is_active: boolean;
}

export interface ValidatedSession {
  sessionId: string;
  userId: string;
  email: string;
  displayName: string;
  role: UserRole;
  expiresAt: string;
}

export class SessionRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public async create(input: {
    userId: string;
    tokenHash: string;
    ttlHours: number;
    userAgent: string | null;
    ipAddress: string | null;
  }): Promise<{ id: string; expiresAt: string }> {
    const id = crypto.randomUUID();
    const now = Date.now();
    const createdAt = new Date(now).toISOString();
    const expiresAt = new Date(now + input.ttlHours * 3600_000).toISOString();

    const col = await this.db.col<SessionDoc>("sessions");
    await col.insertOne(
      {
        _id: id,
        user_id: input.userId,
        token_hash: input.tokenHash,
        user_agent: input.userAgent,
        ip_address: input.ipAddress,
        expires_at: expiresAt,
        revoked_at: null,
        created_at: createdAt,
      },
      { session: this.db.session() },
    );

    return { id, expiresAt };
  }

  public async findActiveByTokenHash(tokenHash: string): Promise<ValidatedSession | null> {
    const sessionsCol = await this.db.col<SessionDoc>("sessions");
    const sess = await sessionsCol.findOne(
      { token_hash: tokenHash },
      { session: this.db.session() },
    );
    if (!sess || sess.revoked_at !== null || Date.parse(sess.expires_at) <= Date.now()) {
      return null;
    }

    const usersCol = await this.db.col<UserDocMinimal>("users");
    const user = await usersCol.findOne({ _id: sess.user_id }, { session: this.db.session() });
    if (!user || !user.is_active) return null;

    return {
      sessionId: sess._id,
      userId: user._id,
      email: user.email,
      displayName: user.display_name,
      role: user.role,
      expiresAt: sess.expires_at,
    };
  }

  public async listActiveByUser(userId: string, currentSessionId: string): Promise<SessionInfo[]> {
    const nowIso = new Date().toISOString();
    const col = await this.db.col<SessionDoc>("sessions");
    const docs = await col
      .find(
        { user_id: userId, revoked_at: null, expires_at: { $gt: nowIso } },
        { session: this.db.session() },
      )
      .sort({ created_at: -1 })
      .toArray();

    return docs.map((doc) => ({
      id: doc._id,
      userAgent: doc.user_agent,
      ipAddress: doc.ip_address,
      createdAt: doc.created_at,
      expiresAt: doc.expires_at,
      isCurrent: doc._id === currentSessionId,
    }));
  }

  public async revokeByIdForUser(sessionId: string, userId: string): Promise<boolean> {
    const col = await this.db.col<SessionDoc>("sessions");
    const res = await col.updateOne(
      { _id: sessionId, user_id: userId, revoked_at: null },
      { $set: { revoked_at: new Date().toISOString() } },
      { session: this.db.session() },
    );
    return res.modifiedCount > 0;
  }

  public async revokeAllForUser(userId: string): Promise<number> {
    const col = await this.db.col<SessionDoc>("sessions");
    const res = await col.updateMany(
      { user_id: userId, revoked_at: null },
      { $set: { revoked_at: new Date().toISOString() } },
      { session: this.db.session() },
    );
    return res.modifiedCount;
  }
}
