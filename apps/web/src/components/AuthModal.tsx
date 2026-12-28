import { useState, type FormEvent } from "react";
import { CheckCircle2, X } from "lucide-react";
import { api, ApiError, type PublicUser, type SystemConfigPayload, type WalletSummary } from "../api";

export type AuthModalMode = "login" | "register" | "forgot" | "reset" | "verify";

interface AuthModalProps {
  initialMode?: AuthModalMode;
  initialToken?: string;
  systemConfig?: SystemConfigPayload | null;
  onClose: () => void;
  onAuthenticated: (user: PublicUser, wallet: WalletSummary | null) => void;
  onToast?: (tone: "ok" | "error" | "info", msg: string) => void;
}

export function AuthModal({
  initialMode = "login",
  initialToken = "",
  systemConfig,
  onClose,
  onAuthenticated,
  onToast,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<"consumer" | "developer">("developer");
  const [token, setToken] = useState(initialToken);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const titleMap: Record<AuthModalMode, string> = {
    login: "Sign in",
    register: "Create account",
    forgot: "Reset password",
    reset: "Choose new password",
    verify: "Verify email",
  };

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      if (mode === "login") {
        const res = await api.login({ email, password });
        onAuthenticated(res.user, res.wallet);
        onClose();
      } else if (mode === "register") {
        const res = await api.register({ email, password, displayName, role });
        onAuthenticated(res.user, res.wallet);
        onToast?.(
          "info",
          systemConfig?.auth.devOutboxAvailable
            ? "Account created. Open Account → Dev Mail Outbox to verify your email."
            : "Account created. Check your inbox to verify your email address.",
        );
        onClose();
      } else if (mode === "forgot") {
        const res = await api.forgotPassword(email);
        setNotice(
          systemConfig?.auth.devOutboxAvailable
            ? `${res.message} (DEV: inspect GET /api/v1/dev/outbox or Account → Dev Mail Outbox.)`
            : res.message,
        );
      } else if (mode === "reset") {
        await api.resetPassword({ token: token.trim(), newPassword: password });
        setNotice("Password updated and all previous sessions were revoked. Sign in with your new password.");
        setPassword("");
        setMode("login");
      } else if (mode === "verify") {
        const res = await api.verifyEmail(token.trim());
        setNotice(`Email verified for ${res.user.email}.`);
        onToast?.("ok", "Email address verified.");
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Unable to reach AgentMesh Control Plane API.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="animate-overlay-in fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[6px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="animate-modal-in panel w-full max-w-[430px] rounded-xl bg-[#121418] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.06] px-6 py-4">
          <h2 id="auth-modal-title" className="text-[15px] font-semibold text-[#f1f3f5]">
            {titleMap[mode]}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#8b93a1] transition-colors duration-150 hover:bg-white/[0.06] hover:text-[#f1f3f5]"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {(mode === "login" || mode === "register") && (
            <div className="grid grid-cols-2 rounded-lg bg-[#0b0c0e] p-1" style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.07)" }}>
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                  setNotice(null);
                }}
                className={`min-h-[34px] rounded-md text-[13px] font-medium transition-colors duration-150 ${
                  mode === "login" ? "bg-[#1d2128] text-[#f1f3f5]" : "text-[#8b93a1] hover:text-[#b4bac4]"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                  setNotice(null);
                }}
                className={`min-h-[34px] rounded-md text-[13px] font-medium transition-colors duration-150 ${
                  mode === "register" ? "bg-[#1d2128] text-[#f1f3f5]" : "text-[#8b93a1] hover:text-[#b4bac4]"
                }`}
              >
                Register
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg px-3.5 py-2.5 text-[13px] text-[#e8a3a3]"
              style={{
                backgroundColor: "rgba(226, 125, 125, 0.09)",
                boxShadow: "0 0 0 1px rgba(226, 125, 125, 0.25)",
              }}
            >
              {error}
            </div>
          )}

          {notice && (
            <div
              className="flex items-start gap-2 rounded-lg px-3.5 py-2.5 text-[13px] text-[#8be0ad]"
              style={{
                backgroundColor: "rgba(92, 214, 141, 0.08)",
                boxShadow: "0 0 0 1px rgba(92, 214, 141, 0.25)",
              }}
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {mode === "register" && (
            <>
              <label className="block space-y-1.5">
                <span className="text-[12px] font-medium text-[#b4bac4]">Display name</span>
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ada Lovelace"
                  className="field-input"
                />
              </label>

              <div className="space-y-1.5">
                <span className="text-[12px] font-medium text-[#b4bac4]">Account role</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRole("consumer")}
                    className={`min-h-[56px] rounded-lg px-3 py-2 text-left transition-colors duration-150 ${
                      role === "consumer"
                        ? "bg-[#1d2128] text-[#f1f3f5]"
                        : "bg-[#0e1013] text-[#8b93a1] hover:text-[#b4bac4]"
                    }`}
                    style={{
                      boxShadow:
                        role === "consumer"
                          ? "0 0 0 1px rgba(241,243,245,0.45)"
                          : "0 0 0 1px rgba(255,255,255,0.08)",
                    }}
                  >
                    <div className="text-[13px] font-medium">Consumer</div>
                    <div className="text-[12px] text-[#8b93a1]">Discover & run</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole("developer")}
                    className={`min-h-[56px] rounded-lg px-3 py-2 text-left transition-colors duration-150 ${
                      role === "developer"
                        ? "bg-[#1d2128] text-[#f1f3f5]"
                        : "bg-[#0e1013] text-[#8b93a1] hover:text-[#b4bac4]"
                    }`}
                    style={{
                      boxShadow:
                        role === "developer"
                          ? "0 0 0 1px rgba(241,243,245,0.45)"
                          : "0 0 0 1px rgba(255,255,255,0.08)",
                    }}
                  >
                    <div className="text-[13px] font-medium">Developer</div>
                    <div className="text-[12px] text-[#8b93a1]">Build & publish</div>
                  </button>
                </div>
              </div>
            </>
          )}

          {(mode === "login" || mode === "register" || mode === "forgot") && (
            <label className="block space-y-1.5">
              <span className="text-[12px] font-medium text-[#b4bac4]">Email</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="field-input"
              />
            </label>
          )}

          {(mode === "verify" || mode === "reset") && (
            <label className="block space-y-1.5">
              <span className="text-[12px] font-medium text-[#b4bac4]">One-time token</span>
              <input
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste token from email link"
                className="field-input font-mono text-[12px]"
              />
            </label>
          )}

          {(mode === "login" || mode === "register" || mode === "reset") && (
            <label className="block space-y-1.5">
              <span className="flex items-center justify-between text-[12px] font-medium text-[#b4bac4]">
                <span>{mode === "reset" ? "New password" : "Password"}</span>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("forgot");
                      setError(null);
                      setNotice(null);
                    }}
                    className="font-normal text-[#8db3d1] hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </span>
              <input
                type="password"
                required
                autoComplete={mode === "register" || mode === "reset" ? "new-password" : "current-password"}
                minLength={mode === "register" || mode === "reset" ? 10 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "register" || mode === "reset" ? "Min 10 chars, letter + number" : "••••••••••"}
                className="field-input"
              />
            </label>
          )}

          <button type="submit" disabled={submitting} className="btn-primary w-full min-h-[40px] disabled:opacity-50">
            {submitting
              ? "Working…"
              : mode === "login"
                ? "Sign in"
                : mode === "register"
                  ? "Create account"
                  : mode === "forgot"
                    ? "Send reset link"
                    : mode === "reset"
                      ? "Update password"
                      : "Confirm email"}
          </button>

          {mode !== "login" && mode !== "register" && (
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
                setNotice(null);
              }}
              className="w-full text-center text-[12px] text-[#8b93a1] hover:text-[#f1f3f5]"
            >
              Back to sign in
            </button>
          )}

          {mode === "login" && systemConfig?.auth.devSeedEnabled && systemConfig.auth.devSeedEmails.length > 0 && (
            <div className="rounded-lg bg-[#0e1013] p-3 text-[12px]" style={{ boxShadow: "0 0 0 1px rgba(216,167,92,0.22)" }}>
              <div className="font-medium text-[#d8a75c]">Development seed accounts</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {systemConfig.auth.devSeedEmails.map((seedEmail) => (
                  <button
                    key={seedEmail}
                    type="button"
                    onClick={() => setEmail(seedEmail)}
                    className="rounded bg-[#171a20] px-2 py-1 font-mono text-[11px] text-[#b4bac4] hover:text-[#f1f3f5]"
                  >
                    {seedEmail.split("@")[0]}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-[#8b93a1]">
                Uses backend <code className="font-mono">DEV_SEED_PASSWORD</code>. Hard-disabled in production.
              </p>
            </div>
          )}

          <p className="text-center text-[12px] text-[#8b93a1]">
            HttpOnly session cookie · SHA-256 hashed tokens
          </p>
        </form>
      </div>
    </div>
  );
}
