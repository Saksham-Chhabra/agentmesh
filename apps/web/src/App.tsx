import { useEffect, useState } from "react";
import {
  BarChart3,
  Bot,
  Boxes,
  Compass,
  CreditCard,
  LogOut,
  Menu,
  Play,
  Plug,
  Shield,
  UserCheck,
  X,
} from "lucide-react";
import {
  api,
  type HealthPayload,
  type ModelProviderDescriptor,
  type PublicUser,
  type StoredNetwork,
  type WalletSummary,
} from "./api";
import { AuthModal } from "./components/AuthModal";
import { AdminView } from "./components/AdminView";
import { BillingView } from "./components/BillingView";
import { DeveloperDashboardView } from "./components/DeveloperDashboardView";
import { MyAgentsView } from "./components/MyAgentsView";
import { OverviewView } from "./components/OverviewView";
import { PhasePlaceholder } from "./components/PhasePlaceholder";
import { PlaygroundView } from "./components/PlaygroundView";
import { SessionsPanel } from "./components/SessionsPanel";
import { StudioView } from "./components/StudioView";

type NavKey =
  | "discover"
  | "studio"
  | "my-agents"
  | "playground"
  | "integrations"
  | "billing"
  | "dashboard"
  | "account"
  | "admin";

const PRIMARY_NAV: Array<{
  key: NavKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: "discover", label: "Discover", icon: Compass },
  { key: "studio", label: "Studio", icon: Boxes },
  { key: "my-agents", label: "My Agents", icon: Bot },
  { key: "playground", label: "Playground", icon: Play },
  { key: "integrations", label: "Integrations", icon: Plug },
  { key: "billing", label: "Usage & Billing", icon: CreditCard },
  { key: "dashboard", label: "Developer Dashboard", icon: BarChart3 },
];

/** Monochrome geometric 3-node mesh emblem — pure product identity, zero AI gradient box. */
function MeshMark() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <rect width="24" height="24" rx="6" fill="#171a20" />
      <rect x="0.5" y="0.5" width="23" height="23" rx="5.5" stroke="rgba(255,255,255,0.12)" />
      <path d="M12 6.8L7.2 15.8M12 6.8l4.8 9M8.5 16.5h7" stroke="#8b93a1" strokeWidth="1.25" strokeLinecap="round" />
      <circle cx="12" cy="6.5" r="1.9" fill="#f1f3f5" />
      <circle cx="7" cy="16.5" r="1.9" fill="#f1f3f5" />
      <circle cx="17" cy="16.5" r="1.9" fill="#f1f3f5" />
    </svg>
  );
}

export function App() {
  const [active, setActive] = useState<NavKey>("discover");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authModal, setAuthModal] = useState<"login" | "register" | null>(null);

  const [user, setUser] = useState<PublicUser | null>(null);
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [manifest, setManifest] = useState<Record<string, unknown> | null>(null);
  const [providers, setProviders] = useState<ModelProviderDescriptor[]>([]);
  const [apiError, setApiError] = useState<string | null>(null);
  const [editingNetwork, setEditingNetwork] = useState<StoredNetwork | null>(null);
  const [playgroundSlug, setPlaygroundSlug] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [h, m, models, sess] = await Promise.all([
          api.health(),
          api.manifest(),
          api.models(),
          api.session(),
        ]);
        if (cancelled) return;
        setHealth(h);
        setManifest(m);
        setProviders(models.providers);
        setUser(sess.authenticated ? sess.user : null);
        setWallet(sess.authenticated ? sess.wallet : null);
        setApiError(null);
      } catch (err) {
        if (cancelled) return;
        setApiError(err instanceof Error ? err.message : "Failed to connect to API");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setUser(null);
    setWallet(null);
    if (active === "account" || active === "admin") setActive("discover");
  }

  function renderMain() {
    switch (active) {
      case "discover":
        return (
          <OverviewView
            health={health}
            manifest={manifest}
            providers={providers}
            apiError={apiError}
            user={user}
            onNavigate={(k) => setActive(k as NavKey)}
            onRunNetwork={(slug) => {
              setPlaygroundSlug(slug);
              setActive("playground");
            }}
          />
        );
      case "integrations":
        return (
          <div className="animate-view-in space-y-6">
            <header className="space-y-1.5">
              <h1 className="display-title text-[28px] font-semibold text-[#f1f3f5]">
                Integrations & Manifest
              </h1>
              <p className="body-copy text-[14px] text-[#8b93a1]">
                Live payload served at{" "}
                <code className="font-mono text-[13px] text-[#b4bac4]">
                  /.well-known/agent-manifest.json
                </code>{" "}
                with <code className="font-mono text-[13px] text-[#b4bac4]">Access-Control-Allow-Origin: *</code>.
              </p>
            </header>
            <div className="panel overflow-x-auto rounded-xl bg-[#0e1013] p-5">
              <pre className="font-mono text-[12px] leading-relaxed text-[#b4bac4]">
                {manifest
                  ? JSON.stringify(manifest, null, 2)
                  : "Manifest unavailable — ensure @agentmesh/api is running on port 4000."}
              </pre>
            </div>
            <PhasePlaceholder
              title="MCP Tool Gateway & Cross-Origin Bridges"
              phase="Phase 5 & Phase 8"
              summary="Discover and authorize external Model Context Protocol servers, manage write confirmations, and test peer-network consent flows."
              deliverables={[
                "MCP tool schema inspection & runtime validation",
                "Explicit confirmation for write operations",
                "Cross-origin peer loading acceptance tests",
                "sly_data private-context stripping checks",
              ]}
            />
          </div>
        );
      case "studio":
        if (!user) {
          return (
            <div className="animate-view-in panel rounded-xl px-6 py-12 text-center">
              <h1 className="text-[18px] font-semibold text-[#f1f3f5]">Sign in to open Agent Studio</h1>
              <p className="mx-auto mt-1.5 max-w-[46ch] text-[13px] text-[#8b93a1]">
                Creating and compiling Neuro SAN agent networks requires a developer or admin account.
              </p>
              <button
                type="button"
                onClick={() => setAuthModal("register")}
                className="btn-primary mt-5"
              >
                Create developer account
              </button>
            </div>
          );
        }
        if (user.role === "consumer") {
          return (
            <div className="animate-view-in panel rounded-xl px-6 py-8">
              <h1 className="text-[16px] font-semibold text-[#f1f3f5]">Developer role required</h1>
              <p className="mt-1.5 text-[13px] text-[#8b93a1]">
                Your account currently holds the <code className="font-mono text-[#d8a75c]">consumer</code> role.
                Switch to a <code className="font-mono text-[#b4bac4]">developer</code> account to author networks.
              </p>
            </div>
          );
        }
        return (
          <StudioView
            key={editingNetwork?.id ?? "new"}
            initialNetwork={editingNetwork}
            onSaved={(saved) => setEditingNetwork(saved)}
          />
        );
      case "my-agents":
        if (!user || user.role === "consumer") {
          return (
            <div className="animate-view-in panel rounded-xl px-6 py-12 text-center">
              <h1 className="text-[18px] font-semibold text-[#f1f3f5]">My Agents</h1>
              <p className="mx-auto mt-1.5 max-w-[46ch] text-[13px] text-[#8b93a1]">
                Sign in with a developer account to manage drafts, publish immutable WWAW versions, and inspect manifests.
              </p>
              {!user && (
                <button
                  type="button"
                  onClick={() => setAuthModal("login")}
                  className="btn-primary mt-5"
                >
                  Sign in
                </button>
              )}
            </div>
          );
        }
        return (
          <MyAgentsView
            onCreateNew={() => {
              setEditingNetwork(null);
              setActive("studio");
            }}
            onEdit={(net) => {
              setEditingNetwork(net);
              setActive("studio");
            }}
            onTestInPlayground={(slug) => {
              setPlaygroundSlug(slug);
              setActive("playground");
            }}
          />
        );
      case "playground":
        return <PlaygroundView initialSlug={playgroundSlug} />;
      case "billing":
        return user ? (
          <BillingView user={user} />
        ) : (
          <div className="animate-view-in panel rounded-xl px-6 py-12 text-center">
            <h1 className="text-[18px] font-semibold text-[#f1f3f5]">Usage & Billing</h1>
            <p className="mx-auto mt-1.5 max-w-[46ch] text-[13px] text-[#8b93a1]">
              Sign in to view your Mesh Credits wallet, active holds, transaction ledger, and creator earnings.
            </p>
            <button type="button" onClick={() => setAuthModal("login")} className="btn-primary mt-5">
              Sign in
            </button>
          </div>
        );
      case "dashboard":
        if (!user || user.role === "consumer") {
          return (
            <div className="animate-view-in panel rounded-xl px-6 py-12 text-center">
              <h1 className="text-[18px] font-semibold text-[#f1f3f5]">Developer Dashboard</h1>
              <p className="mx-auto mt-1.5 max-w-[46ch] text-[13px] text-[#8b93a1]">
                Sign in with a developer or admin account to inspect execution statistics, token usage, and earnings.
              </p>
              {!user && (
                <button type="button" onClick={() => setAuthModal("login")} className="btn-primary mt-5">
                  Sign in
                </button>
              )}
            </div>
          );
        }
        return <DeveloperDashboardView />;
      case "account":
        return user ? (
          <SessionsPanel
            user={user}
            wallet={wallet}
            onSignedOut={() => {
              setUser(null);
              setWallet(null);
              setActive("discover");
            }}
          />
        ) : null;
      case "admin":
        return user?.role === "admin" ? <AdminView currentUserId={user.id} /> : null;
    }
  }

  const activeTitle =
    PRIMARY_NAV.find((n) => n.key === active)?.label ??
    (active === "admin" ? "Admin Governance" : "Account & Sessions");

  return (
    <div className="flex min-h-screen bg-[#0b0c0e] text-[#f1f3f5]">
      {/* Desktop Sidebar — single clean vertical spine */}
      <aside className="hidden w-[236px] shrink-0 flex-col border-r border-white/[0.06] bg-[#0e1013] lg:flex">
        <div className="flex h-14 items-center gap-2.5 px-5">
          <MeshMark />
          <span className="text-[14px] font-semibold tracking-[-0.015em] text-[#f1f3f5]">
            AgentMesh
          </span>
        </div>

        <nav aria-label="Primary" className="flex-1 space-y-0.5 px-3 py-2">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.key;
            return (
              <button
                key={item.key}
                type="button"
                data-active={isActive}
                onClick={() => setActive(item.key)}
                className={`nav-item flex min-h-[38px] w-full items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium ${
                  isActive ? "bg-[#1a1e25] text-[#f1f3f5]" : "text-[#8b93a1]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? "text-[#f1f3f5]" : "text-[#6d7584]"
                  }`}
                />
                {item.label}
              </button>
            );
          })}

          {user && (
            <div className="mt-4 space-y-0.5 border-t border-white/[0.06] pt-3">
              <button
                type="button"
                data-active={active === "account"}
                onClick={() => setActive("account")}
                className={`nav-item flex min-h-[38px] w-full items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium ${
                  active === "account" ? "bg-[#1a1e25] text-[#f1f3f5]" : "text-[#8b93a1]"
                }`}
              >
                <UserCheck className="h-4 w-4 shrink-0 text-[#6d7584]" />
                Account & Sessions
              </button>
              {user.role === "admin" && (
                <button
                  type="button"
                  data-active={active === "admin"}
                  onClick={() => setActive("admin")}
                  className={`nav-item flex min-h-[38px] w-full items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium ${
                    active === "admin" ? "bg-[#1a1e25] text-[#f1f3f5]" : "text-[#8b93a1]"
                  }`}
                >
                  <Shield className="h-4 w-4 shrink-0 text-[#6d7584]" />
                  Admin Governance
                </button>
              )}
            </div>
          )}
        </nav>

        {/* Single calm account control — no competing purple bar or duplicate header CTA */}
        <div className="border-t border-white/[0.06] p-3">
          {user ? (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-[#121418] px-3 py-2" style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}>
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium text-[#f1f3f5]">{user.displayName}</div>
                <div className="font-mono text-[12px] text-[#8b93a1]">{user.role}</div>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#8b93a1] transition-colors duration-150 hover:bg-white/[0.07] hover:text-[#f1f3f5]"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModal("login")}
              className="btn-secondary w-full min-h-[38px]"
            >
              Sign in
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="animate-overlay-in fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
          />
          <div className="animate-modal-in relative z-10 flex w-[264px] flex-col border-r border-white/[0.08] bg-[#0e1013] p-3">
            <div className="mb-3 flex items-center justify-between px-2">
              <div className="flex items-center gap-2">
                <MeshMark />
                <span className="text-[14px] font-semibold text-[#f1f3f5]">AgentMesh</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-[#8b93a1]"
                aria-label="Close navigation"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-0.5">
              {PRIMARY_NAV.map((item) => {
                const Icon = item.icon;
                const isActive = active === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setActive(item.key);
                      setMobileOpen(false);
                    }}
                    className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium ${
                      isActive ? "bg-[#1a1e25] text-[#f1f3f5]" : "text-[#8b93a1]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </div>
            <div className="border-t border-white/[0.06] pt-3">
              {!user ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    setAuthModal("login");
                  }}
                  className="btn-primary w-full min-h-[44px]"
                >
                  Sign in
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    void handleLogout();
                  }}
                  className="btn-secondary w-full min-h-[44px]"
                >
                  Sign out
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-white/[0.06] bg-[#0b0c0e]/95 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-md text-[#b4bac4] hover:bg-white/[0.06] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-[13px] font-medium text-[#b4bac4]">{activeTitle}</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-2 font-mono text-[12px] text-[#b4bac4]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  health?.status === "ok" ? "bg-[#5cd68d]" : "bg-[#e27d7d]"
                }`}
              />
              {health?.status === "ok" ? "API online" : "API offline"}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1120px] flex-1 px-5 py-7 lg:px-8 lg:py-9">
          {renderMain()}
        </main>
      </div>

      {authModal && (
        <AuthModal
          initialMode={authModal}
          onClose={() => setAuthModal(null)}
          onAuthenticated={(u, w) => {
            setUser(u);
            setWallet(w);
          }}
        />
      )}
    </div>
  );
}
