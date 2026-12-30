import type { AgentMeshDatabase } from "../database.js";

interface SettingDoc {
  _id: string;
  value: unknown;
  updated_by_user_id: string | null;
  updated_at: string;
}

export class PlatformSettingsRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public async getAll(): Promise<Record<string, unknown>> {
    const col = await this.db.col<SettingDoc>("platform_settings");
    const docs = await col.find({}, { session: this.db.session() }).toArray();
    const out: Record<string, unknown> = {};
    for (const doc of docs) {
      out[doc._id] = doc.value;
    }
    return out;
  }

  public async set(key: string, value: unknown, updatedByUserId: string): Promise<void> {
    const col = await this.db.col<SettingDoc>("platform_settings");
    await col.updateOne(
      { _id: key },
      {
        $set: {
          value,
          updated_by_user_id: updatedByUserId,
          updated_at: new Date().toISOString(),
        },
      },
      { upsert: true, session: this.db.session() },
    );
  }
}
