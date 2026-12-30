import type { AgentMeshDatabase } from "../database.js";
import type { NetworkDoc } from "./network.repository.js";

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

interface ExecDoc {
  _id: string;
  network_id: string | null;
  network_version: string | null;
  caller_user_id: string | null;
  runtime_mode: string;
  model_id: string | null;
  input_tokens: number;
  output_tokens: number;
  latency_ms: number;
  status: string;
  error_code: string | null;
  cost_microcredits: number;
  created_at: string;
}

interface EarningDoc {
  creator_user_id: string;
  gross_microcredits: number;
  platform_fee_microcredits: number;
  net_microcredits: number;
}

interface UsageDoc {
  provider_cost_microusd: number;
  charged_microcredits: number;
}

export class AnalyticsRepository {
  constructor(private readonly db: AgentMeshDatabase) {}

  public async getDeveloperAnalytics(ownerUserId: string): Promise<DeveloperAnalyticsPayload> {
    const [netsCol, execsCol, earningsCol] = await Promise.all([
      this.db.col<NetworkDoc>("networks"),
      this.db.col<ExecDoc>("execution_logs"),
      this.db.col<EarningDoc>("creator_earnings"),
    ]);

    const ownedNets = await netsCol
      .find({ owner_user_id: ownerUserId }, { session: this.db.session() })
      .toArray();
    const slugByNetId = new Map(ownedNets.map((n) => [n._id, n.slug]));
    const netIds = ownedNets.map((n) => n._id);

    const statusCounts = { published: 0, draft: 0, archived: 0, suspended: 0 };
    for (const n of ownedNets) {
      if (n.status in statusCounts) statusCounts[n.status]++;
    }

    const execDocs =
      netIds.length > 0
        ? await execsCol
            .find({ network_id: { $in: netIds } }, { session: this.db.session() })
            .sort({ created_at: -1 })
            .toArray()
        : [];

    const total = execDocs.length;
    let succeeded = 0;
    let failed = 0;
    let latencySum = 0;
    let inTok = 0;
    let outTok = 0;
    const callers = new Set<string>();
    const byModel = new Map<
      string,
      { modelId: string; executions: number; inputTokens: number; outputTokens: number; revenueMicrocredits: number }
    >();

    for (const e of execDocs) {
      if (e.status === "success") succeeded++;
      else failed++;
      latencySum += Number(e.latency_ms ?? 0);
      inTok += Number(e.input_tokens ?? 0);
      outTok += Number(e.output_tokens ?? 0);
      if (e.caller_user_id) callers.add(e.caller_user_id);

      const mKey = e.model_id ?? "unknown";
      const cur = byModel.get(mKey) ?? {
        modelId: mKey,
        executions: 0,
        inputTokens: 0,
        outputTokens: 0,
        revenueMicrocredits: 0,
      };
      cur.executions++;
      cur.inputTokens += Number(e.input_tokens ?? 0);
      cur.outputTokens += Number(e.output_tokens ?? 0);
      cur.revenueMicrocredits += Number(e.cost_microcredits ?? 0);
      byModel.set(mKey, cur);
    }

    const earningDocs = await earningsCol
      .find({ creator_user_id: ownerUserId }, { session: this.db.session() })
      .toArray();
    const earnings = earningDocs.reduce(
      (acc, cur) => ({
        grossMicrocredits: acc.grossMicrocredits + Number(cur.gross_microcredits ?? 0),
        platformFeeMicrocredits: acc.platformFeeMicrocredits + Number(cur.platform_fee_microcredits ?? 0),
        netMicrocredits: acc.netMicrocredits + Number(cur.net_microcredits ?? 0),
      }),
      { grossMicrocredits: 0, platformFeeMicrocredits: 0, netMicrocredits: 0 },
    );

    return {
      networks: {
        total: ownedNets.length,
        ...statusCounts,
      },
      executions: {
        total,
        succeeded,
        failed,
        errorRate: total > 0 ? Number(((failed / total) * 100).toFixed(2)) : 0,
        avgLatencyMs: total > 0 ? Math.round(latencySum / total) : 0,
        activeCallers: callers.size,
      },
      tokens: {
        inputTokens: inTok,
        outputTokens: outTok,
      },
      modelBreakdown: [...byModel.values()].sort((a, b) => b.executions - a.executions),
      earnings,
      recentExecutions: execDocs.slice(0, 20).map((r) => ({
        id: r._id,
        networkSlug: r.network_id ? (slugByNetId.get(r.network_id) ?? null) : null,
        networkVersion: r.network_version ?? null,
        runtimeMode: r.runtime_mode,
        modelId: r.model_id ?? null,
        inputTokens: Number(r.input_tokens ?? 0),
        outputTokens: Number(r.output_tokens ?? 0),
        latencyMs: Number(r.latency_ms ?? 0),
        status: r.status,
        errorCode: r.error_code ?? null,
        costMicrocredits: Number(r.cost_microcredits ?? 0),
        createdAt: r.created_at,
      })),
    };
  }

  public async getAdminOverview(): Promise<{
    totalUsers: number;
    totalNetworks: number;
    suspendedNetworks: number;
    totalExecutions: number;
    providerCostMicrousd: number;
    chargedMicrocredits: number;
  }> {
    const [usersCol, netsCol, execsCol, usageCol] = await Promise.all([
      this.db.col("users"),
      this.db.col<NetworkDoc>("networks"),
      this.db.col("execution_logs"),
      this.db.col<UsageDoc>("token_usage_records"),
    ]);

    const [totalUsers, totalNetworks, suspendedNetworks, totalExecutions, usageDocs] = await Promise.all([
      usersCol.countDocuments({}, { session: this.db.session() }),
      netsCol.countDocuments({}, { session: this.db.session() }),
      netsCol.countDocuments({ status: "suspended" }, { session: this.db.session() }),
      execsCol.countDocuments({}, { session: this.db.session() }),
      usageCol.find({}, { session: this.db.session() }).toArray(),
    ]);

    let providerCostMicrousd = 0;
    let chargedMicrocredits = 0;
    for (const u of usageDocs) {
      providerCostMicrousd += Number(u.provider_cost_microusd ?? 0);
      chargedMicrocredits += Number(u.charged_microcredits ?? 0);
    }

    return {
      totalUsers,
      totalNetworks,
      suspendedNetworks,
      totalExecutions,
      providerCostMicrousd,
      chargedMicrocredits,
    };
  }
}
