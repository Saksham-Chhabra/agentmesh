import type { CreatorProfile, CreatorProfileInput } from "@agentmesh/shared";
import type { AgentMeshDatabase } from "../database.js";

interface ProfileDoc {
  _id: string; // user_id
  handle: string;
  handle_lower: string;
  bio: string;
  website_url: string | null;
  avatar_url: string | null;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
}

function mapProfile(doc: ProfileDoc): CreatorProfile {
  return {
    userId: doc._id,
    handle: doc.handle,
    bio: doc.bio,
    websiteUrl: doc.website_url,
    avatarUrl: doc.avatar_url,
    isVerified: Boolean(doc.is_verified),
    createdAt: doc.created_at,
    updatedAt: doc.updated_at,
  };
}

export class CreatorProfileRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public async findByUserId(userId: string): Promise<CreatorProfile | null> {
    const col = await this.db.col<ProfileDoc>("creator_profiles");
    const doc = await col.findOne({ _id: userId }, { session: this.db.session() });
    return doc ? mapProfile(doc) : null;
  }

  public async findByHandle(handle: string): Promise<CreatorProfile | null> {
    const col = await this.db.col<ProfileDoc>("creator_profiles");
    const doc = await col.findOne(
      { handle_lower: handle.trim().toLowerCase() },
      { session: this.db.session() },
    );
    return doc ? mapProfile(doc) : null;
  }

  public async upsert(userId: string, input: CreatorProfileInput): Promise<CreatorProfile> {
    const col = await this.db.col<ProfileDoc>("creator_profiles");
    const now = new Date().toISOString();
    const doc = await col.findOneAndUpdate(
      { _id: userId },
      {
        $set: {
          handle: input.handle,
          handle_lower: input.handle.trim().toLowerCase(),
          bio: input.bio,
          website_url: input.websiteUrl ?? null,
          avatar_url: input.avatarUrl ?? null,
          updated_at: now,
        },
        $setOnInsert: {
          is_verified: false,
          created_at: now,
        },
      },
      { upsert: true, returnDocument: "after", session: this.db.session() },
    );
    return mapProfile(doc!);
  }
}
