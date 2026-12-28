import crypto from "node:crypto";
import type { PublicUser, UserRole } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

interface UserRow {
  id: string;
  email: string;
  display_name: string;
  role: UserRole;
  password_hash: string;
  is_active: number;
  email_verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserWithSecret extends PublicUser {
  passwordHash: string;
}

function mapPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    isActive: row.is_active === 1,
    emailVerifiedAt: row.email_verified_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class UserRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public createWithWallet(input: {
    email: string;
    displayName: string;
    role: UserRole;
    passwordHash: string;
  }): PublicUser {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();

    return this.db.transaction(() => {
      this.db.raw
        .prepare(
          `INSERT INTO users (id, email, display_name, role, password_hash, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
        )
        .run(id, input.email.toLowerCase(), input.displayName, input.role, input.passwordHash, now, now);

      this.db.raw
        .prepare(
          `INSERT INTO credit_wallets (user_id, balance_microcredits, reserved_microcredits, currency, updated_at)
           VALUES (?, 0, 0, 'MESH', ?)`,
        )
        .run(id, now);

      return {
        id,
        email: input.email.toLowerCase(),
        displayName: input.displayName,
        role: input.role,
        isActive: true,
        emailVerifiedAt: null,
        createdAt: now,
        updatedAt: now,
      };
    });
  }

  public findByEmailWithSecret(email: string): UserWithSecret | null {
    const row = this.db.raw
      .prepare("SELECT * FROM users WHERE email = ?")
      .get<UserRow>(email.trim().toLowerCase());
    if (!row) return null;
    return {
      ...mapPublicUser(row),
      passwordHash: row.password_hash,
    };
  }

  public findById(id: string): PublicUser | null {
    const row = this.db.raw.prepare("SELECT * FROM users WHERE id = ?").get<UserRow>(id);
    return row ? mapPublicUser(row) : null;
  }

  public list(limit: number, offset: number): { items: PublicUser[]; total: number } {
    const rows = this.db.raw
      .prepare("SELECT * FROM users ORDER BY created_at DESC LIMIT ? OFFSET ?")
      .all<UserRow>(limit, offset);
    const totalRow = this.db.raw.prepare("SELECT COUNT(*) AS count FROM users").get<{ count: number }>();
    return {
      items: rows.map(mapPublicUser),
      total: Number(totalRow?.count ?? 0),
    };
  }

  public updateRole(userId: string, role: UserRole): PublicUser | null {
    const now = new Date().toISOString();
    const res = this.db.raw
      .prepare("UPDATE users SET role = ?, updated_at = ? WHERE id = ?")
      .run(role, now, userId);
    if (Number(res.changes) === 0) return null;
    return this.findById(userId);
  }

  public markEmailVerified(userId: string): PublicUser | null {
    const now = new Date().toISOString();
    const res = this.db.raw
      .prepare("UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?")
      .run(now, now, userId);
    if (Number(res.changes) === 0) return null;
    return this.findById(userId);
  }

  public updatePasswordHash(userId: string, passwordHash: string): boolean {
    const now = new Date().toISOString();
    const res = this.db.raw
      .prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?")
      .run(passwordHash, now, userId);
    return Number(res.changes) > 0;
  }
}
