import { useEffect, useState } from "react";
import {
  ArrowRight,
  Lock,
  Network,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Zap,
} from "lucide-react";
import { MarkdownText } from "./MarkdownText";
import {
  formatInr,
  restaurantApi,
  type ConciergeResponse,
  type ConciergeStatus,
  type DemoUser,
  type RecommendedVenueCard,
} from "../api";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: ConciergeResponse["mode"];
  error?: string;
  hint?: string;
  canUseLocalBridge?: boolean;
  originalQuery?: string;
  latencyMs?: number;
  costMicrocredits?: number | null;
  recommendedVenues?: RecommendedVenueCard[];
  privacyLog?: { shared: string[]; stripped: string[] };
  trace?: ConciergeResponse["trace"];
}

const STARTER_PROMPTS = [
  "Compare gluten-free dinner spots in Indiranagar under ₹2,500 for two.",
  "Where can 4 vegans eat tonight in a quiet setting?",
  "I want wood-fired food and craft beer — Saffron & Ember or Toit?",
];

export function ConciergePanel({
  user,
  venueSlug,
  initialPrompt,
  onNavigate,
  compact = false,
}: {
  user: DemoUser;
  venueSlug?: string;
  initialPrompt?: string;
  onNavigate: (to: string) => void;
  compact?: boolean;
}) {
  const [status, setStatus] = useState<ConciergeStatus | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState(initialPrompt ?? "");
  const [busy, setBusy] = useState(false);

  const [showSettings, setShowSettings] = useState(false);
  const [apiKeyOverride, setApiKeyOverride] = useState("");
  const [runtimeUrlOverride, setRuntimeUrlOverride] = useState("");
  const [networkSlugOverride, setNetworkSlugOverride] = useState("");
  const [lastPrivacy, setLastPrivacy] = useState<{ shared: string[]; stripped: string[] } | null>(null);

  const [storageMode, setStorageMode] = useState<"mongodb" | "memory" | null>(null);

  useEffect(() => {
    void restaurantApi.conciergeStatus().then((s) => {
      setStatus(s);
      setRuntimeUrlOverride(s.runtimeUrl);
      setNetworkSlugOverride(s.networkSlug);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    void restaurantApi.conciergeHistory(user.id).then((res) => {
      setStorageMode(res.storage);
      setMessages(
        res.messages.map((m) => ({
          id: m._id,
          role: m.role,
          content: m.content,
          mode: m.mode,
          latencyMs: m.latencyMs,
          recommendedVenues: m.recommendedVenues,
          trace: m.trace,
        })),
      );
    }).catch(() => {});
  }, [user.id]);

  async function clearHistory() {
    await restaurantApi.clearConciergeHistory(user.id).catch(() => {});
    setMessages([]);
  }

  useEffect(() => {
    if (initialPrompt) setDraft(initialPrompt);
  }, [initialPrompt]);

  async function sendMessage(text: string) {
    const clean = text.trim();
    if (!clean || busy) return;
    setDraft("");
    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: "user", content: clean };
    const nextHistory = [...messages, userMsg].map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, userMsg]);
    setBusy(true);

    try {
      const res = await restaurantApi.conciergeChat(
        {
          userId: user.id,
          message: clean,
          history: nextHistory,
          venueSlug,
          runtimeUrl: runtimeUrlOverride || undefined,
          networkSlug: networkSlugOverride || undefined,
          userContext: {
            dietary: user.preferences.dietary,
            maxBudgetForTwoInr: user.preferences.maxBudgetForTwoInr,
            partySize: user.preferences.partySize,
            preferredNeighborhood: user.preferences.preferredNeighborhood,
            shareDietary: user.privacy.shareDietary,
            shareBudget: user.privacy.shareBudget,
            sharePartySize: user.privacy.sharePartySize,
            shareNeighborhood: user.privacy.shareNeighborhood,
          },
        },
        apiKeyOverride,
      );
      if (res.privacyLog) setLastPrivacy(res.privacyLog);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: res.reply ?? res.error ?? "AgentMesh runtime unavailable.",
          mode: res.mode,
          error: res.error,
          hint: res.hint,
          canUseLocalBridge: res.canUseLocalBridge,
          originalQuery: clean,
          latencyMs: res.latencyMs,
          costMicrocredits: res.costMicrocredits,
          recommendedVenues: res.recommendedVenues,
          privacyLog: res.privacyLog,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: err instanceof Error ? err.message : "Failed to reach DineBook concierge proxy.",
          mode: "unavailable",
          canUseLocalBridge: true,
          originalQuery: clean,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function runLocalBridge(query: string) {
    setBusy(true);
    try {
      const res = await restaurantApi.conciergeBridge(query, user.id);
      if (res.privacyLog) setLastPrivacy(res.privacyLog);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: res.reply ?? "",
          mode: "local_bridge",
          recommendedVenues: res.recommendedVenues,
          privacyLog: res.privacyLog,
          trace: res.trace,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  const configured = Boolean(apiKeyOverride.trim() || status?.agentmeshConfigured);

  return (
    <div className={`grid gap-5 ${compact ? "grid-cols-1" : "lg:grid-cols-[1fr_320px]"}`}>
      {/* Chat Stream */}
      <div className="tp-card flex flex-col overflow-hidden" style={{ minHeight: compact ? "480px" : "580px" }}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e5a952]/15 text-[#e5a952]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <div className="text-sm font-medium text-[#f5efe6]">
                DineBook Concierge {venueSlug ? `· ${venueSlug}` : ""}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-[#b5a798]">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: configured ? "#7fa98f" : "#e5a952" }}
                />
                {configured ? "AgentMesh API Key Ready (DeepSeek)" : "Awaiting AgentMesh API key · Local Bridge available"}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => void clearHistory()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/12 px-2.5 text-xs text-[#b5a798] hover:border-[#c8633e]/50 hover:text-[#f1a184]"
                title={storageMode === "mongodb" ? "Clear saved chat history in MongoDB" : "Clear chat history"}
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/12 px-2.5 text-xs text-[#b5a798] hover:border-[#e5a952]/40 hover:text-[#f5efe6]"
            >
              <Settings2 className="h-3.5 w-3.5" />
              API Setup
            </button>
          </div>
        </div>

        {showSettings && (
          <div className="space-y-3 border-b border-white/10 bg-[#14100d] p-4 text-xs">
            <p className="text-[#b5a798]">
              DineBook calls <span className="font-mono-tech text-[#f5efe6]">POST /v1/execute</span> on your AgentMesh
              Hosted Runtime. Paste a temporary key for this tab (never stored in localStorage), or set{" "}
              <code className="font-mono-tech text-[#e5a952]">AGENTMESH_API_KEY</code> in{" "}
              <code className="font-mono-tech">apps/restaurant/.env</code>.
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="text-[#b5a798]">Runtime URL</span>
                <input
                  className="tp-input py-1.5 text-xs"
                  value={runtimeUrlOverride}
                  onChange={(e) => setRuntimeUrlOverride(e.target.value)}
                  placeholder={status?.runtimeUrl || "http://127.0.0.1:4100"}
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#b5a798]">Network Slug</span>
                <input
                  className="tp-input py-1.5 text-xs"
                  value={networkSlugOverride}
                  onChange={(e) => setNetworkSlugOverride(e.target.value)}
                  placeholder="saffron-concierge"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[#b5a798]">Demo AgentMesh API Key (optional override)</span>
              <input
                type="password"
                className="tp-input py-1.5 font-mono-tech text-xs"
                value={apiKeyOverride}
                onChange={(e) => setApiKeyOverride(e.target.value)}
                placeholder="am_live_..."
              />
            </label>
          </div>
        )}

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 py-10 text-center">
              <Sparkles className="h-7 w-7 text-[#e5a952]/70" />
              <div className="max-w-md space-y-1.5">
                <h3 className="font-display text-2xl font-semibold text-[#f5efe6]">
                  Ask across 8 Bengaluru kitchens at once
                </h3>
                <p className="text-xs leading-relaxed text-[#b5a798]">
                  Powered by AgentMesh’s hosted DeepSeek API with specialist routing for menus, allergens, noise levels,
                  and WWAW peer restaurants.
                </p>
              </div>
              <div className="flex max-w-lg flex-wrap justify-center gap-2">
                {STARTER_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => void sendMessage(p)}
                    className="rounded-full border border-[#e5a952]/28 bg-[#e5a952]/10 px-3 py-1.5 text-left text-xs text-[#f5efe6] transition hover:border-[#e5a952]/60 hover:bg-[#e5a952]/18"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[88%] space-y-2.5 rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "bg-[#e5a952] text-[#110e0c]"
                      : m.mode === "unavailable"
                        ? "border border-[#c8633e]/40 bg-[#c8633e]/12 text-[#f5efe6]"
                        : "border border-white/10 bg-[#211a16] text-[#f5efe6]"
                  }`}
                >
                  {m.role === "assistant" && (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {m.mode === "agentmesh" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#7fa98f]/18 px-2 py-0.5 text-[#a7ccb5]">
                          <Zap className="h-3 w-3" /> AgentMesh · DeepSeek
                        </span>
                      )}
                      {m.mode === "local_bridge" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#e5a952]/18 px-2 py-0.5 text-[#e5a952]">
                          <Network className="h-3 w-3" /> Local Registry Bridge (No LLM)
                        </span>
                      )}
                      {m.mode === "unavailable" && (
                        <span className="font-medium text-[#f1a184]">AgentMesh API not connected</span>
                      )}
                      {typeof m.latencyMs === "number" && (
                        <span className="font-mono-tech tabular-nums text-[#b5a798]">{m.latencyMs}ms</span>
                      )}
                    </div>
                  )}

                  {m.role === "assistant" ? (
                    <MarkdownText content={m.content} />
                  ) : (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  )}

                  {m.hint && <p className="text-xs text-[#d6c8b8]">{m.hint}</p>}

                  {m.canUseLocalBridge && m.originalQuery && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void runLocalBridge(m.originalQuery!)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5a952]/50 bg-[#e5a952]/14 px-3 py-1.5 text-xs font-medium text-[#f5efe6] hover:bg-[#e5a952]/24"
                      >
                        <Network className="h-3.5 w-3.5 text-[#e5a952]" />
                        Run Local Bridge (No LLM)
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowSettings(true)}
                        className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#d6c8b8] hover:border-white/35"
                      >
                        Configure API key
                      </button>
                    </div>
                  )}

                  {m.recommendedVenues && m.recommendedVenues.length > 0 && (
                    <div className="grid gap-2 pt-2 sm:grid-cols-2">
                      {m.recommendedVenues.map((v) => (
                        <div
                          key={v.slug}
                          className="overflow-hidden rounded-xl border border-white/10 bg-[#14100d]"
                        >
                          <img
                            src={v.image}
                            alt={v.name}
                            className="tp-photo aspect-[16/9] w-full object-cover"
                          />
                          <div className="space-y-1.5 p-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-semibold text-[#f5efe6]">{v.name}</span>
                              <span className="inline-flex shrink-0 items-center gap-0.5 text-xs tabular-nums text-[#e5a952]">
                                <Star className="h-3 w-3 fill-[#e5a952]" />
                                {v.rating}
                              </span>
                            </div>
                            <div className="text-xs text-[#b5a798] tabular-nums">
                              {v.neighborhood} · {formatInr(v.costForTwoInr)} for 2
                            </div>
                            <div className="flex gap-1.5 pt-0.5">
                              <button
                                type="button"
                                onClick={() => onNavigate(`/restaurants/${v.slug}`)}
                                className="flex-1 rounded-md border border-white/12 px-2 py-1 text-xs text-[#f5efe6] hover:border-[#e5a952]/50"
                              >
                                Details
                              </button>
                              <button
                                type="button"
                                onClick={() => onNavigate(`/book/${v.slug}`)}
                                className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-[#e5a952] px-2 py-1 text-xs font-medium text-[#110e0c] hover:bg-[#f0b968]"
                              >
                                Book <ArrowRight className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {m.trace && m.trace.length > 0 && (
                    <details className="pt-1 text-xs">
                      <summary className="cursor-pointer text-[#b5a798] hover:text-[#f5efe6]">
                        View trace ({m.trace.length} hops)
                      </summary>
                      <ol className="mt-2 space-y-1 font-mono-tech text-xs text-[#d6c8b8]">
                        {m.trace.map((t) => (
                          <li key={t.step}>
                            {t.step}. {t.hop} — {t.detail}
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}
                </div>
              </div>
            ))
          )}
          {busy && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-white/10 bg-[#211a16] px-4 py-2.5 text-xs text-[#b5a798]">
                Routing across DineBook specialists…
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(draft);
          }}
          className="flex items-center gap-2 border-t border-white/10 bg-[#14100d] p-3"
        >
          <input
            className="tp-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ask about gluten-free plates, quiet patios, or bookings…"
          />
          <button
            type="submit"
            disabled={busy || !draft.trim()}
            className="tp-btn-press inline-flex h-[42px] shrink-0 items-center gap-1.5 rounded-lg bg-[#e5a952] px-4 text-sm font-medium text-[#110e0c] hover:bg-[#f0b968] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Ask
          </button>
        </form>
      </div>

      {/* Right Context & Privacy Card */}
      {!compact && (
        <aside className="space-y-4">
          <div className="tp-card space-y-3 p-4">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.08em] text-[#e5a952]">
              <ShieldCheck className="h-4 w-4" /> Active Privacy Boundary
            </div>
            <p className="text-xs leading-relaxed text-[#b5a798]">
              Hard personal details stay permanently locked inside DineBook (<span className="font-mono-tech text-[#f5efe6]">sly_data</span>).
            </p>
            <div className="space-y-2 text-xs">
              <div className="rounded-lg border border-[#c8633e]/30 bg-[#c8633e]/10 p-2.5">
                <div className="flex items-center gap-1.5 font-medium text-[#f1a184]">
                  <Lock className="h-3.5 w-3.5" /> Locked Private
                </div>
                <div className="mt-1 font-mono-tech text-xs text-[#e8d5cc]">
                  {(lastPrivacy?.stripped ?? ["email", "phone", "paymentMethod"]).join(", ")}
                </div>
              </div>
              <div className="rounded-lg border border-[#7fa98f]/30 bg-[#7fa98f]/10 p-2.5">
                <div className="font-medium text-[#a7ccb5]">Shared Preferences</div>
                <div className="mt-1 font-mono-tech text-xs text-[#d6e6dc]">
                  {lastPrivacy?.shared?.length
                    ? lastPrivacy.shared.join(" · ")
                    : [
                        user.privacy.shareDietary && user.preferences.dietary.length
                          ? `dietary=${user.preferences.dietary.join(",")}`
                          : null,
                        user.privacy.shareBudget ? `budget≤₹${user.preferences.maxBudgetForTwoInr}` : null,
                        user.privacy.sharePartySize ? `party=${user.preferences.partySize}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "None"}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("/profile")}
              className="w-full rounded-lg border border-white/12 py-2 text-xs text-[#f5efe6] hover:border-[#e5a952]/50"
            >
              Manage preferences in Profile
            </button>
          </div>

          <div className="tp-card space-y-2 p-4 text-xs">
            <div className="font-medium text-[#f5efe6]">Connected Peer Kitchens</div>
            <p className="leading-relaxed text-[#b5a798]">
              {status?.peerCount ?? 4} Bengaluru restaurants expose live WWAW manifests &amp; MCP tools so DineBook AI
              can compare menus or suggest overflow tables seamlessly.
            </p>
          </div>
        </aside>
      )}
    </div>
  );
}
