import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Bot,
  Boxes,
  Compass,
  CreditCard,
  Globe,
  LogOut,
  Menu,
  Play,
  Plug,
  Search,
  Shield,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import {
  api,
  type HealthPayload,
  type ModelProviderDescriptor,
  type PublicUser,
  type StoredNetwork,
  type SystemConfigPayload,
  type WalletSummary,
} from "./api";
import { AdminView } from "./components/AdminView";
import { AuthModal, type AuthModalMode } from "./components/AuthModal";
import { BillingView } from "./components/BillingView";
import { CommandPalette, type PaletteCommand } from "./components/CommandPalette";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { CreatorProfileView } from "./components/CreatorProfileView";
import { DeveloperDashboardView } from "./components/DeveloperDashboardView";
import { IntegrationsView } from "./components/IntegrationsView";
import { LandingPage } from "./components/LandingPage";
import { MarketplaceSection } from "./components/MarketplaceSection";
import { MyAgentsView } from "./components/MyAgentsView";
import { OverviewView } from "./components/OverviewView";
import { PlaygroundView } from "./components/PlaygroundView";
import { SessionsPanel } from "./components/SessionsPanel";
import { StudioView } from "./components/StudioView";
import { ToastStack, type ToastItem } from "./components/Toast";
import { tooltips } from "./lib/hover-intent.js";

type NavKey =
  | "landing"
  | "discover"
  | "public-agents"
  | "paid-agents"
  | "studio"
  | "my-agents"
  | "playground"
  | "integrations"
  | "billing"
  | "dashboard"
  | "account"
  | "admin"
  | "creator";

interface NavItemDef {
  key: NavKey;
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CONSUMER_NAV: NavItemDef[] = [
  { key: "discover", label: "Discover", path: "/discover", icon: Compass },
  { key: "public-agents", label: "Public Agents", path: "/public-agents", icon: Globe },
  { key: "paid-agents", label: "Paid Agents", path: "/paid-agents", icon: Sparkles },
  { key: "playground", label: "Playground", path: "/playground", icon: Play },
  { key: "billing", label: "Usage & Billing", path: "/billing", icon: CreditCard },
];

const DEVELOPER_NAV: NavItemDef[] = [
  { key: "discover", label: "Discover", path: "/discover", icon: Compass },
  { key: "studio", label: "Studio", path: "/studio", icon: Boxes },
  { key: "my-agents", label: "My Agents", path: "/my-agents", icon: Bot },
  { key: "playground", label: "Playground", path: "/playground", icon: Play },
  { key: "integrations", label: "Integrations", path: "/integrations", icon: Plug },
  { key: "billing", label: "Usage & Billing", path: "/billing", icon: CreditCard },
  { key: "dashboard", label: "Developer Dashboard", path: "/dashboard", icon: BarChart3 },
];

const ALL_NAV_BY_KEY = new Map<NavKey, NavItemDef>(
  [...CONSUMER_NAV, ...DEVELOPER_NAV].map((item) => [item.key, item]),
);

function parseRoute(pathname: string): { key: NavKey; creatorHandle?: string; chatThreadId?: string } {
  if (pathname.startsWith("/creators/")) {
    return { key: "creator", creatorHandle: decodeURIComponent(pathname.slice("/creators/".length)) };
  }
  if (pathname.startsWith("/playground/")) {
    const id = decodeURIComponent(pathname.slice("/playground/".length)).replace(/\/+$/, "");
    return { key: "playground", chatThreadId: id || undefined };
  }
  if (pathname === "/discover") return { key: "discover" };
  if (pathname === "/home" || pathname === "/landing") return { key: "landing" };
  if (pathname === "/public-agents") return { key: "public-agents" };
  if (pathname === "/paid-agents") return { key: "paid-agents" };
  if (pathname === "/studio") return { key: "studio" };
  if (pathname === "/my-agents") return { key: "my-agents" };
  if (pathname === "/playground") return { key: "playground" };
  if (pathname === "/integrations") return { key: "integrations" };
  if (pathname === "/billing") return { key: "billing" };
  if (pathname === "/dashboard") return { key: "dashboard" };
  if (pathname === "/account") return { key: "account" };
  if (pathname === "/admin") return { key: "admin" };
  return { key: "landing" };
}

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
  const initialRoute = parseRoute(window.location.pathname);
  const [active, setActive] = useState<NavKey>(initialRoute.key);
  const [creatorHandle, setCreatorHandle] = useState<string | null>(initialRoute.creatorHandle ?? null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authModal, setAuthModal] = useState<AuthModalMode | null>(() => {
    if (window.location.pathname === "/verify-email") return "verify";
    if (window.location.pathname === "/reset-password") return "reset";
    return null;
  });
  const [authModalToken] = useState<string>(() => {
    return new URLSearchParams(window.location.search).get("token") ?? "";
  });
  const [systemConfig, setSystemConfig] = useState<SystemConfigPayload | null>(null);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [user, setUser] = useState<PublicUser | null>(null);
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [manifest, setManifest] = useState<Record<string, unknown> | null>(null);
  const [providers, setProviders] = useState<ModelProviderDescriptor[]>([]);
  const [apiError, setApiError] = useState<string | null>(null);
  const [editingNetwork, setEditingNetwork] = useState<StoredNetwork | null>(null);
  const [playgroundSlug, setPlaygroundSlug] = useState<string | null>(null);
  const [playgroundThreadId, setPlaygroundThreadId] = useState<string | null>(
    initialRoute.chatThreadId ?? null,
  );

  const isCreatorOrAdmin = user?.role === "developer" || user?.role === "admin";
  const primaryNav = isCreatorOrAdmin ? DEVELOPER_NAV : CONSUMER_NAV;

  const navigate = useCallback((key: NavKey, opts?: { handle?: string; chatId?: string | null; replace?: boolean }) => {
    setActive(key);
    let path = "/";
    if (key === "landing") path = "/";
    else if (key === "discover") path = "/discover";
    else if (key === "creator" && opts?.handle) {
      setCreatorHandle(opts.handle);
      path = `/creators/${encodeURIComponent(opts.handle)}`;
    } else if (key === "playground") {
      if (opts && "chatId" in opts) {
        setPlaygroundThreadId(opts.chatId ?? null);
        path = opts.chatId ? `/playground/${encodeURIComponent(opts.chatId)}` : "/playground";
      } else {
        setPlaygroundThreadId(null);
        path = "/playground";
      }
    } else if (key === "account") path = "/account";
    else if (key === "admin") path = "/admin";
    else path = ALL_NAV_BY_KEY.get(key)?.path ?? "/discover";

    if (window.location.pathname !== path) {
      if (opts?.replace) window.history.replaceState({}, "", path);
      else window.history.pushState({}, "", path);
    }
  }, []);

  const pushToast = useCallback((tone: "ok" | "error" | "info", message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const handle = tooltips(document, { delay: 500, skip: 300, grace: 100 });
    return () => handle.destroy();
  }, []);

  useEffect(() => {
    const onPop = () => {
      const parsed = parseRoute(window.location.pathname);
      setActive(parsed.key);
      if (parsed.creatorHandle) setCreatorHandle(parsed.creatorHandle);
      setPlaygroundThreadId(parsed.key === "playground" ? (parsed.chatThreadId ?? null) : null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [h, m, models, sess, sysCfg] = await Promise.all([
          api.health(),
          api.manifest(),
          api.models(),
          api.session(),
          api.systemConfig().catch(() => null),
        ]);
        if (cancelled) return;
        setHealth(h);
        setManifest(m);
        setProviders(models.providers);
        setSystemConfig(sysCfg);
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

  const commands = useMemo<PaletteCommand[]>(() => {
    const base: PaletteCommand[] = primaryNav.map((n) => ({
      id: `nav-${n.key}`,
      label: n.label,
      group: "Navigation",
      hint: n.path,
      action: () => navigate(n.key),
    }));
    if (user) {
      base.push({
        id: "nav-account",
        label: "Account, Creator Profile & API Keys",
        group: "Account",
        hint: "/account",
        action: () => navigate("account"),
      });
      if (user.role === "admin") {
        base.push({
          id: "nav-admin",
          label: "Admin Governance",
          group: "Admin",
          hint: "/admin",
          action: () => navigate("admin"),
        });
      }
    }
    return base;
  }, [navigate, primaryNav, user]);

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setUser(null);
    setWallet(null);
    if (active === "account" || active === "admin") navigate("discover");
    pushToast("info", "Signed out.");
  }

  function renderMain() {
    switch (active) {
      case "landing":
        return null;
      case "discover":
        return (
          <OverviewView
            health={health}
            manifest={manifest}
            providers={providers}
            apiError={apiError}
            user={user}
            onNavigate={(k) => navigate(k as NavKey)}
            onRunNetwork={(slug) => {
              setPlaygroundSlug(slug);
              navigate("playground");
            }}
            onOpenCreator={(handle) => navigate("creator", { handle })}
          />
        );
      case "public-agents":
        return (
          <div className="animate-view-in space-y-6">
            <header className="space-y-1.5">
              <h1 className="display-title text-[28px] font-semibold text-[#f1f3f5]">Public Agents</h1>
              <p className="body-copy text-[14px] text-[#8b93a1]">
                Free, open WWAW networks you can inspect and run directly in your browser using BYOK.
              </p>
            </header>
            <MarketplaceSection
              user={user}
              lockedBadge="browser_public"
              hideBadgeFilter
              heading="Browser-Executable Public Networks"
              onRunNetwork={(slug) => {
                setPlaygroundSlug(slug);
                navigate("playground");
              }}
              onCreateNew={() => navigate(isCreatorOrAdmin ? "studio" : "discover")}
              onOpenCreator={(handle) => navigate("creator", { handle })}
            />
          </div>
        );
      case "paid-agents":
        return (
          <div className="animate-view-in space-y-6">
            <header className="space-y-1.5">
              <h1 className="display-title text-[28px] font-semibold text-[#f1f3f5]">Paid Agents</h1>
              <p className="body-copy text-[14px] text-[#8b93a1]">
                Hosted, metered agent networks powered by Mesh Credits and monthly subscriptions.
              </p>
            </header>
            <MarketplaceSection
              user={user}
              lockedBadge="hosted_paid"
              hideBadgeFilter
              heading="Hosted Paid Networks"
              onRunNetwork={(slug) => {
                setPlaygroundSlug(slug);
                navigate("playground");
              }}
              onCreateNew={() => navigate(isCreatorOrAdmin ? "studio" : "discover")}
              onOpenCreator={(handle) => navigate("creator", { handle })}
            />
          </div>
        );
      case "creator":
        return (
          <CreatorProfileView
            handle={creatorHandle ?? ""}
            onBack={() => navigate("discover")}
            onRunNetwork={(slug) => {
              setPlaygroundSlug(slug);
              navigate("playground");
            }}
          />
        );
      case "integrations":
        return <IntegrationsView manifest={manifest} user={user} onToast={pushToast} />;
      case "studio":
        if (!user) {
          return (
            <div className="animate-view-in panel rounded-xl px-6 py-12 text-center">
              <h1 className="text-[18px] font-semibold text-[#f1f3f5]">Sign in to open Agent Studio</h1>
              <p className="mx-auto mt-1.5 max-w-[46ch] text-[13px] text-[#8b93a1]">
                Creating and compiling Neuro SAN agent networks requires a developer or admin account.
              </p>
              <button type="button" onClick={() => setAuthModal("register")} className="btn-primary mt-5">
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
                Sign in with a developer account to manage drafts, versions, ACLs, and reusable agents.
              </p>
              {!user && (
                <button type="button" onClick={() => setAuthModal("login")} className="btn-primary mt-5">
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
              navigate("studio");
            }}
            onEdit={(net) => {
              setEditingNetwork(net);
              navigate("studio");
            }}
            onTestInPlayground={(slug) => {
              setPlaygroundSlug(slug);
              navigate("playground");
            }}
            onToast={pushToast}
          />
        );
      case "playground":
        return (
          <PlaygroundView
            initialSlug={playgroundSlug}
            urlThreadId={playgroundThreadId}
            onThreadUrlChange={(id, replace) => navigate("playground", { chatId: id, replace })}
            onWalletChange={() => {
              void api
                .billingWallet()
                .then((res) => setWallet(res.wallet))
                .catch(() => {});
            }}
            user={user}
            onRequestSignIn={() => setAuthModal("login")}
          />
        );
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
        return <DeveloperDashboardView onOpenBilling={() => navigate("billing")} />;
      case "account":
        return user ? (
          <SessionsPanel
            user={user}
            wallet={wallet}
            systemConfig={systemConfig}
            onSignedOut={() => {
              setUser(null);
              setWallet(null);
              navigate("discover");
            }}
            onToast={pushToast}
          />
        ) : null;
      case "admin":
        return user?.role === "admin" ? (
          <AdminView currentUserId={user.id} onToast={pushToast} />
        ) : null;
    }
  }

  const activeTitle =
    active === "creator"
      ? `@${creatorHandle}`
      : ALL_NAV_BY_KEY.get(active)?.label ??
        (active === "admin" ? "Admin Governance" : "Account & Sessions");

  // Full-bleed Landing Page on "/" (or "/landing" / "/home")
  if (active === "landing") {
    return (
      <>
        <LandingPage
          health={health}
          manifest={manifest}
          isSignedIn={Boolean(user)}
          onLaunchStudio={() => {
            if (user && (user.role === "developer" || user.role === "admin")) {
              navigate("studio");
            } else if (user) {
              navigate("discover");
            } else {
              setAuthModal("register");
            }
          }}
          onExploreMarketplace={() => navigate("discover")}
          onOpenPlayground={() => navigate("playground")}
          onSignIn={() => setAuthModal("login")}
        />
        {authModal && (
          <AuthModal
            initialMode={authModal}
            initialToken={authModalToken}
            systemConfig={systemConfig}
            onClose={() => {
              setAuthModal(null);
              if (window.location.pathname === "/verify-email" || window.location.pathname === "/reset-password") {
                window.history.replaceState({}, "", "/");
              }
            }}
            onAuthenticated={(u, w) => {
              setUser(u);
              setWallet(w);
              pushToast("ok", `Signed in as ${u.displayName}.`);
              navigate("discover");
            }}
            onToast={pushToast}
          />
        )}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#0b0c0e] text-[#f1f3f5]">
      {/* Desktop Sidebar — sticky viewport height so right-pane scrolling never moves the sidebar */}
      <aside className="hidden w-[236px] shrink-0 flex-col border-r border-white/[0.06] bg-[#0e1013] lg:sticky lg:top-0 lg:flex lg:h-screen lg:overflow-y-auto">
        <button
          type="button"
          onClick={() => navigate("landing")}
          className="flex h-14 shrink-0 items-center gap-2.5 px-5 text-left transition-opacity hover:opacity-85"
          data-tooltip="Back to landing page"
          data-tooltip-side="bottom"
          aria-label="Back to landing page"
        >
          <MeshMark />
          <span className="text-[14px] font-semibold tracking-[-0.015em] text-[#f1f3f5]">AgentMesh</span>
        </button>

        <nav aria-label="Primary" className="flex-1 space-y-0.5 px-3 py-2">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.key;
            return (
              <button
                key={item.key}
                type="button"
                data-active={isActive}
                onClick={() => navigate(item.key)}
                className={`nav-item flex min-h-[38px] w-full items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium ${
                  isActive ? "bg-[#1a1e25] text-[#f1f3f5]" : "text-[#8b93a1]"
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-[#f1f3f5]" : "text-[#6d7584]"}`} />
                {item.label}
              </button>
            );
          })}

          {user && (
            <div className="mt-4 space-y-0.5 border-t border-white/[0.06] pt-3">
              <button
                type="button"
                data-active={active === "account"}
                onClick={() => navigate("account")}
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
                  onClick={() => navigate("admin")}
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

        <div className="border-t border-white/[0.06] p-3">
          {user ? (
            <div
              className="flex items-center justify-between gap-2 rounded-lg bg-[#121418] px-3 py-2"
              style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}
            >
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium text-[#f1f3f5]">{user.displayName}</div>
                <div className="font-mono text-[12px] text-[#8b93a1]">{user.role}</div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmLogoutOpen(true)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#8b93a1] transition-colors duration-150 hover:bg-white/[0.07] hover:text-[#f1f3f5]"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setAuthModal("login")} className="btn-secondary w-full min-h-[38px]">
              Sign in
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="animate-overlay-in fixed inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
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
              {primaryNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      navigate(item.key);
                      setMobileOpen(false);
                    }}
                    className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium ${
                      active === item.key ? "bg-[#1a1e25] text-[#f1f3f5]" : "text-[#8b93a1]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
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
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              data-tooltip="Quick jump"
              data-shortcut="⌘K"
              data-tooltip-side="bottom"
              className="chip-press hidden items-center gap-2 rounded-lg bg-[#121418] px-2.5 py-1.5 text-[12px] text-[#8b93a1] hover:text-[#f1f3f5] sm:inline-flex"
              style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.08)" }}
            >
              <Search className="h-3.5 w-3.5" />
              Jump…
              <kbd className="rounded bg-[#0b0c0e] px-1.5 font-mono text-[11px] text-[#8b93a1]">⌘K</kbd>
            </button>
            <span className="inline-flex items-center gap-2 font-mono text-[12px] text-[#b4bac4]">
              <span className={`h-1.5 w-1.5 rounded-full ${health?.status === "ok" ? "bg-[#5cd68d]" : "bg-[#e27d7d]"}`} />
              {health?.status === "ok" ? "API online" : "API offline"}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1120px] flex-1 px-5 py-7 lg:px-8 lg:py-9">{renderMain()}</main>
      </div>

      {authModal && (
        <AuthModal
          initialMode={authModal}
          initialToken={authModalToken}
          systemConfig={systemConfig}
          onClose={() => {
            setAuthModal(null);
            if (window.location.pathname === "/verify-email" || window.location.pathname === "/reset-password") {
              window.history.replaceState({}, "", "/");
            }
          }}
          onAuthenticated={(u, w) => {
            setUser(u);
            setWallet(w);
            pushToast("ok", `Signed in as ${u.displayName}.`);
          }}
          onToast={pushToast}
        />
      )}

      <ConfirmDialog
        open={confirmLogoutOpen}
        title="Sign out of AgentMesh?"
        description="Your current browser session will be ended. You can sign back in anytime."
        confirmLabel="Sign out"
        tone="default"
        onCancel={() => setConfirmLogoutOpen(false)}
        onConfirm={() => {
          setConfirmLogoutOpen(false);
          void handleLogout();
        }}
      />

      <CommandPalette open={paletteOpen} commands={commands} onClose={() => setPaletteOpen(false)} />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
