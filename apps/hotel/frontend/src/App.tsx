import { useCallback, useEffect, useState } from "react";
import { Building2, Check, Copy, ExternalLink, Network, Sparkles, User, X } from "lucide-react";
import { hotelApi, type DemoUser, type PlatformPayload } from "./api";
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

  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState<string | undefined>(undefined);
  const [wwawOpen, setWwawOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, u] = await Promise.all([hotelApi.profile(), hotelApi.users()]);
      setPlatform(p);
      setUsers(u.users);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reach StayFinder backend (:6102).");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activeUser = users.find((u) => u.id === activeUserId) ?? users[0] ?? null;

  async function toggleFavorite(slug: string) {
    if (!activeUser) return;
    const { user } = await hotelApi.toggleFavorite(activeUser.id, slug);
    setUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
  }

  function openAi(prompt?: string) {
    setAiPrompt(prompt);
    setAiOpen(true);
  }

  async function copy(k: string, val: string) {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(k);
      setTimeout(() => setCopied((c) => (c === k ? null : c)), 1500);
    } catch {
      // ignore
    }
  }

  if (loading) return <div className="flex min-h-screen items-center justify-center text-sm text-[#a6b0bc]">Loading StayFinder…</div>;
  if (error || !platform || !activeUser) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-5 text-center">
        <Building2 className="h-9 w-9 text-[#d6b77f]" />
        <h1 className="font-display text-3xl font-semibold">StayFinder API unreachable</h1>
        <p className="text-sm text-[#a6b0bc]">{error}</p>
        <button type="button" onClick={() => void load()} className="rounded-lg bg-[#d6b77f] px-4 py-2 text-sm text-[#0e1319]">Retry</button>
      </div>
    );
  }

  const detailMatch = /^\/hotels\/([^/]+)\/?$/.exec(pathname);
  const bookMatch = /^\/book\/([^/]+)\/?$/.exec(pathname);

  let page = <HomePage platform={platform} user={activeUser} onToggleFavorite={(s) => void toggleFavorite(s)} onNavigate={navigate} />;
  if (pathname === "/hotels" || pathname === "/hotels/") {
    page = <DirectoryPage platform={platform} user={activeUser} initialParams={params} onToggleFavorite={(s) => void toggleFavorite(s)} onNavigate={navigate} />;
  } else if (detailMatch) {
    page = <DetailPage slug={decodeURIComponent(detailMatch[1]!)} user={activeUser} onToggleFavorite={(s) => void toggleFavorite(s)} onNavigate={navigate} onAskAi={openAi} />;
  } else if (bookMatch) {
    page = <BookingPage slug={decodeURIComponent(bookMatch[1]!)} user={activeUser} initialParams={params} onNavigate={navigate} />;
  } else if (pathname === "/profile" || pathname === "/profile/") {
    page = <ProfilePage users={users} activeUser={activeUser} onSelectUser={setActiveUserId} onUserUpdated={(u) => setUsers((prev) => prev.map((x) => (x.id === u.id ? u : x)))} onToggleFavorite={(s) => void toggleFavorite(s)} onNavigate={navigate} />;
  } else if (pathname === "/concierge" || pathname === "/concierge/") {
    page = (
      <div className="mx-auto max-w-6xl space-y-5 px-5 py-10">
        <div>
          <p className="text-xs uppercase tracking-[0.08em] text-[#82b3a4]">AgentMesh AI Concierge</p>
          <h1 className="font-display mt-1 text-4xl font-semibold">Ask StayFinder</h1>
        </div>
        <ConciergePanel user={activeUser} initialPrompt={params.get("q") ?? undefined} onNavigate={navigate} />
      </div>
    );
  }

  const navItems = [
    { label: "Home", path: "/" },
    { label: "Hotels", path: "/hotels" },
    { label: "AI Concierge", path: "/concierge" },
    { label: "Profile", path: "/profile" },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0e1319]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <button type="button" onClick={() => navigate("/")} className="flex items-center gap-2.5 text-left">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#d6b77f]/16 text-[#d6b77f]">
              <Building2 className="h-5 w-5" />
            </span>
            <span>
              <span className="font-display block text-xl font-semibold leading-none text-[#f4f1ea]">StayFinder</span>
              <span className="block text-xs uppercase tracking-[0.08em] text-[#a6b0bc]">Bengaluru</span>
            </span>
          </button>

          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((i) => {
              const active = i.path === "/" ? pathname === "/" : pathname.startsWith(i.path);
              return (
                <button key={i.path} type="button" onClick={() => navigate(i.path)} className={`rounded-lg px-3.5 py-2 text-sm ${active ? "bg-white/8 text-[#d6b77f]" : "text-[#cbd4de] hover:text-[#f4f1ea]"}`}>
                  {i.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button type="button" onClick={() => openAi()} className="vs-btn-press inline-flex h-9 items-center gap-1.5 rounded-full border border-[#82b3a4]/45 bg-[#82b3a4]/12 px-3 text-xs font-medium text-[#a7d2c5]">
              <Sparkles className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Ask Concierge</span>
            </button>
            <button type="button" onClick={() => navigate("/profile")} className="inline-flex h-9 items-center gap-2 rounded-full border border-white/14 bg-[#151c25] px-2.5 text-xs">
              <User className="h-3.5 w-3.5 text-[#d6b77f]" /> <span className="hidden sm:inline">{activeUser.name.split(" ")[0]}</span>
            </button>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-t border-white/8 px-4 py-2 md:hidden">
          {navItems.map((i) => (
            <button key={i.path} type="button" onClick={() => navigate(i.path)} className={`shrink-0 rounded-full px-3 py-1 text-xs ${(i.path === "/" ? pathname === "/" : pathname.startsWith(i.path)) ? "bg-[#d6b77f] font-medium text-[#0e1319]" : "text-[#cbd4de]"}`}>
              {i.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="flex-1">{page}</main>

      <footer className="border-t border-white/10 bg-[#0b0f14]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-xs text-[#a6b0bc]">
          <div><span className="font-display text-base font-semibold text-[#f4f1ea]">StayFinder</span> · Bengaluru hotel registry demo</div>
          <button type="button" onClick={() => setWwawOpen(true)} className="inline-flex items-center gap-1.5 rounded-full border border-white/12 px-3 py-1.5 hover:border-[#d6b77f]/50 hover:text-[#d6b77f]">
            <Network className="h-3.5 w-3.5" /> Powered by AgentMesh · WWAW MVP 0.3
          </button>
        </div>
      </footer>

      {aiOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-lg flex-col border-l border-white/12 bg-[#0e1319] p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold">Concierge</h2>
              <button type="button" onClick={() => setAiOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/14" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <ConciergePanel user={activeUser} initialPrompt={aiPrompt} compact onNavigate={(to) => { setAiOpen(false); navigate(to); }} />
            </div>
          </div>
        </div>
      )}

      {wwawOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="vs-card w-full max-w-xl space-y-4 p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold">AgentMesh &amp; WWAW Endpoints</h2>
              <button type="button" onClick={() => setWwawOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/14"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-2">
              {[
                { k: "m", l: "Hotel Registry Manifest", u: platform.wwaw.manifestUrl },
                { k: "l", l: "Peer Links JSON", u: platform.wwaw.linksUrl },
                { k: "p", l: "Partner DineBook Manifest", u: platform.wwaw.partnerManifestUrl },
              ].map((e) => (
                <div key={e.k} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#10161d] px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-xs text-[#a6b0bc]">{e.l}</div>
                    <div className="truncate font-mono-tech text-xs">{e.u}</div>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button type="button" onClick={() => void copy(e.k, e.u)} className="rounded border border-white/12 p-1.5 text-[#a6b0bc]">
                      {copied === e.k ? <Check className="h-3.5 w-3.5 text-[#82b3a4]" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                    <a href={e.u} target="_blank" rel="noreferrer" className="rounded border border-white/12 p-1.5 text-[#a6b0bc]"><ExternalLink className="h-3.5 w-3.5" /></a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
