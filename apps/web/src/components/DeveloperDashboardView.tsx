import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api, ApiError, formatCredits } from "../api";

type AnalyticsData = Awaited<ReturnType<typeof api.developerAnalytics>>;

export function DeveloperDashboardView({ onOpenBilling }: { onOpenBilling?: () => void }) {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setData(await api.developerAnalytics());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load developer analytics.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="animate-view-in space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="display-title text-[28px] font-semibold text-[#f1f3f5]">
            Developer Dashboard
          </h1>
          <p className="body-copy text-[14px] text-[#8b93a1]">
            Live execution telemetry, token consumption, model breakdown, and creator earnings.
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="btn-secondary">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl px-4 py-3 text-[13px] text-[#e8a3a3]"
          style={{
            backgroundColor: "rgba(226, 125, 125, 0.08)",
            boxShadow: "0 0 0 1px rgba(226, 125, 125, 0.25)",
          }}
        >
          {error}
        </div>
      )}

      {data && (
        <>
          <section className="panel overflow-hidden rounded-xl">
            <div className="grid grid-cols-2 divide-x divide-y divide-white/[0.06] md:grid-cols-4 md:divide-y-0">
              <Stat label="Published / Draft" value={`${data.networks.published} / ${data.networks.draft}`} sub={`${data.networks.total} total networks`} />
              <Stat label="Total Executions" value={String(data.executions.total)} sub={`${data.executions.errorRate}% error rate`} />
              <Stat label="Avg Latency" value={`${data.executions.avgLatencyMs} ms`} sub={`${data.executions.activeCallers} unique callers`} />
              <Stat label="Net Earnings" value={formatCredits(data.earnings.netMicrocredits)} sub="MESH credits accrued" />
            </div>
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="space-y-3">
              <h2 className="text-[15px] font-semibold text-[#f1f3f5]">Token Usage</h2>
              <div className="panel space-y-3 rounded-xl p-5">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-[12px] text-[#8b93a1]">Input tokens</div>
                    <div className="mt-1 font-mono text-[18px] font-medium tabular-nums text-[#f1f3f5]">
                      {data.tokens.inputTokens.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] text-[#8b93a1]">Output tokens</div>
                    <div className="mt-1 font-mono text-[18px] font-medium tabular-nums text-[#b4bac4]">
                      {data.tokens.outputTokens.toLocaleString()}
                    </div>
                  </div>
                </div>
                {data.tokens.inputTokens + data.tokens.outputTokens > 0 && (
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#1d2128]" role="img" aria-label="Input versus output token ratio">
                    <div
                      className="h-full bg-[#f1f3f5]"
                      style={{
                        width: `${Math.round(
                          (data.tokens.inputTokens / (data.tokens.inputTokens + data.tokens.outputTokens)) * 100,
                        )}%`,
                      }}
                    />
                  </div>
                )}
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold text-[#f1f3f5]">Revenue Split</h2>
                {onOpenBilling && (
                  <button
                    type="button"
                    onClick={onOpenBilling}
                    className="text-[12px] font-medium text-[#8db3d1] hover:underline"
                  >
                    Request payout →
                  </button>
                )}
              </div>
              <div className="panel grid grid-cols-3 divide-x divide-white/[0.06] overflow-hidden rounded-xl">
                <Stat label="Gross" value={formatCredits(data.earnings.grossMicrocredits)} sub="MESH" />
                <Stat label="Fee" value={formatCredits(data.earnings.platformFeeMicrocredits)} sub="Platform" />
                <Stat label="Net" value={formatCredits(data.earnings.netMicrocredits)} sub="Creator" />
              </div>
              <p className="text-[11.5px] text-[#8b93a1]">
                Platform keeps compute cost + commission (default 15–20%, rounded up per charge) so hosted runs never lose money. Manage cash-outs in Usage &amp; Billing.
              </p>
            </section>
          </div>

          <section className="space-y-3">
            <h2 className="text-[15px] font-semibold text-[#f1f3f5]">Model Breakdown</h2>
            <div className="panel overflow-hidden rounded-xl">
              {data.modelBreakdown.length === 0 ? (
                <div className="px-5 py-6 text-[13px] text-[#8b93a1]">
                  No hosted executions recorded yet. Usage appears automatically once hosted runs execute.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-white/[0.06] text-[12px] text-[#8b93a1]">
                        <th className="whitespace-nowrap px-5 py-3 font-medium">Model</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Runs</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Input</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Output</th>
                        <th className="whitespace-nowrap px-5 py-3 font-medium">Revenue (MESH)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {data.modelBreakdown.map((m) => (
                        <tr key={m.modelId} className="row-hover">
                          <td className="whitespace-nowrap px-5 py-3 font-mono text-[12px] text-[#f1f3f5]">{m.modelId}</td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] tabular-nums text-[#b4bac4]">{m.executions}</td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] tabular-nums text-[#8b93a1]">{m.inputTokens.toLocaleString()}</td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] tabular-nums text-[#8b93a1]">{m.outputTokens.toLocaleString()}</td>
                          <td className="whitespace-nowrap px-5 py-3 font-mono text-[12px] tabular-nums text-[#5cd68d]">{formatCredits(m.revenueMicrocredits)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-[15px] font-semibold text-[#f1f3f5]">Recent Executions</h2>
            <div className="panel overflow-hidden rounded-xl">
              {data.recentExecutions.length === 0 ? (
                <div className="px-5 py-6 text-[13px] text-[#8b93a1]">No recent execution logs.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-white/[0.06] text-[12px] text-[#8b93a1]">
                        <th className="whitespace-nowrap px-5 py-3 font-medium">Network</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Model</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Latency</th>
                        <th className="whitespace-nowrap px-5 py-3 font-medium">Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {data.recentExecutions.map((ex) => (
                        <tr key={ex.id} className="row-hover">
                          <td className="whitespace-nowrap px-5 py-3 font-mono text-[12px] text-[#f1f3f5]">
                            {ex.networkSlug ?? "—"} {ex.networkVersion ? `v${ex.networkVersion}` : ""}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[#b4bac4]">
                            {ex.modelId ?? "—"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[12px]">
                            <span
                              className={
                                ex.status === "success"
                                  ? "text-[#5cd68d]"
                                  : ex.status === "unavailable"
                                    ? "text-[#d8a75c]"
                                    : "text-[#e27d7d]"
                              }
                            >
                              {ex.status}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] tabular-nums text-[#8b93a1]">
                            {ex.latencyMs} ms
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 font-mono text-[12px] tabular-nums text-[#b4bac4]">
                            {formatCredits(ex.costMicrocredits)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="px-5 py-4">
      <div className="text-[12px] text-[#8b93a1]">{label}</div>
      <div className="mt-1.5 font-mono text-[18px] font-medium tabular-nums text-[#f1f3f5]">{value}</div>
      <div className="mt-0.5 text-[12px] text-[#8b93a1]">{sub}</div>
    </div>
  );
}
