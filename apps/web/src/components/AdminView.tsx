import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api, ApiError, type AuditLogEntry, type PublicUser, type UserRole } from "../api";

export function AdminView({ currentUserId }: { currentUserId: string }) {
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [overview, setOverview] = useState<Awaited<ReturnType<typeof api.adminOverview>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"users" | "audit">("users");

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [uRes, aRes, ov] = await Promise.all([
        api.adminUsers(),
        api.adminAuditLogs(),
        api.adminOverview(),
      ]);
      setUsers(uRes.items);
      setAuditLogs(aRes.items);
      setOverview(ov);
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
    setError(null);
    try {
      await api.adminUpdateRole(userId, role);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update role.");
    }
  }

  return (
    <div className="animate-view-in space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="display-title text-[28px] font-semibold text-[#f1f3f5]">Admin Governance</h1>
          <p className="body-copy text-[14px] text-[#8b93a1]">
            Server-enforced RBAC, platform usage overview, and sanitized audit trail.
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

      <div className="flex gap-1 border-b border-white/[0.06]">
        <button
          type="button"
          onClick={() => setTab("users")}
          className={`border-b-2 px-3 py-2 text-[13px] font-medium transition-colors ${
            tab === "users" ? "border-[#f1f3f5] text-[#f1f3f5]" : "border-transparent text-[#8b93a1] hover:text-[#b4bac4]"
          }`}
        >
          Users ({users.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("audit")}
          className={`border-b-2 px-3 py-2 text-[13px] font-medium transition-colors ${
            tab === "audit" ? "border-[#f1f3f5] text-[#f1f3f5]" : "border-transparent text-[#8b93a1] hover:text-[#b4bac4]"
          }`}
        >
          Audit logs ({auditLogs.length})
        </button>
      </div>

      {tab === "users" ? (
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
                    {u.id === currentUserId && (
                      <span className="ml-2 font-mono text-[12px] text-[#8b93a1]">(you)</span>
                    )}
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
      ) : (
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
