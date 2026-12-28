import crypto from "node:crypto";
import type { SessionInfo, UserRole } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

interface ActiveSessionJoinRow {
  session_id: string;
  user_id: string;
  email: string;
  display_name: string;
  role: UserRole;
  is_active: number;
  expires_at: string;
  revoked_at: string | null;
}

interface SessionRow {
  id: string;
  user_agent: string | null;
  ip_address: string | null;
  created_at: string;
  expires_at: string;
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

  public create(input: {
    userId: string;
    tokenHash: string;
    ttlHours: number;
    userAgent: string | null;
    ipAddress: string | null;
  }): { id: string; expiresAt: string } {
    const id = crypto.randomUUID();
    const now = Date.now();
    const createdAt = new Date(now).toISOString();
    const expiresAt = new Date(now + input.ttlHours * 3600_000).toISOString();

    this.db.raw
      .prepare(
        `INSERT INTO sessions (id, user_id, token_hash, user_agent, ip_address, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.userId, input.tokenHash, input.userAgent, input.ipAddress, expiresAt, createdAt);

    return { id, expiresAt };
  }

  public findActiveByTokenHash(tokenHash: string): ValidatedSession | null {
    const row = this.db.raw
      .prepare(
        `SELECT s.id AS session_id, s.user_id, s.expires_at, s.revoked_at,
                u.email, u.display_name, u.role, u.is_active
         FROM sessions s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`,
      )
      .get<ActiveSessionJoinRow>(tokenHash);

    if (!row) return null;
    if (row.revoked_at !== null) return null;
    if (row.is_active !== 1) return null;
    if (Date.parse(row.expires_at) <= Date.now()) return null;

    return {
      sessionId: row.session_id,
      userId: row.user_id,
      email: row.email,
      displayName: row.display_name,
      role: row.role,
      expiresAt: row.expires_at,
    };
  }

  public listActiveByUser(userId: string, currentSessionId: string): SessionInfo[] {
    const nowIso = new Date().toISOString();
    const rows = this.db.raw
      .prepare(
        `SELECT id, user_agent, ip_address, created_at, expires_at
         FROM sessions
         WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
         ORDER BY created_at DESC`,
      )
      .all<SessionRow>(userId, nowIso);

    return rows.map((row) => ({
      id: row.id,
      userAgent: row.user_agent,
      ipAddress: row.ip_address,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      isCurrent: row.id === currentSessionId,
    }));
  }

  public revokeByIdForUser(sessionId: string, userId: string): boolean {
    const nowIso = new Date().toISOString();
    const res = this.db.raw
      .prepare("UPDATE sessions SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL")
      .run(nowIso, sessionId, userId);
    return Number(res.changes) > 0;
  }

  public revokeAllForUser(userId: string): number {
    const nowIso = new Date().toISOString();
    const res = this.db.raw
      .prepare("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL")
      .run(nowIso, userId);
    return Number(res.changes);
  }
}
