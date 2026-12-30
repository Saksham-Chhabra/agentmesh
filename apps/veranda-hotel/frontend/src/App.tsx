import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Car,
  Check,
  CheckCircle2,
  Lock,
  Network,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  UtensilsCrossed,
} from "lucide-react";
import { useRouter } from "./useRouter";

interface Suite {
  id: string;
  name: string;
  sizeSqm: number;
  maxGuests: number;
  nightlyInr: number;
  bed: string;
  view: string;
  perks: string[];
}

interface PartnerRest {
  slug: string;
  name: string;
  neighborhood: string;
  rating: number;
  costForTwoInr: number;
  cuisines: string[];
}

interface Overview {
  property: {
    name: string;
    tagline: string;
    address: string;
    phone: string;
    checkIn: string;
    checkOut: string;
    breakfast: string;
    heroImage: string;
  };
  suites: Suite[];
  guest: {
    name: string;
    email: string;
    roomNumber: string;
    folioId: string;
    suiteName: string;
    checkIn: string;
    checkOut: string;
    dietary: string[];
  };
  stays: Array<{ id: string; code: string; suiteName: string; checkIn: string; checkOut: string; nights: number; totalInr: number; status: string }>;
  tickets: Array<{ id: string; code: string; category: string; notes: string; status: string }>;
  linkedDiningReservations: Array<{ id: string; confirmationCode: string; restaurantName: string; date: string; timeSlot: string; partySize: number }>;
  wwaw: { manifestUrl: string; linksUrl: string; partnerManifestUrl: string };
}

const fmtInr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function App() {
  const { pathname, navigate } = useRouter();
  const [data, setData] = useState<Overview | null>(null);
  const [partners, setPartners] = useState<PartnerRest[]>([]);
  const [partnersOnline, setPartnersOnline] = useState(false);
  const [loading, setLoading] = useState(true);

  // Stay booking state
  const [suiteId, setSuiteId] = useState("veranda-terrace");
  const [nights, setNights] = useState(2);
  const [stayDone, setStayDone] = useState<string | null>(null);

  // Dining booking modal
  const [bookTarget, setBookTarget] = useState<PartnerRest | null>(null);
  const [slot, setSlot] = useState("19:30");
  const [diningNotice, setDiningNotice] = useState<string | null>(null);

  // Concierge chat state
  const [chatInput, setChatInput] = useState("");
  const [chatLog, setChatLog] = useState<Array<{ role: "user" | "assistant"; text: string; mode?: string; restaurants?: PartnerRest[]; canBridge?: boolean; query?: string }>>([]);
  const [chatBusy, setChatBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, pd] = await Promise.all([
        fetch("/api/overview").then((r) => r.json() as Promise<Overview>),
        fetch("/api/dining/partners").then((r) => r.json() as Promise<{ online: boolean; restaurants: PartnerRest[] }>),
      ]);
      setData(ov);
      setPartnersOnline(pd.online);
      setPartners(pd.restaurants ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function submitStay(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/stays", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ suiteId, nights }),
    }).then((r) => r.json() as Promise<{ stay: { code: string; suiteName: string } }>);
    setStayDone(`Confirmed ${res.stay.code} for ${res.stay.suiteName}.`);
    void load();
  }

  async function confirmDiningBooking() {
    if (!bookTarget || !data) return;
    const res = await fetch("/api/dining/book", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        restaurantSlug: bookTarget.slug,
        guestName: data.guest.name,
        partySize: 2,
        timeSlot: slot,
        zone: "patio",
        writeConfirmed: true,
        idempotencyKey: `vh-${bookTarget.slug}-${Date.now()}`,
      }),
    }).then((r) => r.json() as Promise<{ ok?: boolean; error?: string; reservation?: { confirmationCode: string; restaurantName: string } }>);
    if (res.ok && res.reservation) {
      setDiningNotice(`Table booked via DineBook MCP: ${res.reservation.confirmationCode} at ${res.reservation.restaurantName}. Room ${data.guest.roomNumber} & Folio ${data.guest.folioId} stayed private.`);
      setBookTarget(null);
      void load();
    } else {
      setDiningNotice(res.error ?? "Booking failed.");
    }
  }

  async function sendChat(text: string) {
    const clean = text.trim();
    if (!clean || chatBusy) return;
    setChatInput("");
    setChatLog((prev) => [...prev, { role: "user", text: clean }]);
    setChatBusy(true);
    try {
      const res = await fetch("/api/concierge/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: clean }),
      }).then((r) => r.json() as Promise<{ mode: string; reply?: string; error?: string; hint?: string; canUseLocalBridge?: boolean }>);
      setChatLog((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.reply ?? `${res.error ?? "AgentMesh offline."} ${res.hint ?? ""}`.trim(),
          mode: res.mode,
          canBridge: res.canUseLocalBridge,
          query: clean,
        },
      ]);
    } finally {
      setChatBusy(false);
    }
  }

  async function runBridge(query: string) {
    setChatBusy(true);
    try {
      const res = await fetch("/api/concierge/bridge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: query }),
      }).then((r) => r.json() as Promise<{ reply: string; restaurants: PartnerRest[] }>);
      setChatLog((prev) => [...prev, { role: "assistant", text: res.reply, mode: "local_bridge", restaurants: res.restaurants }]);
    } finally {
      setChatBusy(false);
    }
  }

  if (loading || !data) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-[#5b6662]">Loading Palm Courtyard Hotel…</div>;
  }

  const navItems = [
    { label: "Home", path: "/" },
    { label: "Suites", path: "/suites" },
    { label: "Dining Partners", path: "/dining" },
    { label: "Book Stay", path: "/book" },
    { label: "Concierge", path: "/concierge" },
    { label: "Guest Portal", path: "/profile" },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-[rgba(28,38,35,0.1)] bg-[#f6f3ed]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
          <button type="button" onClick={() => navigate("/")} className="flex items-center gap-2.5 text-left">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1c2623] text-[#f6f3ed]">
              <Building2 className="h-5 w-5" />
            </span>
            <span>
              <span className="font-display block text-xl leading-none">{data.property.name}</span>
              <span className="block text-xs uppercase tracking-[0.08em] text-[#8b6f47]">Indiranagar</span>
            </span>
          </button>

          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((i) => (
              <button
                key={i.path}
                type="button"
                onClick={() => navigate(i.path)}
                className={`rounded-lg px-3 py-1.5 text-sm ${
                  (i.path === "/" ? pathname === "/" : pathname.startsWith(i.path))
                    ? "bg-[#1c2623] text-[#f6f3ed]"
                    : "text-[#424d49] hover:bg-black/5"
                }`}
              >
                {i.label}
              </button>
            ))}
          </nav>

          <span className="hidden rounded-full border border-[#3e6b5c]/30 bg-[#3e6b5c]/10 px-3 py-1 text-xs font-medium text-[#3e6b5c] sm:inline-flex">
            Room {data.guest.roomNumber} · {partnersOnline ? "DineBook Online" : "DineBook Offline"}
          </span>
        </div>
      </header>

      <main className="flex-1">
        {pathname === "/" && (
          <div className="space-y-16 pb-16">
            <section className="mx-auto grid max-w-6xl gap-10 px-5 pt-12 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
              <div className="space-y-5">
                <p className="text-xs font-medium uppercase tracking-[0.08em] text-[#8b6f47]">
                  Standalone Boutique Residence · 100 Feet Road
                </p>
                <h1 className="font-display text-5xl leading-[1.06] tracking-[-0.02em] sm:text-6xl">
                  Calm courtyard living, steps from Bengaluru’s finest kitchens.
                </h1>
                <p className="max-w-lg text-base leading-relaxed text-[#4f5a56]">
                  Stay under rain trees and let our private AI concierge discover menus, verify allergens, and confirm
                  tables across <em>Saffron &amp; Ember</em> and DineBook — without sharing your room or folio.
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <button type="button" onClick={() => navigate("/book")} className="rounded-xl bg-[#1c2623] px-5 py-3 text-sm font-medium text-[#f6f3ed] hover:bg-[#2a3833]">
                    Book a suite
                  </button>
                  <button type="button" onClick={() => navigate("/dining")} className="rounded-xl border border-[#1c2623]/20 bg-white px-5 py-3 text-sm font-medium text-[#1c2623] hover:border-[#8b6f47]">
                    Ask where to eat
                  </button>
                </div>
              </div>
              <img src={data.property.heroImage} alt={data.property.name} className="vh-photo aspect-[16/10] w-full rounded-2xl object-cover shadow-lg" />
            </section>

            <section className="mx-auto max-w-6xl space-y-5 px-5">
              <h2 className="font-display text-3xl">Signature Suites</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {data.suites.map((s) => (
                  <div key={s.id} className="vh-card flex flex-col justify-between gap-3 p-5">
                    <div className="space-y-1.5">
                      <h3 className="font-display text-2xl">{s.name}</h3>
                      <p className="text-xs text-[#5b6662]">{s.sizeSqm} sqm · {s.bed} · {s.view}</p>
                    </div>
                    <div className="flex items-end justify-between border-t border-black/8 pt-3">
                      <span className="font-display text-2xl tabular-nums text-[#8b6f47]">{fmtInr(s.nightlyInr)}</span>
                      <button type="button" onClick={() => { setSuiteId(s.id); navigate("/book"); }} className="text-xs font-medium text-[#3e6b5c] hover:underline">
                        Select
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {pathname === "/suites" && (
          <div className="mx-auto max-w-6xl space-y-6 px-5 py-12">
            <h1 className="font-display text-4xl">Suites &amp; Sanctuaries</h1>
            <div className="grid gap-5 md:grid-cols-2">
              {data.suites.map((s) => (
                <div key={s.id} className="vh-card space-y-3 p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="font-display text-3xl">{s.name}</h2>
                      <p className="text-xs text-[#5b6662]">{s.sizeSqm} sqm · Up to {s.maxGuests} guests · {s.view}</p>
                    </div>
                    <div className="text-right">
                      <div className="font-display text-2xl tabular-nums text-[#8b6f47]">{fmtInr(s.nightlyInr)}</div>
                      <div className="text-xs text-[#5b6662]">per night</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {s.perks.map((p) => (
                      <span key={p} className="inline-flex items-center gap-1 rounded-full bg-[#3e6b5c]/10 px-2.5 py-1 text-xs text-[#3e6b5c]">
                        <Check className="h-3 w-3" /> {p}
                      </span>
                    ))}
                  </div>
                  <button type="button" onClick={() => { setSuiteId(s.id); navigate("/book"); }} className="rounded-lg bg-[#1c2623] px-4 py-2 text-xs font-medium text-[#f6f3ed]">
                    Book this suite
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {pathname === "/dining" && (
          <div className="mx-auto max-w-6xl space-y-6 px-5 py-12">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.08em] text-[#3e6b5c]">Live DineBook MCP Federation</p>
                <h1 className="font-display mt-1 text-4xl">Partner Dining Near Palm Courtyard Hotel</h1>
                <p className="mt-1 text-sm text-[#5b6662]">
                  Book directly onto DineBook via MCP. Private room {data.guest.roomNumber} &amp; folio {data.guest.folioId} never cross origins.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs text-[#3e6b5c]"><Car className="h-4 w-4" /> Complimentary EV Shuttle</span>
            </div>
            {diningNotice && (
              <div className="flex items-start gap-2 rounded-xl border border-[#3e6b5c]/30 bg-[#3e6b5c]/10 p-4 text-sm text-[#1c2623]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#3e6b5c]" /> {diningNotice}
              </div>
            )}
            {!partnersOnline ? (
              <div className="vh-card p-8 text-center text-sm text-[#5b6662]">
                Start DineBook (<code className="font-mono-tech">npm --workspace=@agentmesh/restaurant start</code>) to see live partner kitchens.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {partners.map((p) => (
                  <div key={p.slug} className="vh-card flex flex-col justify-between gap-3 p-5">
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-2xl">{p.name}</h3>
                        <span className="inline-flex items-center gap-0.5 text-xs font-medium tabular-nums text-[#8b6f47]">
                          <Star className="h-3 w-3 fill-[#8b6f47]" /> {p.rating}
                        </span>
                      </div>
                      <p className="text-xs text-[#5b6662]">{p.cuisines.join(" · ")}</p>
                      <p className="text-xs tabular-nums text-[#1c2623]">{p.neighborhood} · {fmtInr(p.costForTwoInr)} for 2</p>
                    </div>
                    <button type="button" onClick={() => setBookTarget(p)} className="w-full rounded-lg bg-[#3e6b5c] py-2 text-xs font-medium text-white hover:bg-[#32574b]">
                      Book via MCP
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {pathname === "/book" && (
          <div className="mx-auto max-w-xl space-y-5 px-5 py-12">
            <h1 className="font-display text-4xl">Book Your Stay</h1>
            <form onSubmit={submitStay} className="vh-card space-y-4 p-6">
              <label className="block space-y-1 text-xs">
                <span className="text-[#5b6662]">Suite</span>
                <select className="vh-input" value={suiteId} onChange={(e) => setSuiteId(e.target.value)}>
                  {data.suites.map((s) => <option key={s.id} value={s.id}>{s.name} — {fmtInr(s.nightlyInr)}/night</option>)}
                </select>
              </label>
              <label className="block space-y-1 text-xs">
                <span className="text-[#5b6662]">Nights</span>
                <input type="number" min={1} max={14} className="vh-input" value={nights} onChange={(e) => setNights(Math.max(1, Number(e.target.value) || 1))} />
              </label>
              {stayDone && <p className="rounded-lg bg-[#3e6b5c]/12 px-3 py-2 text-xs text-[#3e6b5c]">{stayDone}</p>}
              <button type="submit" className="w-full rounded-lg bg-[#1c2623] py-3 text-sm font-medium text-[#f6f3ed]">
                Confirm Stay · {fmtInr(Math.round((data.suites.find((s) => s.id === suiteId)?.nightlyInr ?? 13500) * nights * 1.18))}
              </button>
            </form>
          </div>
        )}

        {pathname === "/concierge" && (
          <div className="mx-auto max-w-4xl space-y-5 px-5 py-12">
            <div>
              <p className="text-xs uppercase tracking-[0.08em] text-[#3e6b5c]">In-Stay AI Concierge</p>
              <h1 className="font-display mt-1 text-4xl">Ask Palm Courtyard Hotel</h1>
            </div>
            <div className="vh-card flex flex-col" style={{ minHeight: "480px" }}>
              <div className="flex-1 space-y-3 overflow-y-auto p-5">
                {chatLog.length === 0 ? (
                  <div className="space-y-3 py-12 text-center">
                    <Sparkles className="mx-auto h-6 w-6 text-[#8b6f47]" />
                    <p className="text-sm text-[#5b6662]">Ask where to eat near the hotel, check suites, or request our EV shuttle.</p>
                    <button type="button" onClick={() => void sendChat("Where can I eat vegetarian near the hotel tonight?")} className="rounded-full border border-[#3e6b5c]/35 px-4 py-1.5 text-xs text-[#3e6b5c]">
                      Where can I eat vegetarian near the hotel tonight?
                    </button>
                  </div>
                ) : chatLog.map((m, i) => (
                  <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[85%] space-y-2 rounded-2xl px-4 py-3 text-sm ${m.role === "user" ? "bg-[#1c2623] text-[#f6f3ed]" : "bg-[#f6f3ed] text-[#1c2623]"}`}>
                      <p className="whitespace-pre-wrap">{m.text}</p>
                      {m.canBridge && m.query && (
                        <button type="button" onClick={() => void runBridge(m.query!)} className="inline-flex items-center gap-1 rounded-lg bg-[#3e6b5c] px-3 py-1.5 text-xs font-medium text-white">
                          <Network className="h-3.5 w-3.5" /> Query DineBook Bridge (No LLM)
                        </button>
                      )}
                      {m.restaurants && m.restaurants.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {m.restaurants.map((r) => (
                            <button key={r.slug} type="button" onClick={() => setBookTarget(r)} className="rounded-lg border border-[#3e6b5c]/35 bg-white px-3 py-1.5 text-xs font-medium text-[#3e6b5c]">
                              Book {r.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <form onSubmit={(e) => { e.preventDefault(); void sendChat(chatInput); }} className="flex gap-2 border-t border-black/10 p-3">
                <input className="vh-input" value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Ask your hotel concierge…" />
                <button type="submit" disabled={chatBusy} className="inline-flex items-center gap-1.5 rounded-lg bg-[#1c2623] px-4 text-sm text-[#f6f3ed]">
                  <Send className="h-4 w-4" /> Send
                </button>
              </form>
            </div>
          </div>
        )}

        {pathname === "/profile" && (
          <div className="mx-auto max-w-5xl space-y-6 px-5 py-12">
            <div className="vh-card flex flex-wrap items-center justify-between gap-4 p-6">
              <div>
                <h1 className="font-display text-3xl">{data.guest.name}</h1>
                <p className="text-xs text-[#5b6662]">In-House Guest · Room {data.guest.roomNumber} · {data.guest.suiteName} · Folio {data.guest.folioId}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#3e6b5c]/10 px-3 py-1 text-xs text-[#3e6b5c]">
                <Lock className="h-3.5 w-3.5" /> Private in <code className="font-mono-tech">sly_data</code>
              </span>
            </div>
            <div className="grid gap-5 md:grid-cols-2">
              <div className="vh-card space-y-3 p-5">
                <h2 className="font-display text-2xl">My Stays</h2>
                {data.stays.map((s) => (
                  <div key={s.id} className="rounded-lg bg-[#f6f3ed] p-3 text-xs">
                    <div className="font-semibold">{s.suiteName} ({s.code})</div>
                    <div className="text-[#5b6662] tabular-nums">{s.checkIn} → {s.checkOut} · {fmtInr(s.totalInr)}</div>
                  </div>
                ))}
              </div>
              <div className="vh-card space-y-3 p-5">
                <h2 className="font-display text-2xl flex items-center gap-2"><UtensilsCrossed className="h-5 w-5 text-[#8b6f47]" /> Linked Dining Bookings</h2>
                {data.linkedDiningReservations.length === 0 ? (
                  <p className="text-xs text-[#5b6662]">No partner tables booked yet. Visit Dining Partners to reserve via DineBook MCP.</p>
                ) : data.linkedDiningReservations.map((r) => (
                  <div key={r.confirmationCode} className="rounded-lg bg-[#f6f3ed] p-3 text-xs">
                    <div className="font-semibold">{r.restaurantName} · {r.confirmationCode}</div>
                    <div className="text-[#5b6662] tabular-nums">{r.date} at {r.timeSlot} · {r.partySize} guests</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="vh-card flex items-start gap-3 p-4 text-xs text-[#5b6662]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#3e6b5c]" />
              <span>When booking across origins, only party size, dietary preference, and slot cross to DineBook. Room {data.guest.roomNumber}, email, phone, and Folio {data.guest.folioId} remain locked here.</span>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-black/8 py-6 text-center text-xs text-[#5b6662]">
        {data.property.name} · {data.property.address} · Connected via AgentMesh &amp; WWAW MVP 0.3
      </footer>

      {bookTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
          <div className="vh-card w-full max-w-md space-y-4 p-6">
            <h2 className="font-display text-2xl">Confirm Table at {bookTarget.name}</h2>
            <p className="text-xs text-[#5b6662]">
              Calls DineBook MCP (<code className="font-mono-tech">create_reservation</code>) with <code className="font-mono-tech">writeConfirmed: true</code>. Your Room {data.guest.roomNumber} &amp; Folio {data.guest.folioId} are stripped.
            </p>
            <select className="vh-input" value={slot} onChange={(e) => setSlot(e.target.value)}>
              {["18:30", "19:00", "19:30", "20:00", "20:30"].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setBookTarget(null)} className="rounded-lg border border-black/15 px-4 py-2 text-xs">Cancel</button>
              <button type="button" onClick={() => void confirmDiningBooking()} className="rounded-lg bg-[#3e6b5c] px-4 py-2 text-xs font-medium text-white">Confirm Reservation</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
