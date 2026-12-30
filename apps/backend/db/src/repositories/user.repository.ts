import crypto from "node:crypto";
import type { PublicUser, UserRole } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";
import type { WalletDoc } from "./wallet.repository.js";

interface UserDoc {
  _id: string;
  email: string;
  email_lower: string;
  display_name: string;
  role: UserRole;
  password_hash: string;
  is_active: boolean;
  email_verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserWithSecret extends PublicUser {
  passwordHash: string;
}

function mapPublicUser(doc: UserDoc): PublicUser {
  return {
    id: doc._id,
    email: doc.email,
    displayName: doc.display_name,
    role: doc.role,
    isActive: Boolean(doc.is_active),
    emailVerifiedAt: doc.email_verified_at ?? null,
    createdAt: doc.created_at,
    updatedAt: doc.updated_at,
  };
}

export class UserRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public async createWithWallet(input: {
    email: string;
    displayName: string;
    role: UserRole;
    passwordHash: string;
  }): Promise<PublicUser> {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const email = input.email.toLowerCase();

    return this.db.transaction(async () => {
      const usersCol = await this.db.col<UserDoc>("users");
      const walletsCol = await this.db.col<WalletDoc>("credit_wallets");

      await usersCol.insertOne(
        {
          _id: id,
          email,
          email_lower: email,
          display_name: input.displayName,
          role: input.role,
          password_hash: input.passwordHash,
          is_active: true,
          email_verified_at: null,
          created_at: now,
          updated_at: now,
        },
        { session: this.db.session() },
      );

      await walletsCol.insertOne(
        {
          _id: id,
          balance_microcredits: 0,
          reserved_microcredits: 0,
          currency: "MESH",
          updated_at: now,
        },
        { session: this.db.session() },
      );

      return {
        id,
        email,
        displayName: input.displayName,
        role: input.role,
        isActive: true,
        emailVerifiedAt: null,
        createdAt: now,
        updatedAt: now,
      };
    });
  }

  public async findByEmailWithSecret(email: string): Promise<UserWithSecret | null> {
    const col = await this.db.col<UserDoc>("users");
    const doc = await col.findOne(
      { email_lower: email.trim().toLowerCase() },
      { session: this.db.session() },
    );
    if (!doc) return null;
    return {
      ...mapPublicUser(doc),
      passwordHash: doc.password_hash,
    };
  }

  public async findById(id: string): Promise<PublicUser | null> {
    const col = await this.db.col<UserDoc>("users");
    const doc = await col.findOne({ _id: id }, { session: this.db.session() });
    return doc ? mapPublicUser(doc) : null;
  }

  public async list(limit: number, offset: number): Promise<{ items: PublicUser[]; total: number }> {
    const col = await this.db.col<UserDoc>("users");
    const [docs, total] = await Promise.all([
      col
        .find({}, { session: this.db.session() })
        .sort({ created_at: -1 })
        .skip(offset)
        .limit(limit)
        .toArray(),
      col.countDocuments({}, { session: this.db.session() }),
    ]);
    return {
      items: docs.map(mapPublicUser),
      total,
    };
  }

  public async updateRole(userId: string, role: UserRole): Promise<PublicUser | null> {
    const col = await this.db.col<UserDoc>("users");
    const doc = await col.findOneAndUpdate(
      { _id: userId },
      { $set: { role, updated_at: new Date().toISOString() } },
      { returnDocument: "after", session: this.db.session() },
    );
    return doc ? mapPublicUser(doc) : null;
  }

  public async markEmailVerified(userId: string): Promise<PublicUser | null> {
    const col = await this.db.col<UserDoc>("users");
    const now = new Date().toISOString();
    const existing = await col.findOne({ _id: userId }, { session: this.db.session() });
    if (!existing) return null;
    if (existing.email_verified_at) return mapPublicUser(existing);

    const doc = await col.findOneAndUpdate(
      { _id: userId },
      { $set: { email_verified_at: now, updated_at: now } },
      { returnDocument: "after", session: this.db.session() },
    );
    return doc ? mapPublicUser(doc) : null;
  }

  public async updatePasswordHash(userId: string, passwordHash: string): Promise<boolean> {
    const col = await this.db.col<UserDoc>("users");
    const res = await col.updateOne(
      { _id: userId },
      { $set: { password_hash: passwordHash, updated_at: new Date().toISOString() } },
      { session: this.db.session() },
    );
    return res.matchedCount > 0;
  }
}
