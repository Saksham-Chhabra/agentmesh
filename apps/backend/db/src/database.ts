import { AsyncLocalStorage } from "node:async_hooks";
import {
  MongoClient,
  type ClientSession,
  type Collection,
  type Db,
  type Document,
} from "mongodb";

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseDbNameFromUri(uri: string, fallback = "agentmesh"): string {
  try {
    const parsed = new URL(uri);
    const path = parsed.pathname.replace(/^\/+/, "").split("/")[0]?.trim();
    return path || fallback;
  } catch {
    return fallback;
  }
}

export class AgentMeshDatabase {
  public readonly dialect = "mongodb" as const;
  public readonly connectionTarget: string;
  private readonly explicitDbName: string | undefined;
  private readonly txStorage = new AsyncLocalStorage<ClientSession>();
  private client: MongoClient | null = null;
  private db: Db | null = null;
  private memoryServer: { stop: () => Promise<boolean>; getUri: () => string } | null = null;
  private supportsTransactions = false;
  private connectPromise: Promise<void> | null = null;
  private closed = false;

  constructor(target = ":memory:", dbName?: string) {
    this.connectionTarget = target;
    this.explicitDbName = dbName?.trim() || undefined;
  }

  public async connect(): Promise<void> {
    if (this.db) return;
    if (this.connectPromise) {
      await this.connectPromise;
      return;
    }

    this.connectPromise = (async () => {
      let uri = this.connectionTarget;
      if (uri === ":memory:") {
        const mod = await import("mongodb-memory-server");
        const mem = await mod.MongoMemoryServer.create();
        this.memoryServer = mem;
        uri = mem.getUri();
      } else if (!uri.startsWith("mongodb://") && !uri.startsWith("mongodb+srv://")) {
        throw new Error(
          `Invalid MONGODB_URI "${uri}". Expected mongodb://..., mongodb+srv://..., or ":memory:".`,
        );
      }

      const client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 10_000,
      });
      await client.connect();

      const dbName = this.explicitDbName ?? parseDbNameFromUri(uri, "agentmesh");
      const db = client.db(dbName);

      // Detect replica set / mongos support for multi-document ACID transactions.
      try {
        const hello = await db.admin().command({ hello: 1 });
        this.supportsTransactions = Boolean(hello.setName || hello.msg === "isdbgrid");
      } catch {
        this.supportsTransactions = false;
      }

      this.client = client;
      this.db = db;
    })();

    try {
      await this.connectPromise;
    } catch (err) {
      this.connectPromise = null;
      throw err;
    }
  }

  public session(): ClientSession | undefined {
    return this.txStorage.getStore();
  }

  public async col<T extends Document = Document>(name: string): Promise<Collection<T>> {
    await this.connect();
    return this.db!.collection<T>(name);
  }

  public async getDb(): Promise<Db> {
    await this.connect();
    return this.db!;
  }

  /**
   * Executes `fn` inside a real MongoDB transaction when connected to a replica set
   * (Atlas, Docker rs0). On standalone `mongod` / single-node tests, runs directly;
   * all wallet/reservation mutations still enforce atomicity via conditional updates.
   */
  public async transaction<T>(fn: () => Promise<T>): Promise<T> {
    await this.connect();
    if (this.txStorage.getStore() || !this.supportsTransactions || !this.client) {
      return fn();
    }

    const session = this.client.startSession();
    try {
      let result!: T;
      await session.withTransaction(async () => {
        result = await this.txStorage.run(session, fn);
      });
      return result;
    } finally {
      await session.endSession();
    }
  }

  /**
   * Creates all indexes and seeds default platform economic settings & model providers.
   * Safe and idempotent to run on every server startup.
   */
  public async migrate(): Promise<string[]> {
    const db = await this.getDb();
    const applied: string[] = [];

    const ensure = async (collection: string, spec: Record<string, 1 | -1>, opts?: Record<string, unknown>) => {
      await db.collection(collection).createIndex(spec, opts);
      applied.push(`${collection}:${Object.keys(spec).join(",")}`);
    };

    // Users & Auth
    await ensure("users", { email_lower: 1 }, { unique: true });
    await ensure("sessions", { token_hash: 1 }, { unique: true });
    await ensure("sessions", { user_id: 1, expires_at: 1 });
    await ensure("auth_tokens", { token_hash: 1 }, { unique: true });
    await ensure("auth_tokens", { user_id: 1, purpose: 1 });
    await ensure("user_api_keys", { key_hash: 1 }, { unique: true });
    await ensure("user_api_keys", { user_id: 1 });
    await ensure("audit_logs", { created_at: -1 });
    await ensure("audit_logs", { action: 1, created_at: -1 });

    // Profiles, Agents, MCP & Networks
    await ensure("creator_profiles", { handle_lower: 1 }, { unique: true });
    await ensure("agents", { owner_user_id: 1, name: 1 }, { unique: true });
    await ensure("mcp_integrations", { owner_user_id: 1, name: 1 }, { unique: true });
    await ensure("networks", { slug: 1 }, { unique: true });
    await ensure("networks", { owner_user_id: 1, updated_at: -1 });
    await ensure("networks", { visibility: 1, status: 1 });
    await ensure("network_versions", { network_id: 1, version: 1 }, { unique: true });
    await ensure("published_artifacts", { network_id: 1, version: 1, artifact_type: 1 }, { unique: true });
    await ensure("network_permissions", { network_id: 1, grantee_user_id: 1, permission: 1 }, { unique: true });
    await ensure("reviews", { network_id: 1, user_id: 1 }, { unique: true });

    // Billing, Wallets, Ledger, Orders, Payouts
    await ensure("credit_transactions", { idempotency_key: 1 }, { unique: true });
    await ensure("credit_transactions", { user_id: 1, created_at: -1 });
    await ensure("credit_reservations", { user_id: 1, status: 1 });
    await ensure("creator_earnings", { execution_id: 1 }, { unique: true });
    await ensure("creator_earnings", { creator_user_id: 1, created_at: -1 });
    await ensure("payment_orders", { provider_session_id: 1 }, { unique: true, sparse: true });
    await ensure("payment_orders", { user_id: 1, created_at: -1 });
    await ensure("pricing_plans", { network_id: 1, is_active: 1 });
    await ensure("subscriptions", { user_id: 1, network_id: 1, status: 1 });
    await ensure("creator_payouts", { creator_user_id: 1, requested_at: -1 });
    await ensure("creator_payouts", { status: 1, requested_at: -1 });
    await ensure("execution_logs", { network_id: 1, created_at: -1 });
    await ensure("token_usage_records", { execution_id: 1 });

    // Playground chat history
    await ensure("playground_threads", { user_id: 1, updated_at: -1 });
    await ensure("playground_messages", { thread_id: 1, seq: 1 }, { unique: true });

    // Seed defaults idempotently
    const now = new Date().toISOString();
    const settingsCol = db.collection<{ _id: string; value: unknown; updated_by_user_id: string | null; updated_at: string }>(
      "platform_settings",
    );
    await settingsCol.updateOne(
      { _id: "platform_commission_bps" },
      { $setOnInsert: { _id: "platform_commission_bps", value: 1500, updated_by_user_id: null, updated_at: now } },
      { upsert: true },
    );
    await settingsCol.updateOne(
      { _id: "microcredits_per_usd" },
      { $setOnInsert: { _id: "microcredits_per_usd", value: 10_000_000, updated_by_user_id: null, updated_at: now } },
      { upsert: true },
    );

    const providersCol = db.collection<{
      _id: string;
      display_name: string;
      model_identifier: string;
      tier: string;
      base_url_env_key: string | null;
      api_key_env_key: string | null;
      is_enabled: boolean;
      updated_at: string;
    }>("model_providers");

    for (const p of [
      {
        _id: "deepseek-flash",
        display_name: "DeepSeek Flash V4",
        model_identifier: "deepseek-flash",
        tier: "primary",
        base_url_env_key: "DEEPSEEK_BASE_URL",
        api_key_env_key: "DEEPSEEK_API_KEY",
      },
      {
        _id: "oss-120b",
        display_name: "OpenAI OSS 120B",
        model_identifier: "openai/gpt-oss-120b",
        tier: "premium",
        base_url_env_key: "OSS_120B_BASE_URL",
        api_key_env_key: "OSS_120B_API_KEY",
      },
      {
        _id: "byok",
        display_name: "Bring Your Own Key",
        model_identifier: "caller-defined",
        tier: "byok",
        base_url_env_key: null,
        api_key_env_key: null,
      },
    ]) {
      await providersCol.updateOne(
        { _id: p._id },
        { $setOnInsert: { ...p, is_enabled: true, updated_at: now } },
        { upsert: true },
      );
    }

    return applied;
  }

  public async ping(): Promise<boolean> {
    try {
      const db = await this.getDb();
      const res = await db.command({ ping: 1 });
      return res?.ok === 1;
    } catch {
      return false;
    }
  }

  public async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    if (this.client) {
      await this.client.close();
      this.client = null;
      this.db = null;
    }
    if (this.memoryServer) {
      await this.memoryServer.stop();
      this.memoryServer = null;
    }
  }
}
