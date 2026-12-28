import { useEffect, useState } from "react";
import { LogOut, Trash2 } from "lucide-react";
import { api, ApiError, formatCredits, type PublicUser, type SessionInfo, type WalletSummary } from "../api";

export function SessionsPanel({
  user,
  wallet,
  onSignedOut,
}: {
  user: PublicUser;
  wallet: WalletSummary | null;
  onSignedOut: () => void;
}) {
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function loadSessions() {
    try {
      const res = await api.sessions();
      setSessions(res.sessions);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load active sessions.");
    }
  }

  useEffect(() => {
    void loadSessions();
  }, []);

  async function revoke(sessionId: string, isCurrent: boolean) {
    try {
      await api.revokeSession(sessionId);
      if (isCurrent) {
        onSignedOut();
        return;
      }
      await loadSessions();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not revoke session.");
    }
  }

  async function logoutAll() {
    try {
      await api.logoutAll();
      onSignedOut();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not revoke all sessions.");
    }
  }

  return (
    <div className="animate-view-in space-y-6">
      <header className="space-y-1.5">
        <h1 className="display-title text-[28px] font-semibold text-[#f1f3f5]">Account & Sessions</h1>
        <p className="body-copy text-[14px] text-[#8b93a1]">
          Manage active HttpOnly sessions and inspect your role and wallet balance.
        </p>
      </header>

      <div className="panel grid divide-y divide-white/[0.06] overflow-hidden rounded-xl md:grid-cols-2 md:divide-x md:divide-y-0">
        <div className="px-5 py-4">
          <div className="text-[12px] text-[#8b93a1]">Identity</div>
          <div className="mt-1.5 text-[16px] font-semibold text-[#f1f3f5]">{user.displayName}</div>
          <div className="mt-0.5 font-mono text-[12px] text-[#b4bac4]">{user.email}</div>
          <div className="mt-2 font-mono text-[12px] text-[#8b93a1]">role: {user.role}</div>
        </div>
        <div className="px-5 py-4">
          <div className="text-[12px] text-[#8b93a1]">Mesh Credits</div>
          <div className="mt-1.5 font-mono text-[20px] font-medium tabular-nums text-[#f1f3f5]">
            {wallet ? formatCredits(wallet.availableMicrocredits) : "0.0000"}{" "}
            <span className="text-[13px] text-[#8b93a1]">MESH</span>
          </div>
          <p className="mt-1 text-[12px] text-[#8b93a1]">Backend-authoritative ledger.</p>
        </div>
      </div>

      <section className="panel overflow-hidden rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-3.5">
          <h2 className="text-[14px] font-semibold text-[#f1f3f5]">Active sessions ({sessions.length})</h2>
          <button type="button" onClick={() => void logoutAll()} className="btn-secondary text-[#e8a3a3]">
            <LogOut className="h-3.5 w-3.5" />
            Revoke all
          </button>
        </div>

        {error && (
          <div className="m-4 rounded-lg px-3 py-2 text-[12px] text-[#e8a3a3]" style={{ backgroundColor: "rgba(226,125,125,0.08)" }}>
            {error}
          </div>
        )}

        <div className="divide-y divide-white/[0.06]">
          {sessions.map((s) => (
            <div key={s.id} className="row-hover flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-[13px]">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 font-medium text-[#f1f3f5]">
                  <span className="truncate">{s.userAgent || "Unknown client"}</span>
                  {s.isCurrent && <span className="font-mono text-[12px] text-[#5cd68d]">current</span>}
                </div>
                <div className="font-mono text-[12px] text-[#8b93a1]">
                  {s.ipAddress || "unknown"} · created {new Date(s.createdAt).toLocaleString()}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void revoke(s.id, s.isCurrent)}
                className="btn-secondary min-h-[32px] px-2.5 text-[12px]"
              >
                <Trash2 className="h-3.5 w-3.5" /> Revoke
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
