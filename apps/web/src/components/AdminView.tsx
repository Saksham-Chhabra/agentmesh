import { useEffect, useState, type FormEvent } from "react";
import { RefreshCw } from "lucide-react";
import {
  api,
  ApiError,
  formatCredits,
  type AuditLogEntry,
  type CreatorPayoutRecord,
  type PublicUser,
  type StoredNetwork,
  type UserRole,
} from "../api";
import { HelpCard } from "./HelpCard";

export function AdminView({
  currentUserId,
  onToast,
}: {
  currentUserId: string;
  onToast?: (tone: "ok" | "error", msg: string) => void;
}) {
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [networks, setNetworks] = useState<StoredNetwork[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [payouts, setPayouts] = useState<CreatorPayoutRecord[]>([]);
  const [overview, setOverview] = useState<Awaited<ReturnType<typeof api.adminOverview>> | null>(null);
  const [commissionBps, setCommissionBps] = useState(1500);
  const [microcreditsPerUsd, setMicrocreditsPerUsd] = useState(10_000_000);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"users" | "networks" | "payouts" | "settings" | "audit">("users");

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [uRes, nRes, aRes, ov, sRes, pRes] = await Promise.all([
        api.adminUsers(),
        api.adminNetworks(),
        api.adminAuditLogs(),
        api.adminOverview(),
        api.adminSettings(),
        api.adminPayouts().catch(() => ({ payouts: [] })),
      ]);
      setUsers(uRes.items);
      setNetworks(nRes.items);
      setAuditLogs(aRes.items);
      setOverview(ov);
      setPayouts(pRes.payouts);
      setCommissionBps(Number(sRes.settings.platform_commission_bps ?? 1500));
      setMicrocreditsPerUsd(Number(sRes.settings.microcredits_per_usd ?? 10_000_000));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load admin governance data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function changeRole(userId: string, role: UserRole) {
    try {
      await api.adminUpdateRole(userId, role);
      onToast?.("ok", `Updated role to ${role}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update role.");
    }
  }

  async function changeNetworkStatus(networkId: string, status: StoredNetwork["status"]) {
    try {
      await api.adminUpdateNetworkStatus(networkId, status);
      onToast?.("ok", `Network status set to ${status}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update network status.");
    }
  }

  async function saveSettings(e: FormEvent) {
    e.preventDefault();
    try {
      await api.adminUpdateSettings({
        platformCommissionBps: commissionBps,
        microcreditsPerUsd,
      });
      onToast?.("ok", "Platform settings updated.");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save settings.");
    }
  }

  return (
    <div className="animate-view-in space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="display-title text-[28px] font-semibold text-[#f1f3f5]">Admin Governance</h1>
          <p className="body-copy text-[14px] text-[#8b93a1]">
            RBAC, network moderation, economic parameters, and sanitized audit trail.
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
          style={{ backgroundColor: "rgba(226,125,125,0.08)", boxShadow: "0 0 0 1px rgba(226,125,125,0.25)" }}
        >
          {error}
        </div>
      )}

      {overview && (
        <section className="panel grid grid-cols-2 divide-x divide-y divide-white/[0.06] overflow-hidden rounded-xl md:grid-cols-4 md:divide-y-0">
          <OvCell label="Users" value={overview.totalUsers} />
          <OvCell label="Networks" value={overview.totalNetworks} />
          <OvCell label="Suspended" value={overview.suspendedNetworks} />
          <OvCell label="Executions" value={overview.totalExecutions} />
        </section>
      )}

      <div className="flex flex-wrap gap-1 border-b border-white/[0.06]">
        {(
          [
            ["users", `Users (${users.length})`],
            ["networks", `Networks (${networks.length})`],
            ["payouts", `Payouts (${payouts.length})`],
            ["settings", "Settings"],
            ["audit", `Audit logs (${auditLogs.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`border-b-2 px-3 py-2 text-[13px] font-medium transition-colors ${
              tab === key
                ? "border-[#f1f3f5] text-[#f1f3f5]"
                : "border-transparent text-[#8b93a1] hover:text-[#b4bac4]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "users" && (
        <div className="panel overflow-x-auto rounded-xl">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-white/[0.06] text-[12px] text-[#8b93a1]">
                <th className="whitespace-nowrap px-5 py-3 font-medium">User</th>
                <th className="whitespace-nowrap px-4 py-3 font-medium">Email</th>
                <th className="whitespace-nowrap px-4 py-3 font-medium">Role</th>
                <th className="whitespace-nowrap px-5 py-3 font-medium">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {users.map((u) => (
                <tr key={u.id} className="row-hover">
                  <td className="whitespace-nowrap px-5 py-3 font-medium text-[#f1f3f5]">
                    {u.displayName}
                    {u.id === currentUserId && <span className="ml-2 font-mono text-[12px] text-[#8b93a1]">(you)</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[#b4bac4]">{u.email}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <select
                      value={u.role}
                      disabled={u.id === currentUserId}
                      onChange={(e) => void changeRole(u.id, e.target.value as UserRole)}
                      className="field-input min-h-[32px] w-auto py-0 text-[12px] disabled:opacity-50"
                    >
                      <option value="consumer">consumer</option>
                      <option value="developer">developer</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 font-mono text-[12px] text-[#8b93a1]">
                    {new Date(u.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "networks" && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-[12px] text-[#8b93a1]">
            <span>Network moderation</span>
            <HelpCard
              title="Moderation Statuses"
              badge="Admin"
              body="Setting a network to suspended immediately removes it from public WWAW manifests, marketplace search, and hosted execution endpoints without destroying its audit history or version records."
            />
          </div>
          <div className="panel overflow-x-auto rounded-xl">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-white/[0.06] text-[12px] text-[#8b93a1]">
                <th className="whitespace-nowrap px-5 py-3 font-medium">Slug</th>
                <th className="whitespace-nowrap px-4 py-3 font-medium">Visibility</th>
                <th className="whitespace-nowrap px-4 py-3 font-medium">Version</th>
                <th className="whitespace-nowrap px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {networks.map((n) => (
                <tr key={n.id} className="row-hover">
                  <td className="whitespace-nowrap px-5 py-3 font-mono text-[12px] text-[#f1f3f5]">{n.slug}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[#8b93a1]">{n.visibility}</td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[#8b93a1]">
                    {n.latestPublishedVersion ?? "—"}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3">
                    <select
                      value={n.status}
                      onChange={(e) => void changeNetworkStatus(n.id, e.target.value as StoredNetwork["status"])}
                      className="field-input min-h-[32px] w-auto py-0 text-[12px]"
                    >
                      <option value="draft">draft</option>
                      <option value="published">published</option>
                      <option value="archived">archived</option>
                      <option value="suspended">suspended</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {tab === "payouts" && (
        <div className="panel overflow-x-auto rounded-xl">
          {payouts.length === 0 ? (
            <div className="px-5 py-6 text-[13px] text-[#8b93a1]">No creator payout requests yet.</div>
          ) : (
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-white/[0.06] text-[12px] text-[#8b93a1]">
                  <th className="whitespace-nowrap px-5 py-3 font-medium">Creator</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Amount</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Method / Dest</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                  <th className="whitespace-nowrap px-5 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {payouts.map((p) => (
                  <tr key={p.id} className="row-hover">
                    <td className="whitespace-nowrap px-5 py-3">
                      <div className="font-medium text-[#f1f3f5]">{p.creatorName ?? p.creatorUserId.slice(0, 8)}</div>
                      <div className="font-mono text-[12px] text-[#8b93a1]">{p.creatorEmail}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] tabular-nums text-[#f1f3f5]">
                      {formatCredits(p.amountMicrocredits)} MESH (${(p.amountCents / 100).toFixed(2)})
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[#b4bac4]">
                      {p.payoutMethod} · {p.destinationLabel}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[#d8a75c]">
                      {p.status}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      {p.status !== "paid" && p.status !== "rejected" ? (
                        <div className="flex gap-1.5">
                          {p.status === "requested" && (
                            <button
                              type="button"
                              onClick={async () => {
                                await api.adminProcessPayout(p.id, { status: "approved" });
                                onToast?.("ok", "Payout approved.");
                                await load();
                              }}
                              className="btn-secondary min-h-[28px] px-2 text-[12px]"
                            >
                              Approve
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await api.adminProcessPayout(p.id, { status: "paid" });
                              onToast?.("ok", "Payout marked paid.");
                              await load();
                            }}
                            className="btn-secondary min-h-[28px] px-2 text-[12px] text-[#5cd68d]"
                          >
                            Mark paid
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.adminProcessPayout(p.id, { status: "rejected", notes: "Rejected by admin" });
                              onToast?.("ok", "Payout rejected and credits refunded.");
                              await load();
                            }}
                            className="btn-secondary min-h-[28px] px-2 text-[12px] text-[#e8a3a3]"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono text-[12px] text-[#8b93a1]">finalized</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === "settings" && (
        <form onSubmit={saveSettings} className="panel grid max-w-[540px] gap-4 rounded-xl p-5">
          <label className="space-y-1.5">
            <span className="flex items-center gap-1.5 text-[12px] text-[#b4bac4]">
              <span>Platform commission (basis points, 1500 = 15%)</span>
              <HelpCard
                title="Basis Points (bps)"
                badge="Economics"
                body="1 basis point is 0.01%. Setting 1500 takes a 15% commission on paid hosted executions and credits the remaining 85% net to the network creator. Takes effect on future settlements."
                example="1500 bps = 15.00%"
              />
            </span>
            <input
              type="number"
              min={0}
              max={5000}
              value={commissionBps}
              onChange={(e) => setCommissionBps(Number(e.target.value))}
              className="field-input font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-[12px] text-[#b4bac4]">Microcredits per USD</span>
            <input
              type="number"
              min={1}
              value={microcreditsPerUsd}
              onChange={(e) => setMicrocreditsPerUsd(Number(e.target.value))}
              className="field-input font-mono tabular-nums"
            />
          </label>
          <div>
            <button type="submit" className="btn-primary">
              Save economic settings
            </button>
          </div>
        </form>
      )}

      {tab === "audit" && (
        <div className="panel overflow-x-auto rounded-xl">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-white/[0.06] text-[12px] text-[#8b93a1]">
                <th className="whitespace-nowrap px-5 py-3 font-medium">Timestamp</th>
                <th className="whitespace-nowrap px-4 py-3 font-medium">Action</th>
                <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                <th className="whitespace-nowrap px-4 py-3 font-medium">Resource</th>
                <th className="px-5 py-3 font-medium">Metadata</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {auditLogs.map((log) => (
                <tr key={log.id} className="row-hover">
                  <td className="whitespace-nowrap px-5 py-2.5 font-mono text-[12px] text-[#8b93a1]">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[12px] text-[#f1f3f5]">{log.action}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-[12px]">
                    <span
                      className={
                        log.status === "success"
                          ? "text-[#5cd68d]"
                          : log.status === "denied"
                            ? "text-[#d8a75c]"
                            : "text-[#e27d7d]"
                      }
                    >
                      {log.status}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[12px] text-[#b4bac4]">
                    {log.resourceType}
                    {log.resourceId ? `:${log.resourceId.slice(0, 12)}` : ""}
                  </td>
                  <td className="px-5 py-2.5 font-mono text-[12px] text-[#8b93a1]">
                    {JSON.stringify(log.metadata)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function OvCell({ label, value }: { label: string; value: number }) {
  return (
    <div className="px-5 py-4">
      <div className="text-[12px] text-[#8b93a1]">{label}</div>
      <div className="mt-1 font-mono text-[20px] font-medium tabular-nums text-[#f1f3f5]">{value}</div>
    </div>
  );
}
