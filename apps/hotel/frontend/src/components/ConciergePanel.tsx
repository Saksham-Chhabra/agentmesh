import { useEffect, useState } from "react";
import { CheckCircle2, Lock, Network, Send, Settings2, ShieldCheck, Sparkles, Star, Trash2, UtensilsCrossed, Zap } from "lucide-react";
import { MarkdownText } from "./MarkdownText";
import {
  formatInr,
  hotelApi,
  type ConciergeResponse,
  type DemoUser,
  type PartnerRestaurant,
} from "../api";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: ConciergeResponse["mode"];
  hint?: string;
  canUseLocalBridge?: boolean;
  originalQuery?: string;
  latencyMs?: number;
  partnerRestaurants?: PartnerRestaurant[];
  recommendedHotels?: ConciergeResponse["recommendedHotels"];
  trace?: ConciergeResponse["trace"];
}

const STARTERS = [
  "Where can I eat gluten-free near Palm Courtyard Hotel tonight?",
  "Compare Palm Courtyard Hotel vs The Oberoi for a quiet weekend.",
  "Find vegan restaurants on DineBook for 4 guests.",
];

export function ConciergePanel({
  user,
  initialPrompt,
  onNavigate,
  compact = false,
}: {
  user: DemoUser;
  initialPrompt?: string;
  onNavigate: (to: string) => void;
  compact?: boolean;
}) {
  const [status, setStatus] = useState<{ agentmeshConfigured: boolean; runtimeUrl: string; networkSlug: string; partnerOnline: boolean } | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState(initialPrompt ?? "");
  const [busy, setBusy] = useState(false);

  const [showSettings, setShowSettings] = useState(false);
  const [apiKeyOverride, setApiKeyOverride] = useState("");
  const [runtimeUrlOverride, setRuntimeUrlOverride] = useState("");
  const [networkSlugOverride, setNetworkSlugOverride] = useState("");

  // Confirmed cross-origin MCP reservation state
  const [bookingTarget, setBookingTarget] = useState<PartnerRestaurant | null>(null);
  const [bookingSlot, setBookingSlot] = useState("19:30");
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookedToast, setBookedToast] = useState<string | null>(null);

  const [storageMode, setStorageMode] = useState<"mongodb" | "memory" | null>(null);

  useEffect(() => {
    void hotelApi.conciergeStatus().then((s) => {
      setStatus(s);
      setRuntimeUrlOverride(s.runtimeUrl);
      setNetworkSlugOverride(s.networkSlug);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    void hotelApi.conciergeHistory(user.id).then((res) => {
      setStorageMode(res.storage);
      setMessages(
        res.messages.map((m) => ({
          id: m._id,
          role: m.role,
          content: m.content,
          mode: m.mode,
          latencyMs: m.latencyMs,
          partnerRestaurants: m.partnerRestaurants,
          recommendedHotels: m.recommendedHotels,
          trace: m.trace,
        })),
      );
    }).catch(() => {});
  }, [user.id]);

  async function clearHistory() {
    await hotelApi.clearConciergeHistory(user.id).catch(() => {});
    setMessages([]);
  }

  useEffect(() => {
    if (initialPrompt) setDraft(initialPrompt);
  }, [initialPrompt]);

  async function send(text: string) {
    const clean = text.trim();
    if (!clean || busy) return;
    setDraft("");
    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: "user", content: clean };
    const history = [...messages, userMsg].map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, userMsg]);
    setBusy(true);

    try {
      const res = await hotelApi.conciergeChat(
        {
          userId: user.id,
          message: clean,
          history,
          runtimeUrl: runtimeUrlOverride || undefined,
          networkSlug: networkSlugOverride || undefined,
          userContext: {
            dietary: user.preferences.dietary,
            guests: user.preferences.guests,
            preferredNeighborhood: user.preferences.preferredNeighborhood,
            shareDietary: user.privacy.shareDietary,
            sharePartySize: user.privacy.sharePartySize,
            shareNeighborhood: user.privacy.shareNeighborhood,
          },
        },
        apiKeyOverride,
      );
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: res.reply ?? res.error ?? "AgentMesh runtime unavailable.",
          mode: res.mode,
          hint: res.hint,
          canUseLocalBridge: res.canUseLocalBridge,
          originalQuery: clean,
          latencyMs: res.latencyMs,
          recommendedHotels: res.recommendedHotels,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function runBridge(query: string) {
    setBusy(true);
    try {
      const res = await hotelApi.conciergeBridge(query, user.id);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: res.reply ?? res.error ?? "Bridge unavailable.",
          mode: res.mode,
          partnerRestaurants: res.partnerRestaurants,
          trace: res.trace,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function confirmCrossOriginBooking() {
    if (!bookingTarget) return;
    setBookingBusy(true);
    setBookedToast(null);
    try {
      const res = await hotelApi.bookPartnerTable({
        restaurantSlug: bookingTarget.slug,
        guestName: user.name,
        partySize: user.preferences.guests || 2,
        date: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
        timeSlot: bookingSlot,
        zone: "patio",
        dietaryNotes: user.preferences.dietary.join(", "),
        writeConfirmed: true,
        idempotencyKey: `vs-${user.id}-${bookingTarget.slug}-${Date.now()}`,
      });
      setBookedToast(
        `Confirmed ${res.reservation.confirmationCode} at ${res.reservation.restaurantName} (${res.reservation.date} ${res.reservation.timeSlot}) via DineBook MCP. Private room & folio stayed inside StayFinder.`,
      );
      setBookingTarget(null);
    } catch (err) {
      setBookedToast(err instanceof Error ? err.message : "Could not book table via MCP.");
    } finally {
      setBookingBusy(false);
    }
  }

  const configured = Boolean(apiKeyOverride.trim() || status?.agentmeshConfigured);

  return (
    <div className={`grid gap-5 ${compact ? "grid-cols-1" : "lg:grid-cols-[1fr_320px]"}`}>
      <div className="vs-card flex flex-col overflow-hidden" style={{ minHeight: compact ? "480px" : "580px" }}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#d6b77f]/16 text-[#d6b77f]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <div className="text-sm font-medium text-[#f4f1ea]">StayFinder Concierge</div>
              <div className="flex items-center gap-1.5 text-xs text-[#a6b0bc]">
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: configured ? "#82b3a4" : "#d6b77f" }} />
                {configured ? "AgentMesh Ready (DeepSeek)" : "Awaiting API key · DineBook Bridge ready"}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => void clearHistory()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/12 px-2.5 text-xs text-[#a6b0bc] hover:border-[#d98276]/50 hover:text-[#f0b4ab]"
                title={storageMode === "mongodb" ? "Clear saved chat history in MongoDB" : "Clear chat history"}
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/12 px-2.5 text-xs text-[#a6b0bc] hover:text-[#f4f1ea]"
            >
              <Settings2 className="h-3.5 w-3.5" /> API Setup
            </button>
          </div>
        </div>

        {showSettings && (
          <div className="space-y-3 border-b border-white/10 bg-[#10161d] p-4 text-xs">
            <p className="text-[#a6b0bc]">
              Calls <code className="font-mono-tech text-[#f4f1ea]">POST /v1/execute</code> on AgentMesh. Set{" "}
              <code className="font-mono-tech text-[#d6b77f]">AGENTMESH_API_KEY</code> in <code className="font-mono-tech">apps/hotel/.env</code> or paste a temporary key here.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <input className="vs-input py-1.5 text-xs" value={runtimeUrlOverride} onChange={(e) => setRuntimeUrlOverride(e.target.value)} placeholder={status?.runtimeUrl || "http://127.0.0.1:4100"} />
              <input className="vs-input py-1.5 text-xs" value={networkSlugOverride} onChange={(e) => setNetworkSlugOverride(e.target.value)} placeholder="veranda-stays-concierge" />
            </div>
            <input type="password" className="vs-input py-1.5 font-mono-tech text-xs" value={apiKeyOverride} onChange={(e) => setApiKeyOverride(e.target.value)} placeholder="am_live_..." />
          </div>
        )}

        {bookedToast && (
          <div className="mx-4 mt-3 flex items-start gap-2 rounded-xl border border-[#82b3a4]/40 bg-[#82b3a4]/12 p-3 text-xs text-[#d7ece6]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#82b3a4]" />
            <span>{bookedToast}</span>
          </div>
        )}

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 py-10 text-center">
              <UtensilsCrossed className="h-7 w-7 text-[#d6b77f]/70" />
              <div className="max-w-md space-y-1.5">
                <h3 className="font-display text-2xl font-semibold">Ask about stays or where to eat</h3>
                <p className="text-xs leading-relaxed text-[#a6b0bc]">
                  Your room number and folio stay locked inside StayFinder while our agent coordinates dining with DineBook.
                </p>
              </div>
              <div className="flex max-w-lg flex-wrap justify-center gap-2">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void send(s)}
                    className="rounded-full border border-[#d6b77f]/30 bg-[#d6b77f]/10 px-3 py-1.5 text-xs text-[#f4f1ea] hover:border-[#d6b77f]/60"
                  >
                    {s}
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
                      ? "bg-[#d6b77f] text-[#0e1319]"
                      : m.mode === "unavailable"
                        ? "border border-[#d98276]/40 bg-[#d98276]/12 text-[#f4f1ea]"
                        : "border border-white/10 bg-[#1c2530] text-[#f4f1ea]"
                  }`}
                >
                  {m.role === "assistant" && (
                    <div className="flex items-center gap-2 text-xs">
                      {m.mode === "agentmesh" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#82b3a4]/18 px-2 py-0.5 text-[#a7d2c5]">
                          <Zap className="h-3 w-3" /> AgentMesh · DeepSeek
                        </span>
                      )}
                      {m.mode === "local_bridge" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#d6b77f]/18 px-2 py-0.5 text-[#d6b77f]">
                          <Network className="h-3 w-3" /> Cross-Origin Bridge (No LLM)
                        </span>
                      )}
                      {typeof m.latencyMs === "number" && <span className="font-mono-tech text-[#a6b0bc]">{m.latencyMs}ms</span>}
                    </div>
                  )}

                  {m.role === "assistant" ? (
                    <MarkdownText content={m.content} />
                  ) : (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  )}
                  {m.hint && <p className="text-xs text-[#cbd4de]">{m.hint}</p>}

                  {m.canUseLocalBridge && m.originalQuery && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void runBridge(m.originalQuery!)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#82b3a4]/45 bg-[#82b3a4]/14 px-3 py-1.5 text-xs font-medium text-[#d7ece6] hover:bg-[#82b3a4]/22"
                      >
                        <Network className="h-3.5 w-3.5" /> Query DineBook Bridge (No LLM)
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowSettings(true)}
                        className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#cbd4de]"
                      >
                        Configure API key
                      </button>
                    </div>
                  )}

                  {m.partnerRestaurants && m.partnerRestaurants.length > 0 && (
                    <div className="grid gap-2 pt-2 sm:grid-cols-2">
                      {m.partnerRestaurants.map((r) => (
                        <div key={r.slug} className="space-y-1.5 rounded-xl border border-white/10 bg-[#10161d] p-3 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-[#f4f1ea]">{r.name}</span>
                            <span className="inline-flex items-center gap-0.5 text-[#d6b77f] tabular-nums">
                              <Star className="h-3 w-3 fill-[#d6b77f]" /> {r.rating}
                            </span>
                          </div>
                          <div className="text-xs text-[#a6b0bc] tabular-nums">
                            {r.neighborhood} · {formatInr(r.costForTwoInr)} for 2
                          </div>
                          <button
                            type="button"
                            onClick={() => setBookingTarget(r)}
                            className="w-full rounded-md bg-[#82b3a4] py-1.5 text-xs font-semibold text-[#0e1319] hover:bg-[#95c4b6]"
                          >
                            Book Table via MCP
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {m.recommendedHotels && m.recommendedHotels.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {m.recommendedHotels.map((h) => (
                        <button
                          key={h.slug}
                          type="button"
                          onClick={() => onNavigate(`/hotels/${h.slug}`)}
                          className="rounded-lg border border-[#d6b77f]/35 bg-[#10161d] px-3 py-1.5 text-xs text-[#f4f1ea] hover:border-[#d6b77f]"
                        >
                          {h.name} · {formatInr(h.startingNightlyInr)}/nt
                        </button>
                      ))}
                    </div>
                  )}

                  {m.trace && m.trace.length > 0 && (
                    <details className="pt-1 text-xs">
                      <summary className="cursor-pointer text-[#a6b0bc]">View cross-origin trace ({m.trace.length} hops)</summary>
                      <ol className="mt-2 space-y-1 font-mono-tech text-xs text-[#cbd4de]">
                        {m.trace.map((t) => (
                          <li key={t.step}>{t.step}. {t.hop} — {t.detail}</li>
                        ))}
                      </ol>
                    </details>
                  )}
                </div>
              </div>
            ))
          )}
          {busy && <div className="text-xs text-[#a6b0bc]">Coordinating across hotel &amp; partner dining agents…</div>}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(draft);
          }}
          className="flex items-center gap-2 border-t border-white/10 bg-[#10161d] p-3"
        >
          <input className="vs-input" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ask about rooms, luxury stays, or nearby dining…" />
          <button
            type="submit"
            disabled={busy || !draft.trim()}
            className="vs-btn-press inline-flex h-[42px] shrink-0 items-center gap-1.5 rounded-lg bg-[#d6b77f] px-4 text-sm font-medium text-[#0e1319] disabled:opacity-50"
          >
            <Send className="h-4 w-4" /> Ask
          </button>
        </form>
      </div>

      {!compact && (
        <aside className="space-y-4">
          <div className="vs-card space-y-3 p-4 text-xs">
            <div className="flex items-center gap-2 font-medium uppercase tracking-[0.08em] text-[#82b3a4]">
              <ShieldCheck className="h-4 w-4" /> Locked Private (<span className="font-mono-tech lowercase">sly_data</span>)
            </div>
            <div className="rounded-lg border border-[#d6b77f]/30 bg-[#d6b77f]/10 p-2.5">
              <div className="flex items-center gap-1.5 font-medium text-[#d6b77f]">
                <Lock className="h-3.5 w-3.5" /> Never sent to restaurants
              </div>
              <p className="mt-1 font-mono-tech text-xs text-[#ebe1cd]">
                room={user.activeRoomNumber} · folio={user.activeFolioId} · email · phone
              </p>
            </div>
            <p className="leading-relaxed text-[#a6b0bc]">
              DineBook partner status:{" "}
              <strong style={{ color: status?.partnerOnline ? "#82b3a4" : "#d98276" }}>
                {status?.partnerOnline ? "Online (:6101)" : "Offline"}
              </strong>
            </p>
          </div>
        </aside>
      )}

      {/* Explicit Confirmation Modal for Cross-Origin MCP Write */}
      {bookingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="vs-card w-full max-w-md space-y-4 p-6">
            <h3 className="font-display text-2xl font-semibold">Confirm Cross-Origin Reservation</h3>
            <p className="text-xs leading-relaxed text-[#a6b0bc]">
              StayFinder will call <span className="font-mono-tech text-[#82b3a4]">DineBook /mcp → create_reservation</span> for{" "}
              <strong className="text-[#f4f1ea]">{bookingTarget.name}</strong>. Your room number ({user.activeRoomNumber}) and folio ({user.activeFolioId}) stay locked inside the hotel.
            </p>
            <label className="block space-y-1 text-xs">
              <span className="text-[#a6b0bc]">Preferred seating time (tomorrow)</span>
              <select className="vs-input" value={bookingSlot} onChange={(e) => setBookingSlot(e.target.value)}>
                {["18:30", "19:00", "19:30", "20:00", "20:30", "21:00"].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setBookingTarget(null)} className="rounded-lg border border-white/15 px-4 py-2 text-xs text-[#cbd4de]">
                Cancel
              </button>
              <button
                type="button"
                disabled={bookingBusy}
                onClick={() => void confirmCrossOriginBooking()}
                className="rounded-lg bg-[#82b3a4] px-4 py-2 text-xs font-semibold text-[#0e1319]"
              >
                {bookingBusy ? "Booking via MCP…" : "Confirm Reservation"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
