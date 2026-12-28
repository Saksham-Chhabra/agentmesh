import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, "../migrations");

export class AgentMeshDatabase {
  public readonly raw: DatabaseSync;
  public readonly dbPath: string;
  private closed = false;

  constructor(dbPath = ":memory:") {
    this.dbPath = dbPath;
    if (dbPath !== ":memory:") {
      fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
    }
    this.raw = new DatabaseSync(dbPath);
    this.raw.exec("PRAGMA foreign_keys = ON;");
    this.raw.exec("PRAGMA busy_timeout = 5000;");
    if (dbPath !== ":memory:") {
      this.raw.exec("PRAGMA journal_mode = WAL;");
    }
  }

  public migrate(): string[] {
    this.raw.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      );
    `);

    const appliedRows = this.raw
      .prepare("SELECT id FROM schema_migrations ORDER BY id ASC")
      .all<{ id: string }>();
    const applied = new Set(appliedRows.map((row) => row.id));

    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((name) => name.endsWith(".sql"))
      .sort();

    const newlyApplied: string[] = [];
    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      this.transaction(() => {
        this.raw.exec(sql);
        this.raw
          .prepare("INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)")
          .run(file, new Date().toISOString());
      });
      newlyApplied.push(file);
    }
    return newlyApplied;
  }

  public transaction<T>(fn: () => T): T {
    this.raw.exec("BEGIN IMMEDIATE;");
    try {
      const result = fn();
      this.raw.exec("COMMIT;");
      return result;
    } catch (err) {
      this.raw.exec("ROLLBACK;");
      throw err;
    }
  }

  public ping(): boolean {
    const row = this.raw.prepare("SELECT 1 AS ok").get<{ ok: number }>();
    return row?.ok === 1;
  }

  public close(): void {
    if (!this.closed) {
      this.closed = true;
      this.raw.close();
    }
  }
}
