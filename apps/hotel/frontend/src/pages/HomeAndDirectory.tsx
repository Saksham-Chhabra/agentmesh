import { useEffect, useState } from "react";
import { ArrowRight, RotateCcw, Search, Sparkles } from "lucide-react";
import { hotelApi, type DemoUser, type HotelProperty, type PlatformPayload } from "../api";
import { HotelCard } from "../components/HotelCard";

const COLLECTIONS = [
  "Indiranagar Boutique",
  "Heritage Palaces",
  "EV Dining Shuttle",
  "Quiet Retreats",
  "All-Suite Living",
  "Lake & Skyline Views",
];

export function HomePage({
  platform,
  user,
  onToggleFavorite,
  onNavigate,
}: {
  platform: PlatformPayload;
  user: DemoUser;
  onToggleFavorite: (slug: string) => void;
  onNavigate: (to: string) => void;
}) {
  const [featured, setFeatured] = useState<HotelProperty[]>([]);
  const [total, setTotal] = useState(7);
  const [q, setQ] = useState("");
  const [area, setArea] = useState("all");

  useEffect(() => {
    void hotelApi.hotels({ sort: "featured" }).then((r) => {
      setTotal(r.count);
      setFeatured(r.hotels.slice(0, 4));
    }).catch(() => {});
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (q.trim()) qs.set("q", q.trim());
    if (area !== "all") qs.set("neighborhood", area);
    onNavigate(`/hotels${qs.toString() ? `?${qs.toString()}` : ""}`);
  }

  return (
    <div className="space-y-16 pb-16">
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0">
          <img
            src="/images/veranda-house.jpg"
            alt="Palm Courtyard Hotel courtyard"
            className="h-full w-full object-cover object-center opacity-50"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(14,19,25,0.52) 0%, rgba(14,19,25,0.74) 56%, rgba(14,19,25,1) 100%)",
            }}
          />
        </div>
        <div className="relative mx-auto max-w-6xl space-y-7 px-5 pb-16 pt-20 sm:pt-24">
          <div className="max-w-2xl space-y-4">
            <p className="text-xs font-medium uppercase tracking-[0.08em] text-[#d6b77f]">
              Bengaluru Stay Registry · {total} Curated Properties
            </p>
            <h1 className="font-display text-5xl font-semibold leading-[1.06] tracking-[-0.02em] text-[#f4f1ea] sm:text-6xl">
              Boutique sanctuaries connected to the city’s best tables.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-[#dbe1e8]">
              From frangipani courtyards in Indiranagar to heritage palaces on MG Road — book your stay and let our
              private AI concierge arrange dinner on DineBook without leaking room details.
            </p>
          </div>

          <form
            onSubmit={submit}
            className="flex max-w-3xl flex-col gap-2 rounded-2xl border border-white/14 bg-[#151c25]/92 p-2.5 shadow-2xl backdrop-blur-md sm:flex-row sm:items-center"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a6b0bc]" />
              <input
                className="vs-input border-transparent bg-transparent pl-9 focus-visible:shadow-none"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search hotel, palace, or amenity…"
              />
            </div>
            <select className="vs-input sm:w-48" value={area} onChange={(e) => setArea(e.target.value)}>
              <option value="all">All Bengaluru</option>
              {platform.neighborhoods.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
            <button
              type="submit"
              className="vs-btn-press inline-flex h-[44px] shrink-0 items-center justify-center rounded-xl bg-[#d6b77f] px-6 text-sm font-medium text-[#0e1319] hover:bg-[#e3c794]"
            >
              Search stays
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {COLLECTIONS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onNavigate(`/hotels?collection=${encodeURIComponent(c)}`)}
                className="rounded-full border border-white/18 bg-[#0e1319]/60 px-3.5 py-1.5 text-xs text-[#f4f1ea] backdrop-blur-sm hover:border-[#d6b77f]/60 hover:text-[#d6b77f]"
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl space-y-6 px-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.08em] text-[#d6b77f]">Featured Collection</p>
            <h2 className="font-display mt-1 text-4xl font-semibold">Where to Stay in Bengaluru</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("/hotels")}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#d6b77f] hover:underline"
          >
            View all {total} hotels <ArrowRight className="h-4 w-4" />
          </button>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {featured.map((h) => (
            <HotelCard
              key={h.slug}
              hotel={h}
              isFavorite={user.favorites.includes(h.slug)}
              onToggleFavorite={onToggleFavorite}
              onOpen={(slug) => onNavigate(`/hotels/${slug}`)}
              onBook={(slug) => onNavigate(`/book/${slug}`)}
            />
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5">
        <div className="vs-card grid gap-8 overflow-hidden p-6 sm:p-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#82b3a4]/16 px-3 py-1 text-xs font-medium text-[#a7d2c5]">
              <Sparkles className="h-3.5 w-3.5" /> Cross-Origin Dining Concierge
            </span>
            <h2 className="font-display text-4xl font-semibold leading-[1.1]">
              Ask your hotel where to eat — book straight onto DineBook.
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-[#a6b0bc]">
              StayFinder delegates food queries securely to partner restaurants over WWAW + MCP. Your room number,
              email, and folio stay locked inside your hotel account while confirmed table bookings sync cleanly.
            </p>
            <div className="flex flex-wrap gap-2">
              {["Where can I eat gluten-free near Indiranagar?", "Vegan dinner spots for 4 tonight"].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onNavigate(`/concierge?q=${encodeURIComponent(p)}`)}
                  className="rounded-lg border border-white/14 bg-[#10161d] px-3 py-2 text-xs text-[#f4f1ea] hover:border-[#d6b77f]/55"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
          <img src="/images/oberoi.jpg" alt="Garden luxury hotel" className="vs-photo aspect-[16/10] w-full rounded-xl object-cover" />
        </div>
      </section>
    </div>
  );
}

export function DirectoryPage({
  platform,
  user,
  initialParams,
  onToggleFavorite,
  onNavigate,
}: {
  platform: PlatformPayload;
  user: DemoUser;
  initialParams: URLSearchParams;
  onToggleFavorite: (slug: string) => void;
  onNavigate: (to: string) => void;
}) {
  const [q, setQ] = useState(initialParams.get("q") ?? "");
  const [neighborhood, setNeighborhood] = useState(initialParams.get("neighborhood") ?? "all");
  const [category, setCategory] = useState(initialParams.get("category") ?? "all");
  const [amenity, setAmenity] = useState(initialParams.get("amenity") ?? "all");
  const [collection, setCollection] = useState(initialParams.get("collection") ?? "all");
  const [sort, setSort] = useState(initialParams.get("sort") ?? "featured");
  const [hotels, setHotels] = useState<HotelProperty[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    void hotelApi
      .hotels({ q, neighborhood, category, amenity, collection, sort })
      .then((r) => setHotels(r.hotels))
      .finally(() => setLoading(false));
  }, [q, neighborhood, category, amenity, collection, sort]);

  function reset() {
    setQ("");
    setNeighborhood("all");
    setCategory("all");
    setAmenity("all");
    setCollection("all");
    setSort("featured");
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-5 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.08em] text-[#d6b77f]">Hotel Registry</p>
          <h1 className="font-display mt-1 text-4xl font-semibold">Bengaluru Stays</h1>
        </div>
        <span className="text-sm tabular-nums text-[#a6b0bc]">{loading ? "Updating…" : `${hotels.length} properties`}</span>
      </div>

      <div className="vs-card grid gap-3 p-4 md:grid-cols-[1.5fr_repeat(4,1fr)]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a6b0bc]" />
          <input className="vs-input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search hotel or feature…" />
        </div>
        <select className="vs-input" value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)}>
          <option value="all">All areas</option>
          {platform.neighborhoods.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <select className="vs-input" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">All styles</option>
          <option value="boutique">Boutique</option>
          <option value="luxury_palace">Luxury Palace</option>
          <option value="all_suite">All-Suite</option>
          <option value="contemporary">Contemporary</option>
        </select>
        <select className="vs-input" value={amenity} onChange={(e) => setAmenity(e.target.value)}>
          <option value="all">Any amenity</option>
          {["Pool", "Spa", "EV Shuttle", "Breakfast", "Butler"].map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <select className="vs-input" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="featured">Featured</option>
          <option value="rating">Highest rated</option>
          <option value="price_asc">Rate: Low to High</option>
          <option value="price_desc">Rate: High to Low</option>
          <option value="dining_near">Closest to dining</option>
        </select>
      </div>

      <div className="flex items-center justify-between text-xs">
        <div>
          {collection !== "all" && (
            <button type="button" onClick={() => setCollection("all")} className="rounded-full bg-[#d6b77f]/18 px-3 py-1 text-[#d6b77f]">
              Collection: {collection} ×
            </button>
          )}
        </div>
        <button type="button" onClick={reset} className="inline-flex items-center gap-1 text-[#a6b0bc] hover:text-[#f4f1ea]">
          <RotateCcw className="h-3.5 w-3.5" /> Reset filters
        </button>
      </div>

      {!loading && hotels.length === 0 ? (
        <div className="vs-card space-y-3 py-16 text-center">
          <h2 className="font-display text-2xl font-semibold">No hotels match those filters</h2>
          <button type="button" onClick={reset} className="rounded-lg bg-[#d6b77f] px-4 py-2 text-sm font-medium text-[#0e1319]">
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {hotels.map((h) => (
            <HotelCard
              key={h.slug}
              hotel={h}
              isFavorite={user.favorites.includes(h.slug)}
              onToggleFavorite={onToggleFavorite}
              onOpen={(slug) => onNavigate(`/hotels/${slug}`)}
              onBook={(slug) => onNavigate(`/book/${slug}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
