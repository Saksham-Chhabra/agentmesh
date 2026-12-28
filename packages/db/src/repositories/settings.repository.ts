import type { AgentMeshDatabase } from "../database.js";

export class PlatformSettingsRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public getAll(): Record<string, unknown> {
    const rows = this.db.raw
      .prepare("SELECT key, value_json FROM platform_settings")
      .all<{ key: string; value_json: string }>();
    const out: Record<string, unknown> = {};
    for (const row of rows) {
      out[row.key] = JSON.parse(row.value_json);
    }
    return out;
  }

  public set(key: string, value: unknown, updatedByUserId: string): void {
    const now = new Date().toISOString();
    this.db.raw
      .prepare(
        `INSERT INTO platform_settings (key, value_json, updated_by_user_id, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           value_json = excluded.value_json,
           updated_by_user_id = excluded.updated_by_user_id,
           updated_at = excluded.updated_at`,
      )
      .run(key, JSON.stringify(value), updatedByUserId, now);
  }
}
