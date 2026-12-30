import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Heart,
  Leaf,
  MapPin,
  Network,
  Phone,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import {
  formatInr,
  restaurantApi,
  type DemoUser,
  type GuestReview,
  type MenuCategory,
  type MenuItem,
  type Reservation,
  type RestaurantTable,
  type RestaurantVenue,
  type ReviewSummary,
  type SeatingZone,
} from "../api";

const ZONE_LABELS: Record<SeatingZone, { title: string; note: string }> = {
  patio: { title: "Garden Patio", note: "Quiet · heated outdoor tables" },
  dining_room: { title: "Main Dining Room", note: "Warm candlelit interior" },
  hearth: { title: "Hearth / Group Table", note: "Lively energy · up to 6" },
  chefs_counter: { title: "Chef’s Counter", note: "Front-row kitchen seats" },
};

const MENU_CATS: Array<{ id: MenuCategory | "all"; label: string }> = [
  { id: "all", label: "All Plates" },
  { id: "starters", label: "Starters" },
  { id: "wood_fired", label: "Wood-Fired" },
  { id: "mains", label: "Mains" },
  { id: "desserts", label: "Desserts" },
  { id: "drinks", label: "Drinks" },
];

export function DetailPage({
  slug,
  user,
  onToggleFavorite,
  onNavigate,
  onAskAi,
}: {
  slug: string;
  user: DemoUser;
  onToggleFavorite: (slug: string) => void;
  onNavigate: (to: string) => void;
  onAskAi: (venueSlug: string, prompt?: string) => void;
}) {
  const [venue, setVenue] = useState<RestaurantVenue | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [reviews, setReviews] = useState<GuestReview[]>([]);
  const [summary, setSummary] = useState<ReviewSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [cat, setCat] = useState<MenuCategory | "all">("all");
  const [date, setDate] = useState(() => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
  const [party, setParty] = useState(user.preferences.partySize || 2);
  const [zone, setZone] = useState<SeatingZone>("patio");

  // Review form
  const [revComment, setRevComment] = useState("");
  const [revRating, setRevRating] = useState(5);
  const [revDish, setRevDish] = useState("");
  const [revBusy, setRevBusy] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError(null);
    void restaurantApi
      .restaurantDetail(slug)
      .then((d) => {
        setVenue(d.restaurant);
        setMenu(d.menu);
        setTables(d.tables);
        setReviews(d.reviews);
        setSummary(d.reviewSummary);
        setRevDish(d.menu[0]?.name ?? "Signature Plate");
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Restaurant not found."))
      .finally(() => setLoading(false));
  }, [slug]);

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!venue || !revComment.trim()) return;
    setRevBusy(true);
    try {
      const res = await restaurantApi.createReview({
        restaurantSlug: venue.slug,
        userId: user.id,
        author: user.name,
        overall: revRating,
        food: revRating,
        service: revRating,
        ambiance: revRating,
        comment: revComment.trim(),
        dishMentioned: revDish || "Chef’s Selection",
      });
      setReviews((prev) => [res.review, ...prev]);
      setSummary(res.summary);
      setRevComment("");
    } finally {
      setRevBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-16 text-sm text-[#b5a798]">
        Loading restaurant details…
      </div>
    );
  }

  if (error || !venue) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-5 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold">Restaurant not found</h1>
        <p className="text-sm text-[#b5a798]">{error ?? "That listing may have moved."}</p>
        <button
          type="button"
          onClick={() => onNavigate("/restaurants")}
          className="rounded-lg bg-[#e5a952] px-4 py-2 text-sm font-medium text-[#110e0c]"
        >
          Browse all restaurants
        </button>
      </div>
    );
  }

  const isFav = user.favorites.includes(venue.slug);
  const filteredMenu = cat === "all" ? menu : menu.filter((m) => m.category === cat);
  const openSlots = tables.find((t) => t.zone === zone)?.availableSlots ?? tables[0]?.availableSlots ?? ["19:00", "19:30", "20:00"];

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-5 py-8 pb-20">
      <button
        type="button"
        onClick={() => onNavigate("/restaurants")}
        className="inline-flex items-center gap-1.5 text-sm text-[#b5a798] hover:text-[#f5efe6]"
      >
        <ArrowLeft className="h-4 w-4" /> Back to restaurants
      </button>

      {/* Gallery */}
      <div className="grid gap-3 md:grid-cols-[1.6fr_0.9fr]">
        <img
          src={venue.image}
          alt={venue.name}
          className="tp-photo aspect-[16/9] h-full w-full rounded-2xl object-cover"
        />
        <div className="hidden grid-rows-2 gap-3 md:grid">
          {venue.gallery.slice(1, 3).map((src, i) => (
            <img
              key={`${src}-${i}`}
              src={src}
              alt={`${venue.name} view ${i + 2}`}
              className="tp-photo h-full w-full rounded-2xl object-cover"
            />
          ))}
        </div>
      </div>

      {/* Main Split */}
      <div className="grid gap-8 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-10">
          {/* Header Info */}
          <div className="space-y-3 border-b border-white/10 pb-6">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full bg-[#e5a952]/14 px-2.5 py-0.5 font-medium text-[#e5a952]">
                {venue.restType}
              </span>
              {venue.wwawConnected && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#7fa98f]/16 px-2.5 py-0.5 text-[#a7ccb5]">
                  <Network className="h-3 w-3" /> WWAW AI Partner
                </span>
              )}
              <span className="text-[#b5a798]">{venue.noiseLevel} atmosphere</span>
            </div>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="font-display text-4xl font-semibold sm:text-5xl">{venue.name}</h1>
                <p className="mt-1 text-base text-[#d6c8b8]">{venue.tagline}</p>
              </div>
              <button
                type="button"
                onClick={() => onToggleFavorite(venue.slug)}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-2 text-xs text-[#f5efe6] hover:border-[#e5a952]/55"
              >
                <Heart className={`h-4 w-4 ${isFav ? "fill-[#e5a952] text-[#e5a952]" : ""}`} />
                {isFav ? "Saved" : "Save"}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-sm text-[#d6c8b8]">
              <span className="inline-flex items-center gap-1 font-medium tabular-nums text-[#e5a952]">
                <Star className="h-4 w-4 fill-[#e5a952]" /> {venue.rating} ({venue.votes.toLocaleString("en-IN")} votes)
              </span>
              <span className="tabular-nums">{formatInr(venue.costForTwoInr)} for two</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-4 w-4 text-[#b5a798]" /> {venue.neighborhood}
              </span>
            </div>
            <p className="max-w-2xl pt-2 text-sm leading-relaxed text-[#b5a798]">{venue.summary}</p>
            <div className="flex flex-wrap gap-2 pt-2">
              {venue.highlights.map((h) => (
                <span key={h} className="rounded-md border border-white/10 bg-[#181310] px-2.5 py-1 text-xs text-[#d6c8b8]">
                  {h}
                </span>
              ))}
            </div>
          </div>

          {/* Menu */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="font-display text-3xl font-semibold">Menu Highlights</h2>
              <button
                type="button"
                onClick={() => onAskAi(venue.slug, `Recommend dietary-safe dishes and wine pairings at ${venue.name}.`)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#e5a952] hover:underline"
              >
                <Sparkles className="h-3.5 w-3.5" /> Ask AI about allergens
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {MENU_CATS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCat(c.id)}
                  className={`rounded-full px-3 py-1 text-xs transition ${
                    cat === c.id
                      ? "bg-[#e5a952] font-medium text-[#110e0c]"
                      : "border border-white/12 text-[#d6c8b8] hover:border-[#e5a952]/40"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredMenu.map((item) => (
                <div key={item.id} className="tp-card space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#f5efe6]">{item.name}</h3>
                    <span className="shrink-0 font-mono-tech text-xs tabular-nums text-[#e5a952]">
                      {formatInr(item.priceInr)}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#b5a798]">{item.description}</p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {item.dietary.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 rounded bg-[#7fa98f]/15 px-1.5 py-0.5 text-xs text-[#a7ccb5]"
                      >
                        <Leaf className="h-2.5 w-2.5" /> {t.replace("_", "-")}
                      </span>
                    ))}
                    {item.allergens.length > 0 && (
                      <span className="rounded bg-white/8 px-1.5 py-0.5 text-xs text-[#b5a798]">
                        Contains: {item.allergens.join(", ")}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Reviews */}
          <section className="space-y-4">
            <div className="flex items-end justify-between">
              <h2 className="font-display text-3xl font-semibold">Diner Reviews</h2>
              {summary && summary.count > 0 && (
                <span className="text-xs tabular-nums text-[#b5a798]">
                  Food {summary.food} · Service {summary.service} · Ambiance {summary.ambiance}
                </span>
              )}
            </div>
            <form onSubmit={submitReview} className="tp-card space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm font-medium">Review as {user.name}</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRevRating(n)}
                      aria-label={`Rate ${n} stars`}
                      className="p-0.5"
                    >
                      <Star className={`h-4 w-4 ${n <= revRating ? "fill-[#e5a952] text-[#e5a952]" : "text-[#b5a798]/40"}`} />
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                className="tp-input min-h-[72px]"
                value={revComment}
                onChange={(e) => setRevComment(e.target.value)}
                placeholder="Share feedback on dishes, seating vibe, or service…"
              />
              <div className="flex flex-wrap items-center gap-2">
                <input
                  className="tp-input flex-1 text-xs"
                  value={revDish}
                  onChange={(e) => setRevDish(e.target.value)}
                  placeholder="Dish mentioned"
                />
                <button
                  type="submit"
                  disabled={revBusy || !revComment.trim()}
                  className="rounded-lg bg-[#e5a952] px-4 py-2 text-xs font-medium text-[#110e0c] disabled:opacity-50"
                >
                  {revBusy ? "Posting…" : "Post review"}
                </button>
              </div>
            </form>
            <div className="space-y-3">
              {reviews.map((r) => (
                <article key={r.id} className="tp-card space-y-1.5 p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#f5efe6]">{r.author}</span>
                    <span className="tabular-nums text-[#e5a952]">{r.overall}.0 ★ · {r.date}</span>
                  </div>
                  <p className="text-sm text-[#d6c8b8]">{r.comment}</p>
                  <p className="text-xs text-[#b5a798]">Standout dish: {r.dishMentioned}</p>
                </article>
              ))}
            </div>
          </section>
        </div>

        {/* Sticky Reservation Rail */}
        <aside className="space-y-4">
          <div className="tp-card sticky top-20 space-y-4 p-5">
            <h2 className="font-display text-2xl font-semibold">Reserve a Table</h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-[#b5a798]">Date</span>
                <input type="date" className="tp-input text-xs" value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
              <label className="space-y-1">
                <span className="text-[#b5a798]">Guests</span>
                <select className="tp-input text-xs" value={party} onChange={(e) => setParty(Number(e.target.value))}>
                  {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                    <option key={n} value={n}>{n} {n === 1 ? "guest" : "guests"}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block space-y-1 text-xs">
              <span className="text-[#b5a798]">Seating zone</span>
              <select className="tp-input text-xs" value={zone} onChange={(e) => setZone(e.target.value as SeatingZone)}>
                {Object.entries(ZONE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v.title}</option>
                ))}
              </select>
            </label>
            <div className="space-y-2">
              <div className="text-xs text-[#b5a798]">Available slots</div>
              <div className="grid grid-cols-3 gap-2">
                {openSlots.slice(0, 6).map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() =>
                      onNavigate(`/book/${venue.slug}?date=${date}&party=${party}&zone=${zone}&slot=${encodeURIComponent(slot)}`)
                    }
                    className="tp-btn-press rounded-lg bg-[#e5a952] py-2 text-xs font-medium tabular-nums text-[#110e0c] hover:bg-[#f0b968]"
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onAskAi(venue.slug)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/14 py-2.5 text-xs font-medium text-[#f5efe6] hover:border-[#e5a952]/55"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#e5a952]" /> Ask AI about {venue.name}
            </button>
            <div className="space-y-2 border-t border-white/10 pt-3 text-xs text-[#b5a798]">
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#e5a952]" />
                <span>{venue.address}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 shrink-0 text-[#e5a952]" />
                <span className="tabular-nums">{venue.phone}</span>
              </div>
              <div className="flex items-start gap-2">
                <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#e5a952]" />
                <span>{venue.hours.map((h) => `${h.days}: ${h.time}`).join(" · ")}</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function BookingPage({
  slug,
  user,
  initialParams,
  onBooked,
  onNavigate,
}: {
  slug: string;
  user: DemoUser;
  initialParams: URLSearchParams;
  onBooked: (res: Reservation) => void;
  onNavigate: (to: string) => void;
}) {
  const [venue, setVenue] = useState<RestaurantVenue | null>(null);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(
    initialParams.get("date") ?? new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
  );
  const [timeSlot, setTimeSlot] = useState(initialParams.get("slot") ?? "19:30");
  const [partySize, setPartySize] = useState(Number(initialParams.get("party") ?? user.preferences.partySize) || 2);
  const [zone, setZone] = useState<SeatingZone>((initialParams.get("zone") as SeatingZone) || user.preferences.seatingPreference || "patio");
  const [guestName, setGuestName] = useState(user.name);
  const [guestEmail, setGuestEmail] = useState(user.email);
  const [guestPhone, setGuestPhone] = useState(user.phone);
  const [occasion, setOccasion] = useState("Evening Dinner");
  const [dietaryNotes, setDietaryNotes] = useState(user.preferences.dietary.join(", "));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<Reservation | null>(null);

  useEffect(() => {
    setLoading(true);
    void restaurantApi
      .restaurantDetail(slug)
      .then((d) => setVenue(d.restaurant))
      .catch(() => setVenue(null))
      .finally(() => setLoading(false));
  }, [slug]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!venue) return;
    if (!guestName.trim()) {
      setError("Please enter the guest name.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { reservation } = await restaurantApi.createReservation({
        restaurantSlug: venue.slug,
        userId: user.id,
        guestName: guestName.trim(),
        guestEmail: guestEmail.trim(),
        guestPhone: guestPhone.trim(),
        partySize,
        date,
        timeSlot,
        zone,
        occasion,
        dietaryNotes: dietaryNotes.trim(),
      });
      setConfirmed(reservation);
      onBooked(reservation);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete reservation.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <div className="mx-auto max-w-4xl px-5 py-16 text-sm text-[#b5a798]">Preparing reservation…</div>;
  }

  if (!venue) {
    return (
      <div className="mx-auto max-w-lg space-y-4 px-5 py-20 text-center">
        <h1 className="font-display text-3xl">Venue not found</h1>
        <button type="button" onClick={() => onNavigate("/restaurants")} className="rounded-lg bg-[#e5a952] px-4 py-2 text-sm text-[#110e0c]">
          Back to directory
        </button>
      </div>
    );
  }

  if (confirmed) {
    return (
      <div className="mx-auto max-w-xl px-5 py-16">
        <div className="tp-card space-y-5 p-8 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#7fa98f]/20 text-[#a7ccb5]">
            <CheckCircle2 className="h-6 w-6" />
          </span>
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.08em] text-[#e5a952]">Table Confirmed</p>
            <h1 className="font-display text-4xl font-semibold">{confirmed.restaurantName}</h1>
            <p className="font-mono-tech text-sm tabular-nums text-[#a7ccb5]">Code {confirmed.confirmationCode}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-[#14100d] p-4 text-left text-xs">
            <div><span className="text-[#b5a798]">Date</span><div className="mt-0.5 font-medium tabular-nums">{confirmed.date}</div></div>
            <div><span className="text-[#b5a798]">Time</span><div className="mt-0.5 font-medium tabular-nums">{confirmed.timeSlot}</div></div>
            <div><span className="text-[#b5a798]">Party</span><div className="mt-0.5 font-medium">{confirmed.partySize} guests</div></div>
            <div><span className="text-[#b5a798]">Seating</span><div className="mt-0.5 font-medium">{ZONE_LABELS[confirmed.zone].title}</div></div>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate("/profile")}
              className="rounded-lg bg-[#e5a952] px-5 py-2.5 text-sm font-medium text-[#110e0c]"
            >
              View in My Bookings
            </button>
            <button
              type="button"
              onClick={() => onNavigate("/restaurants")}
              className="rounded-lg border border-white/15 px-5 py-2.5 text-sm text-[#f5efe6]"
            >
              Explore more restaurants
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-5 py-10">
      <button
        type="button"
        onClick={() => onNavigate(`/restaurants/${venue.slug}`)}
        className="inline-flex items-center gap-1.5 text-sm text-[#b5a798] hover:text-[#f5efe6]"
      >
        <ArrowLeft className="h-4 w-4" /> Back to {venue.name}
      </button>

      <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <form onSubmit={submit} className="tp-card space-y-5 p-6">
          <div>
            <p className="text-xs uppercase tracking-[0.08em] text-[#e5a952]">Complete Reservation</p>
            <h1 className="font-display mt-1 text-3xl font-semibold">{venue.name}</h1>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="text-[#b5a798]">Date</span>
              <input type="date" className="tp-input" value={date} onChange={(e) => setDate(e.target.value)} required />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#b5a798]">Time slot</span>
              <select className="tp-input" value={timeSlot} onChange={(e) => setTimeSlot(e.target.value)}>
                {["18:00", "18:30", "19:00", "19:30", "20:00", "20:30", "21:00", "21:30"].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#b5a798]">Party size</span>
              <select className="tp-input" value={partySize} onChange={(e) => setPartySize(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                  <option key={n} value={n}>{n} {n === 1 ? "guest" : "guests"}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#b5a798]">Seating zone</span>
              <select className="tp-input" value={zone} onChange={(e) => setZone(e.target.value as SeatingZone)}>
                {Object.entries(ZONE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v.title}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-4 border-t border-white/10 pt-5">
            <h2 className="text-sm font-medium text-[#f5efe6]">Guest details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1 text-xs sm:col-span-2">
                <span className="text-[#b5a798]">Full name</span>
                <input className="tp-input" value={guestName} onChange={(e) => setGuestName(e.target.value)} required />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[#b5a798]">Email (stays private)</span>
                <input type="email" className="tp-input" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[#b5a798]">Phone (stays private)</span>
                <input className="tp-input" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} />
              </label>
              <label className="space-y-1 text-xs sm:col-span-2">
                <span className="text-[#b5a798]">Occasion</span>
                <select className="tp-input" value={occasion} onChange={(e) => setOccasion(e.target.value)}>
                  <option>Evening Dinner</option>
                  <option>Anniversary</option>
                  <option>Birthday</option>
                  <option>Business Meal</option>
                  <option>Family Lunch</option>
                </select>
              </label>
              <label className="space-y-1 text-xs sm:col-span-2">
                <span className="text-[#b5a798]">Dietary notes &amp; allergies</span>
                <textarea className="tp-input min-h-[72px]" value={dietaryNotes} onChange={(e) => setDietaryNotes(e.target.value)} />
              </label>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-[#c8633e]/40 bg-[#c8633e]/12 px-3 py-2 text-xs text-[#f1a184]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="tp-btn-press w-full rounded-xl bg-[#e5a952] py-3 text-sm font-semibold text-[#110e0c] hover:bg-[#f0b968] disabled:opacity-50"
          >
            {busy ? "Confirming reservation…" : "Confirm free reservation"}
          </button>
        </form>

        <aside className="tp-card h-fit space-y-4 overflow-hidden p-5">
          <img src={venue.image} alt={venue.name} className="tp-photo aspect-[16/10] w-full rounded-xl object-cover" />
          <div className="space-y-1">
            <h3 className="font-display text-2xl font-semibold">{venue.name}</h3>
            <p className="text-xs text-[#b5a798]">{venue.address}</p>
          </div>
          <div className="space-y-2 border-t border-white/10 pt-3 text-xs text-[#d6c8b8]">
            <div className="flex items-center gap-2"><Calendar className="h-3.5 w-3.5 text-[#e5a952]" /> <span className="tabular-nums">{date} · {timeSlot}</span></div>
            <div className="flex items-center gap-2"><Users className="h-3.5 w-3.5 text-[#e5a952]" /> {partySize} guests · {ZONE_LABELS[zone].title}</div>
          </div>
          <p className="border-t border-white/10 pt-3 text-xs leading-relaxed text-[#b5a798]">
            {venue.policies.cancellation} Approx {formatInr(venue.costForTwoInr)} for two (pay directly at venue).
          </p>
        </aside>
      </div>
    </div>
  );
}
