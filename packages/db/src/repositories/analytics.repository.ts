import type { AgentMeshDatabase } from "../database.js";

export interface DeveloperAnalyticsPayload {
  networks: {
    total: number;
    published: number;
    draft: number;
    archived: number;
    suspended: number;
  };
  executions: {
    total: number;
    succeeded: number;
    failed: number;
    errorRate: number;
    avgLatencyMs: number;
    activeCallers: number;
  };
  tokens: {
    inputTokens: number;
    outputTokens: number;
  };
  modelBreakdown: Array<{
    modelId: string;
    executions: number;
    inputTokens: number;
    outputTokens: number;
    revenueMicrocredits: number;
  }>;
  earnings: {
    grossMicrocredits: number;
    platformFeeMicrocredits: number;
    netMicrocredits: number;
  };
  recentExecutions: Array<{
    id: string;
    networkSlug: string | null;
    networkVersion: string | null;
    runtimeMode: string;
    modelId: string | null;
    inputTokens: number;
    outputTokens: number;
    latencyMs: number;
    status: string;
    errorCode: string | null;
    costMicrocredits: number;
    createdAt: string;
  }>;
}

export class AnalyticsRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public getDeveloperAnalytics(ownerUserId: string): DeveloperAnalyticsPayload {
    const netCounts = this.db.raw
      .prepare("SELECT status, COUNT(*) AS count FROM networks WHERE owner_user_id = ? GROUP BY status")
      .all<{ status: string; count: number }>(ownerUserId);

    const statusMap = new Map(netCounts.map((r) => [r.status, Number(r.count)]));
    const published = statusMap.get("published") ?? 0;
    const draft = statusMap.get("draft") ?? 0;
    const archived = statusMap.get("archived") ?? 0;
    const suspended = statusMap.get("suspended") ?? 0;

    const execSummary = this.db.raw
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN e.status = 'success' THEN 1 ELSE 0 END) AS succeeded,
                SUM(CASE WHEN e.status != 'success' THEN 1 ELSE 0 END) AS failed,
                AVG(e.latency_ms) AS avg_latency,
                COUNT(DISTINCT e.caller_user_id) AS active_callers,
                SUM(e.input_tokens) AS in_tok,
                SUM(e.output_tokens) AS out_tok
         FROM execution_logs e
         INNER JOIN networks n ON n.id = e.network_id
         WHERE n.owner_user_id = ?`,
      )
      .get<{
        total: number;
        succeeded: number | null;
        failed: number | null;
        avg_latency: number | null;
        active_callers: number;
        in_tok: number | null;
        out_tok: number | null;
      }>(ownerUserId);

    const total = Number(execSummary?.total ?? 0);
    const succeeded = Number(execSummary?.succeeded ?? 0);
    const failed = Number(execSummary?.failed ?? 0);

    const breakdownRows = this.db.raw
      .prepare(
        `SELECT COALESCE(e.model_id, 'unknown') AS model_id,
                COUNT(*) AS executions,
                SUM(e.input_tokens) AS in_tok,
                SUM(e.output_tokens) AS out_tok,
                SUM(e.cost_microcredits) AS revenue
         FROM execution_logs e
         INNER JOIN networks n ON n.id = e.network_id
         WHERE n.owner_user_id = ?
         GROUP BY COALESCE(e.model_id, 'unknown')
         ORDER BY executions DESC`,
      )
      .all<{
        model_id: string;
        executions: number;
        in_tok: number | null;
        out_tok: number | null;
        revenue: number | null;
      }>(ownerUserId);

    const earningsRow = this.db.raw
      .prepare(
        `SELECT SUM(gross_microcredits) AS gross,
                SUM(platform_fee_microcredits) AS fee,
                SUM(net_microcredits) AS net
         FROM creator_earnings
         WHERE creator_user_id = ?`,
      )
      .get<{ gross: number | null; fee: number | null; net: number | null }>(ownerUserId);

    const recentRows = this.db.raw
      .prepare(
        `SELECT e.id, n.slug AS network_slug, e.network_version, e.runtime_mode,
                e.model_id, e.input_tokens, e.output_tokens, e.latency_ms,
                e.status, e.error_code, e.cost_microcredits, e.created_at
         FROM execution_logs e
         INNER JOIN networks n ON n.id = e.network_id
         WHERE n.owner_user_id = ?
         ORDER BY e.created_at DESC
         LIMIT 20`,
      )
      .all<Record<string, unknown>>(ownerUserId);

    return {
      networks: {
        total: published + draft + archived + suspended,
        published,
        draft,
        archived,
        suspended,
      },
      executions: {
        total,
        succeeded,
        failed,
        errorRate: total > 0 ? Number(((failed / total) * 100).toFixed(2)) : 0,
        avgLatencyMs: Math.round(Number(execSummary?.avg_latency ?? 0)),
        activeCallers: Number(execSummary?.active_callers ?? 0),
      },
      tokens: {
        inputTokens: Number(execSummary?.in_tok ?? 0),
        outputTokens: Number(execSummary?.out_tok ?? 0),
      },
      modelBreakdown: breakdownRows.map((r) => ({
        modelId: r.model_id,
        executions: Number(r.executions),
        inputTokens: Number(r.in_tok ?? 0),
        outputTokens: Number(r.out_tok ?? 0),
        revenueMicrocredits: Number(r.revenue ?? 0),
      })),
      earnings: {
        grossMicrocredits: Number(earningsRow?.gross ?? 0),
        platformFeeMicrocredits: Number(earningsRow?.fee ?? 0),
        netMicrocredits: Number(earningsRow?.net ?? 0),
      },
      recentExecutions: recentRows.map((r) => ({
        id: String(r.id),
        networkSlug: r.network_slug ? String(r.network_slug) : null,
        networkVersion: r.network_version ? String(r.network_version) : null,
        runtimeMode: String(r.runtime_mode),
        modelId: r.model_id ? String(r.model_id) : null,
        inputTokens: Number(r.input_tokens ?? 0),
        outputTokens: Number(r.output_tokens ?? 0),
        latencyMs: Number(r.latency_ms ?? 0),
        status: String(r.status),
        errorCode: r.error_code ? String(r.error_code) : null,
        costMicrocredits: Number(r.cost_microcredits ?? 0),
        createdAt: String(r.created_at),
      })),
    };
  }

  public getAdminOverview(): {
    totalUsers: number;
    totalNetworks: number;
    suspendedNetworks: number;
    totalExecutions: number;
    providerCostMicrousd: number;
    chargedMicrocredits: number;
  } {
    const users = this.db.raw.prepare("SELECT COUNT(*) AS c FROM users").get<{ c: number }>();
    const nets = this.db.raw.prepare("SELECT COUNT(*) AS c FROM networks").get<{ c: number }>();
    const susp = this.db.raw
      .prepare("SELECT COUNT(*) AS c FROM networks WHERE status = 'suspended'")
      .get<{ c: number }>();
    const execs = this.db.raw.prepare("SELECT COUNT(*) AS c FROM execution_logs").get<{ c: number }>();
    const usage = this.db.raw
      .prepare("SELECT SUM(provider_cost_microusd) AS cost, SUM(charged_microcredits) AS charged FROM token_usage_records")
      .get<{ cost: number | null; charged: number | null }>();

    return {
      totalUsers: Number(users?.c ?? 0),
      totalNetworks: Number(nets?.c ?? 0),
      suspendedNetworks: Number(susp?.c ?? 0),
      totalExecutions: Number(execs?.c ?? 0),
      providerCostMicrousd: Number(usage?.cost ?? 0),
      chargedMicrocredits: Number(usage?.charged ?? 0),
    };
  }
}
