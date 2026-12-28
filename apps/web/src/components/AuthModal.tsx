import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { api, ApiError, type PublicUser, type WalletSummary } from "../api";

interface AuthModalProps {
  initialMode?: "login" | "register";
  onClose: () => void;
  onAuthenticated: (user: PublicUser, wallet: WalletSummary | null) => void;
}

export function AuthModal({ initialMode = "login", onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<"consumer" | "developer">("developer");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res =
        mode === "login"
          ? await api.login({ email, password })
          : await api.register({ email, password, displayName, role });
      onAuthenticated(res.user, res.wallet);
      onClose();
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
        className="animate-modal-in panel w-full max-w-[420px] rounded-xl bg-[#121418] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.06] px-6 py-4">
          <h2 id="auth-modal-title" className="text-[15px] font-semibold text-[#f1f3f5]">
            {mode === "login" ? "Sign in" : "Create account"}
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
          <div className="grid grid-cols-2 rounded-lg bg-[#0b0c0e] p-1" style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.07)" }}>
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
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
              }}
              className={`min-h-[34px] rounded-md text-[13px] font-medium transition-colors duration-150 ${
                mode === "register" ? "bg-[#1d2128] text-[#f1f3f5]" : "text-[#8b93a1] hover:text-[#b4bac4]"
              }`}
            >
              Register
            </button>
          </div>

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

          <label className="block space-y-1.5">
            <span className="text-[12px] font-medium text-[#b4bac4]">Password</span>
            <input
              type="password"
              required
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              minLength={mode === "register" ? 10 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "register" ? "Min 10 chars, letter + number" : "••••••••••"}
              className="field-input"
            />
          </label>

          <button type="submit" disabled={submitting} className="btn-primary w-full min-h-[40px] disabled:opacity-50">
            {submitting ? "Authenticating…" : mode === "login" ? "Sign in" : "Create account"}
          </button>

          <p className="text-center text-[12px] text-[#8b93a1]">
            HttpOnly session cookie · SHA-256 hashed tokens
          </p>
        </form>
      </div>
    </div>
  );
}
