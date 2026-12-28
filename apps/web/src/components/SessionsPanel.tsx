import { useEffect, useState, type FormEvent } from "react";
import { Check, CheckCircle2, Copy, KeyRound, LogOut, Mail, Plus, RefreshCw, Trash2 } from "lucide-react";
import {
  api,
  ApiError,
  formatCredits,
  type ApiKeyMetadata,
  type DevOutboxMessage,
  type PublicUser,
  type SessionInfo,
  type SystemConfigPayload,
  type WalletSummary,
} from "../api";
import { ConfirmDialog } from "./ConfirmDialog";
import { HelpCard } from "./HelpCard";

export function SessionsPanel({
  user,
  wallet,
  systemConfig,
  onSignedOut,
  onToast,
}: {
  user: PublicUser;
  wallet: WalletSummary | null;
  systemConfig?: SystemConfigPayload | null;
  onSignedOut: () => void;
  onToast?: (tone: "ok" | "error", msg: string) => void;
}) {
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKeyMetadata[]>([]);
  const [newKeyLabel, setNewKeyLabel] = useState("");
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const [resendingVerify, setResendingVerify] = useState(false);
  const [devMessages, setDevMessages] = useState<DevOutboxMessage[]>([]);

  const [handle, setHandle] = useState("");
  const [bio, setBio] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const isCreator = user.role === "developer" || user.role === "admin";

  async function load() {
    try {
      const [sRes, kRes] = await Promise.all([api.sessions(), api.listApiKeys()]);
      setSessions(sRes.sessions);
      setApiKeys(kRes.apiKeys);
      if (isCreator) {
        const prof = await api.getCreatorProfile();
        if (prof.profile) {
          setHandle(prof.profile.handle);
          setBio(prof.profile.bio);
          setWebsiteUrl(prof.profile.websiteUrl ?? "");
        }
      }
      if (systemConfig?.auth.devOutboxAvailable) {
        const ob = await api.devOutbox().catch(() => ({ messages: [] }));
        setDevMessages(ob.messages);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load account settings.");
    }
  }

  useEffect(() => {
    void load();
  }, [user.id]);

  async function createKey(e: FormEvent) {
    e.preventDefault();
    if (!newKeyLabel.trim()) return;
    try {
      const res = await api.createApiKey({ label: newKeyLabel.trim(), scopes: ["execute", "read"] });
      setRevealedKey(res.rawKey);
      setNewKeyLabel("");
      onToast?.("ok", "API key created. Copy it now — it will not be shown again.");
      await load();
    } catch (err) {
      onToast?.("error", err instanceof ApiError ? err.message : "Failed to create API key.");
    }
  }

  async function revokeKey(id: string) {
    try {
      await api.revokeApiKey(id);
      onToast?.("ok", "API key revoked.");
      await load();
    } catch (err) {
      onToast?.("error", err instanceof ApiError ? err.message : "Failed to revoke API key.");
    }
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.saveCreatorProfile({
        handle: handle.trim().toLowerCase(),
        bio: bio.trim(),
        websiteUrl: websiteUrl.trim() || null,
      });
      onToast?.("ok", `Creator profile @${handle.trim().toLowerCase()} saved.`);
    } catch (err) {
      onToast?.("error", err instanceof ApiError ? err.message : "Failed to save creator profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function revoke(sessionId: string, isCurrent: boolean) {
    try {
      await api.revokeSession(sessionId);
      if (isCurrent) {
        onSignedOut();
        return;
      }
      await load();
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
          Manage your identity, creator profile, hashed API keys, and active sessions.
        </p>
      </header>

      {error && (
        <div className="rounded-xl px-4 py-3 text-[13px] text-[#e8a3a3]" style={{ backgroundColor: "rgba(226,125,125,0.08)", boxShadow: "0 0 0 1px rgba(226,125,125,0.25)" }}>
          {error}
        </div>
      )}

      <div className="panel grid divide-y divide-white/[0.06] overflow-hidden rounded-xl md:grid-cols-2 md:divide-x md:divide-y-0">
        <div className="px-5 py-4">
          <div className="text-[12px] text-[#8b93a1]">Identity</div>
          <div className="mt-1.5 text-[16px] font-semibold text-[#f1f3f5]">{user.displayName}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[12px] text-[#b4bac4]">
            <span>{user.email}</span>
            {user.emailVerifiedAt ? (
              <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[#5cd68d]" style={{ backgroundColor: "rgba(92,214,141,0.1)" }}>
                <CheckCircle2 className="h-3 w-3" /> verified
              </span>
            ) : (
              <span className="rounded px-1.5 py-0.5 text-[11px] text-[#d8a75c]" style={{ backgroundColor: "rgba(216,167,92,0.12)" }}>
                unverified
              </span>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-[12px] text-[#8b93a1]">
            <span>role: {user.role}</span>
            {!user.emailVerifiedAt && (
              <button
                type="button"
                disabled={resendingVerify}
                onClick={async () => {
                  setResendingVerify(true);
                  try {
                    const res = await api.resendVerification();
                    onToast?.(
                      "ok",
                      res.mode === "dev_outbox"
                        ? "Verification email written to Dev Mail Outbox below."
                        : "Verification email sent.",
                    );
                    if (systemConfig?.auth.devOutboxAvailable) {
                      const ob = await api.devOutbox().catch(() => ({ messages: [] }));
                      setDevMessages(ob.messages);
                    }
                  } catch (err) {
                    onToast?.("error", err instanceof ApiError ? err.message : "Could not send verification email.");
                  } finally {
                    setResendingVerify(false);
                  }
                }}
                className="font-sans text-[12px] text-[#8db3d1] hover:underline disabled:opacity-50"
              >
                {resendingVerify ? "Sending…" : "Resend verification email"}
              </button>
            )}
          </div>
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

      {/* Creator Profile Editor */}
      {isCreator && (
        <section className="panel rounded-xl">
          <div className="border-b border-white/[0.06] px-5 py-3.5 text-[14px] font-semibold text-[#f1f3f5]">
            Public creator profile
          </div>
          <form onSubmit={saveProfile} className="grid gap-3 p-5 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-[12px] text-[#8b93a1]">Handle</span>
              <input
                required
                value={handle}
                onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                placeholder="ada-labs"
                className="field-input font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[12px] text-[#8b93a1]">Website URL (optional)</span>
              <input
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://example.com"
                className="field-input font-mono"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[12px] text-[#8b93a1]">Bio</span>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="What agent networks do you build?"
                className="field-input"
              />
            </label>
            <div className="sm:col-span-2 flex justify-end">
              <button type="submit" disabled={savingProfile} className="btn-primary disabled:opacity-50">
                {savingProfile ? "Saving…" : "Save creator profile"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Developer API Keys (SHA-256 hashed only) */}
      <section className="panel overflow-hidden rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-5 py-3.5">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[#f1f3f5]">
            <KeyRound className="h-4 w-4 text-[#8b93a1]" />
            <span>API keys</span>
            <HelpCard
              title="Hashed API Keys"
              badge="Auth"
              body="Use am_live_ keys as Bearer tokens when calling the Hosted Runtime (/v1/execute) from CLIs, backend services, or the Playground's Hosted Paid tab. Only the SHA-256 hash is stored—the raw key is shown once on creation."
              example="Authorization: Bearer am_live_..."
            />
          </div>
          <span className="text-[12px] text-[#8b93a1]">SHA-256 hashed · Works with Hosted Runtime</span>
        </div>

        <form onSubmit={createKey} className="flex flex-wrap gap-2 border-b border-white/[0.06] p-4">
          <input
            value={newKeyLabel}
            onChange={(e) => setNewKeyLabel(e.target.value)}
            placeholder="Key label (e.g. Local CLI or CI)"
            className="field-input min-w-[200px] flex-1"
          />
          <button type="submit" disabled={!newKeyLabel.trim()} className="btn-primary disabled:opacity-40">
            <Plus className="h-4 w-4 -ml-0.5" /> Create key
          </button>
        </form>

        {revealedKey && (
          <div className="border-b border-white/[0.06] bg-[#0e1013] px-5 py-3.5">
            <div className="text-[12px] font-medium text-[#d8a75c]">
              Copy this API key now — it cannot be retrieved again:
            </div>
            <div className="mt-2 flex items-center gap-2">
              <code className="flex-1 truncate rounded bg-[#0b0c0e] px-3 py-2 font-mono text-[12px] text-[#f1f3f5]">
                {revealedKey}
              </code>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(revealedKey);
                  setCopiedKey(true);
                  setTimeout(() => setCopiedKey(false), 1500);
                }}
                data-tooltip="Copy API key"
                style={{ cursor: "copy" }}
                className="btn-secondary min-h-[34px]"
              >
                {copiedKey ? <Check className="h-3.5 w-3.5 text-[#5cd68d]" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
        )}

        <div className="divide-y divide-white/[0.06]">
          {apiKeys.length === 0 ? (
            <div className="px-5 py-5 text-[13px] text-[#8b93a1]">No API keys created yet.</div>
          ) : (
            apiKeys.map((k) => (
              <div key={k.id} className="row-hover flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-[13px]">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[#f1f3f5]">{k.label}</span>
                    <code className="font-mono text-[12px] text-[#8b93a1]">{k.keyPrefix}…</code>
                    {k.revokedAt && <span className="font-mono text-[12px] text-[#e27d7d]">revoked</span>}
                  </div>
                  <div className="font-mono text-[12px] text-[#8b93a1]">
                    scopes: {k.scopes.join(", ")} · created {new Date(k.createdAt).toLocaleDateString()}
                  </div>
                </div>
                {!k.revokedAt && (
                  <button
                    type="button"
                    onClick={() =>
                      setPendingConfirm({
                        title: `Revoke API key "${k.label}"?`,
                        description:
                          "Any script or app using this API key will immediately lose access to the Hosted Runtime. This cannot be undone.",
                        confirmLabel: "Revoke key",
                        onConfirm: () => revokeKey(k.id),
                      })
                    }
                    className="btn-secondary min-h-[32px] px-2.5 text-[12px]"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Dev-only Outbox Inspector (only shown when backend advertises dev_outbox mode) */}
      {systemConfig?.auth.devOutboxAvailable && (
        <section className="panel overflow-hidden rounded-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-5 py-3.5">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-[#f1f3f5]">
              <Mail className="h-4 w-4 text-[#d8a75c]" />
              Dev Mail Outbox
              <span className="rounded px-1.5 py-0.5 font-mono text-[11px] text-[#d8a75c]" style={{ backgroundColor: "rgba(216,167,92,0.12)" }}>
                dev only
              </span>
            </div>
            <button
              type="button"
              onClick={async () => {
                const ob = await api.devOutbox().catch(() => ({ messages: [] }));
                setDevMessages(ob.messages);
              }}
              className="btn-secondary min-h-[30px] px-2.5 text-[12px]"
            >
              <RefreshCw className="h-3 w-3" /> Refresh
            </button>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {devMessages.length === 0 ? (
              <div className="px-5 py-4 text-[13px] text-[#8b93a1]">
                No emails captured in this dev session yet.
              </div>
            ) : (
              devMessages.map((m) => (
                <div key={m.id} className="space-y-1 px-5 py-3.5 text-[12px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-[#f1f3f5]">{m.subject}</span>
                    <span className="font-mono text-[#8b93a1]">to: {m.to}</span>
                  </div>
                  {m.actionUrl && (
                    <a href={m.actionUrl} className="block break-all font-mono text-[#8db3d1] hover:underline">
                      {m.actionUrl}
                    </a>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Active Sessions */}
      <section className="panel overflow-hidden rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-3.5">
          <h2 className="text-[14px] font-semibold text-[#f1f3f5]">Active sessions ({sessions.length})</h2>
          <button
            type="button"
            onClick={() =>
              setPendingConfirm({
                title: "Revoke all active sessions?",
                description:
                  "This signs you out on every device including this browser. You will need to sign in again.",
                confirmLabel: "Revoke all & sign out",
                onConfirm: () => logoutAll(),
              })
            }
            className="btn-secondary text-[#e8a3a3]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Revoke all
          </button>
        </div>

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
                onClick={() =>
                  setPendingConfirm({
                    title: s.isCurrent ? "Revoke your current session?" : "Revoke this session?",
                    description: s.isCurrent
                      ? "You are revoking the session you are currently using, which will sign you out immediately."
                      : `This will sign out "${s.userAgent || "Unknown client"}" (${s.ipAddress || "unknown IP"}).`,
                    confirmLabel: s.isCurrent ? "Revoke & sign out" : "Revoke session",
                    onConfirm: () => revoke(s.id, s.isCurrent),
                  })
                }
                className="btn-secondary min-h-[32px] px-2.5 text-[12px]"
              >
                <Trash2 className="h-3.5 w-3.5" /> Revoke
              </button>
            </div>
          ))}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title ?? ""}
        description={pendingConfirm?.description ?? ""}
        confirmLabel={pendingConfirm?.confirmLabel ?? "Confirm"}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          const action = pendingConfirm?.onConfirm;
          setPendingConfirm(null);
          if (action) void action();
        }}
      />
    </div>
  );
}
