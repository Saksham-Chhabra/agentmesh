import type { CreatorProfile, CreatorProfileInput } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

interface ProfileRow {
  user_id: string;
  handle: string;
  bio: string;
  website_url: string | null;
  avatar_url: string | null;
  is_verified: number;
  created_at: string;
  updated_at: string;
}

function mapProfile(row: ProfileRow): CreatorProfile {
  return {
    userId: row.user_id,
    handle: row.handle,
    bio: row.bio,
    websiteUrl: row.website_url,
    avatarUrl: row.avatar_url,
    isVerified: row.is_verified === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class CreatorProfileRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public findByUserId(userId: string): CreatorProfile | null {
    const row = this.db.raw
      .prepare("SELECT * FROM creator_profiles WHERE user_id = ?")
      .get<ProfileRow>(userId);
    return row ? mapProfile(row) : null;
  }

  public findByHandle(handle: string): CreatorProfile | null {
    const row = this.db.raw
      .prepare("SELECT * FROM creator_profiles WHERE handle = ?")
      .get<ProfileRow>(handle.trim().toLowerCase());
    return row ? mapProfile(row) : null;
  }

  public upsert(userId: string, input: CreatorProfileInput): CreatorProfile {
    const now = new Date().toISOString();
    const existing = this.findByUserId(userId);
    if (existing) {
      this.db.raw
        .prepare(
          `UPDATE creator_profiles
           SET handle = ?, bio = ?, website_url = ?, avatar_url = ?, updated_at = ?
           WHERE user_id = ?`,
        )
        .run(input.handle, input.bio, input.websiteUrl ?? null, input.avatarUrl ?? null, now, userId);
    } else {
      this.db.raw
        .prepare(
          `INSERT INTO creator_profiles (user_id, handle, bio, website_url, avatar_url, is_verified, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
        )
        .run(userId, input.handle, input.bio, input.websiteUrl ?? null, input.avatarUrl ?? null, now, now);
    }
    return this.findByUserId(userId)!;
  }
}
