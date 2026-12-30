import { useCallback, useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Flame, Network, Sparkles, User, X } from "lucide-react";
import { restaurantApi, type DemoUser, type PlatformPayload } from "./api";
import { ConciergePanel } from "./components/ConciergePanel";
import { BookingPage, DetailPage } from "./pages/DetailAndBooking";
import { DirectoryPage, HomePage } from "./pages/HomeAndDirectory";
import { ProfilePage } from "./pages/ProfilePage";
import { useRouter } from "./useRouter";

export function App() {
  const { pathname, params, navigate } = useRouter();
  const [platform, setPlatform] = useState<PlatformPayload | null>(null);
  const [users, setUsers] = useState<DemoUser[]>([]);
  const [activeUserId, setActiveUserId] = useState("usr-aarav");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiVenueSlug, setAiVenueSlug] = useState<string | undefined>(undefined);
  const [aiPrompt, setAiPrompt] = useState<string | undefined>(undefined);
  const [wwawOpen, setWwawOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, u] = await Promise.all([restaurantApi.profile(), restaurantApi.users()]);
      setPlatform(p);
      setUsers(u.users);
      setActiveUserId((curr) => (u.users.some((x) => x.id === curr) ? curr : (u.users[0]?.id ?? "usr-aarav")));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach DineBook backend (:6101).");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activeUser = users.find((u) => u.id === activeUserId) ?? users[0] ?? null;

  async function handleToggleFavorite(slug: string) {
    if (!activeUser) return;
    const { user } = await restaurantApi.toggleFavorite(activeUser.id, slug);
    setUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
  }

  function handleUserUpdated(updated: DemoUser) {
    setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
  }

  function openAiDrawer(venueSlug?: string, prompt?: string) {
    setAiVenueSlug(venueSlug);
    setAiPrompt(prompt);
    setAiDrawerOpen(true);
  }

  async function copy(key: string, val: string) {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1500);
    } catch {
      // clipboard unavailable
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-[#b5a798]">
        Loading DineBook Bengaluru…
      </div>
    );
  }

  if (error || !platform || !activeUser) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-5 text-center">
        <Flame className="h-9 w-9 text-[#e5a952]" />
        <h1 className="font-display text-3xl font-semibold">DineBook API unreachable</h1>
        <p className="text-sm text-[#b5a798]">{error ?? "Start the backend on port 6101 and retry."}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-lg bg-[#e5a952] px-4 py-2 text-sm font-medium text-[#110e0c]"
        >
          Retry
        </button>
      </div>
    );
  }

  const detailMatch = /^\/restaurants\/([^/]+)\/?$/.exec(pathname);
  const bookMatch = /^\/book\/([^/]+)\/?$/.exec(pathname);

  let page = (
    <HomePage
      platform={platform}
      user={activeUser}
      onToggleFavorite={(s) => void handleToggleFavorite(s)}
      onNavigate={navigate}
    />
  );

  if (pathname === "/restaurants" || pathname === "/restaurants/") {
    page = (
      <DirectoryPage
        platform={platform}
        user={activeUser}
        initialParams={params}
        onToggleFavorite={(s) => void handleToggleFavorite(s)}
        onNavigate={navigate}
      />
    );
  } else if (detailMatch) {
    page = (
      <DetailPage
        slug={decodeURIComponent(detailMatch[1]!)}
        user={activeUser}
        onToggleFavorite={(s) => void handleToggleFavorite(s)}
        onNavigate={navigate}
        onAskAi={openAiDrawer}
      />
    );
  } else if (bookMatch) {
    page = (
      <BookingPage
        slug={decodeURIComponent(bookMatch[1]!)}
        user={activeUser}
        initialParams={params}
        onBooked={() => {}}
        onNavigate={navigate}
      />
    );
  } else if (pathname === "/profile" || pathname === "/profile/") {
    page = (
      <ProfilePage
        users={users}
        activeUser={activeUser}
        onSelectUser={setActiveUserId}
        onUserUpdated={handleUserUpdated}
        onToggleFavorite={(s) => void handleToggleFavorite(s)}
        onNavigate={navigate}
      />
    );
  } else if (pathname === "/concierge" || pathname === "/concierge/") {
    page = (
      <div className="mx-auto max-w-6xl space-y-5 px-5 py-10">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-[#e5a952]">AgentMesh AI Concierge</p>
          <h1 className="font-display mt-1 text-4xl font-semibold">Ask DineBook</h1>
        </div>
        <ConciergePanel
          user={activeUser}
          initialPrompt={params.get("q") ?? undefined}
          onNavigate={navigate}
        />
      </div>
    );
  }

  const navItems = [
    { label: "Home", path: "/" },
    { label: "Restaurants", path: "/restaurants" },
    { label: "AI Concierge", path: "/concierge" },
    { label: "Profile", path: "/profile" },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#110e0c]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <button type="button" onClick={() => navigate("/")} className="flex items-center gap-2.5 text-left">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e5a952]/15 text-[#e5a952]">
              <Flame className="h-5 w-5" />
            </span>
            <span>
              <span className="font-display block text-2xl font-semibold leading-none text-[#f5efe6]">DineBook</span>
              <span className="block text-xs uppercase tracking-[0.08em] text-[#b5a798]">Bengaluru</span>
            </span>
          </button>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
            {navItems.map((item) => {
              const active =
                item.path === "/" ? pathname === "/" : pathname.startsWith(item.path);
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className={`rounded-lg px-3.5 py-2 text-sm transition ${
                    active ? "bg-white/8 text-[#e5a952]" : "text-[#d6c8b8] hover:text-[#f5efe6]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openAiDrawer(detailMatch ? decodeURIComponent(detailMatch[1]!) : undefined)}
              className="tp-btn-press inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e5a952]/40 bg-[#e5a952]/12 px-3 text-xs font-medium text-[#e5a952] hover:bg-[#e5a952]/20"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ask AI</span>
            </button>
            <button
              type="button"
              onClick={() => navigate("/profile")}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-white/14 bg-[#181310] px-2.5 text-xs text-[#f5efe6] hover:border-[#e5a952]/50"
            >
              <User className="h-3.5 w-3.5 text-[#e5a952]" />
              <span className="hidden sm:inline">{activeUser.name.split(" ")[0]}</span>
            </button>
          </div>
        </div>

        {/* Mobile Nav */}
        <nav className="flex gap-1 overflow-x-auto border-t border-white/8 px-4 py-2 md:hidden" aria-label="Mobile">
          {navItems.map((item) => {
            const active = item.path === "/" ? pathname === "/" : pathname.startsWith(item.path);
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => navigate(item.path)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs ${
                  active ? "bg-[#e5a952] font-medium text-[#110e0c]" : "text-[#d6c8b8]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="flex-1">{page}</main>

      <footer className="border-t border-white/10 bg-[#0d0a08]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-xs text-[#b5a798]">
          <div>
            <span className="font-display text-base font-semibold text-[#f5efe6]">DineBook</span> · Bengaluru dining
            registry &amp; partner chain demo
          </div>
          <button
            type="button"
            onClick={() => setWwawOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/12 px-3 py-1.5 text-xs text-[#d6c8b8] hover:border-[#e5a952]/50 hover:text-[#e5a952]"
          >
            <Network className="h-3.5 w-3.5" /> Powered by AgentMesh · WWAW MVP 0.3
          </button>
        </div>
      </footer>

      {/* Floating AI Drawer */}
      {aiDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-lg flex-col border-l border-white/12 bg-[#110e0c] p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold">DineBook AI Concierge</h2>
              <button
                type="button"
                onClick={() => setAiDrawerOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/14 text-[#b5a798] hover:text-[#f5efe6]"
                aria-label="Close AI Concierge"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <ConciergePanel
                user={activeUser}
                venueSlug={aiVenueSlug}
                initialPrompt={aiPrompt}
                compact
                onNavigate={(to) => {
                  setAiDrawerOpen(false);
                  navigate(to);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Discreet WWAW Technical Drawer */}
      {wwawOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="tp-card w-full max-w-xl space-y-4 p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold">AgentMesh &amp; WWAW Endpoints</h2>
              <button
                type="button"
                onClick={() => setWwawOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/14 text-[#b5a798]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-[#b5a798]">
              DineBook exposes WWAW MVP 0.3 discovery, per-venue peer manifests, and a JSON-RPC MCP reservation server
              so partner hotels like <em>Palm Courtyard Hotel</em> can discover and book tables securely across origins.
            </p>
            <div className="space-y-2">
              {[
                { k: "manifest", label: "Flagship Manifest", url: platform.wwaw.manifestUrl },
                { k: "links", label: "Peer Links JSON", url: platform.wwaw.linksUrl },
                { k: "network", label: "Network Topology", url: platform.wwaw.networkUrl },
                { k: "mcp", label: "MCP JSON-RPC", url: platform.wwaw.mcpUrl },
              ].map((e) => (
                <div key={e.k} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#14100d] px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-xs text-[#b5a798]">{e.label}</div>
                    <div className="truncate font-mono-tech text-xs text-[#f5efe6]">{e.url}</div>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={() => void copy(e.k, e.url)}
                      className="rounded border border-white/12 p-1.5 text-[#b5a798] hover:text-[#f5efe6]"
                      aria-label={`Copy ${e.label}`}
                    >
                      {copiedKey === e.k ? <Check className="h-3.5 w-3.5 text-[#7fa98f]" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                    <a href={e.url} target="_blank" rel="noreferrer" className="rounded border border-white/12 p-1.5 text-[#b5a798] hover:text-[#f5efe6]">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-[#e5a952]">Connected Peer Manifests</div>
              <div className="flex flex-wrap gap-2">
                {platform.wwaw.connectedPeers.map((peer) => (
                  <a
                    key={peer.slug}
                    href={peer.manifestUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full border border-white/12 px-2.5 py-1 text-xs text-[#d6c8b8] hover:border-[#e5a952]/50"
                  >
                    {peer.name}
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
