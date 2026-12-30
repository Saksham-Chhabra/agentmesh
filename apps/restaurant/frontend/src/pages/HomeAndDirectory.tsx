import { useEffect, useState } from "react";
import { ArrowRight, RotateCcw, Search, Sparkles } from "lucide-react";
import { restaurantApi, type DemoUser, type PlatformPayload, type RestaurantVenue } from "../api";
import { VenueCard } from "../components/VenueCard";

const COLLECTIONS = [
  "Date Night",
  "Craft Brewpubs",
  "Pan-Asian",
  "Vegetarian Gems",
  "Partner Connected",
  "Quiet Dining",
  "Late-Night Burgers",
  "Heritage Icons",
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
  const [featured, setFeatured] = useState<RestaurantVenue[]>([]);
  const [allCount, setAllCount] = useState(8);
  const [heroQuery, setHeroQuery] = useState("");
  const [heroArea, setHeroArea] = useState("all");

  useEffect(() => {
    void restaurantApi.restaurants({ sort: "featured" }).then((r) => {
      setAllCount(r.count);
      setFeatured(r.restaurants.slice(0, 4));
    }).catch(() => {});
  }, []);

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (heroQuery.trim()) qs.set("q", heroQuery.trim());
    if (heroArea !== "all") qs.set("neighborhood", heroArea);
    onNavigate(`/restaurants${qs.toString() ? `?${qs.toString()}` : ""}`);
  }

  return (
    <div className="space-y-16 pb-16">
      {/* Editorial Hero */}
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0">
          <img
            src="/images/saffron-ember.jpg"
            alt="Saffron & Ember dining room"
            className="h-full w-full object-cover object-center opacity-55"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(17,14,12,0.52) 0%, rgba(17,14,12,0.72) 55%, rgba(17,14,12,1) 100%)",
            }}
          />
        </div>

        <div className="relative mx-auto max-w-6xl space-y-7 px-5 pb-16 pt-20 sm:pt-24">
          <div className="max-w-2xl space-y-4">
            <p className="text-xs font-medium uppercase tracking-[0.08em] text-[#e5a952]">
              Bengaluru Dining Registry · {allCount} Curated Kitchens
            </p>
            <h1 className="font-display text-5xl font-semibold leading-[1.06] tracking-[-0.02em] text-[#f5efe6] sm:text-6xl">
              Reserve Bengaluru’s most loved tables — or ask AI to choose.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-[#e6dbd0]">
              Browse real Indiranagar icons, check dietary safety, book live seating, and coordinate across partner
              restaurants powered by AgentMesh.
            </p>
          </div>

          <form
            onSubmit={submitSearch}
            className="flex max-w-3xl flex-col gap-2 rounded-2xl border border-white/14 bg-[#181310]/92 p-2.5 shadow-2xl backdrop-blur-md sm:flex-row sm:items-center"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#b5a798]" />
              <input
                className="tp-input border-transparent bg-transparent pl-9 focus-visible:shadow-none"
                value={heroQuery}
                onChange={(e) => setHeroQuery(e.target.value)}
                placeholder="Search cuisine, restaurant, or dish…"
              />
            </div>
            <select
              className="tp-input sm:w-48"
              value={heroArea}
              onChange={(e) => setHeroArea(e.target.value)}
              aria-label="Neighborhood"
            >
              <option value="all">All Bengaluru</option>
              {platform.neighborhoods.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="tp-btn-press inline-flex h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#e5a952] px-6 text-sm font-medium text-[#110e0c] hover:bg-[#f0b968]"
            >
              Find tables
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {COLLECTIONS.slice(0, 6).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onNavigate(`/restaurants?collection=${encodeURIComponent(c)}`)}
                className="rounded-full border border-white/18 bg-[#110e0c]/60 px-3.5 py-1.5 text-xs text-[#f5efe6] backdrop-blur-sm transition hover:border-[#e5a952]/60 hover:text-[#e5a952]"
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Trending Grid */}
      <section className="mx-auto max-w-6xl space-y-6 px-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.08em] text-[#e5a952]">Editor’s Picks</p>
            <h2 className="font-display mt-1 text-4xl font-semibold tracking-[-0.015em]">Trending Tonight</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("/restaurants")}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#e5a952] hover:underline"
          >
            Browse all {allCount} restaurants <ArrowRight className="h-4 w-4" />
          </button>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {featured.map((v) => (
            <VenueCard
              key={v.slug}
              venue={v}
              isFavorite={user.favorites.includes(v.slug)}
              onToggleFavorite={onToggleFavorite}
              onOpen={(slug) => onNavigate(`/restaurants/${slug}`)}
              onBookSlot={(slug, slot) => onNavigate(`/book/${slug}${slot ? `?slot=${encodeURIComponent(slot)}` : ""}`)}
            />
          ))}
        </div>
      </section>

      {/* AI Concierge Editorial Band */}
      <section className="mx-auto max-w-6xl px-5">
        <div className="tp-card grid gap-8 overflow-hidden p-6 sm:p-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e5a952]/14 px-3 py-1 text-xs font-medium text-[#e5a952]">
              <Sparkles className="h-3.5 w-3.5" /> Multi-Agent Dining Concierge
            </span>
            <h2 className="font-display text-4xl font-semibold leading-[1.1]">
              One chat across every kitchen’s menu, allergens &amp; open seats.
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-[#b5a798]">
              Skip opening 8 tabs. Ask DineBook’s AgentMesh concierge for vegan spots, nut-free dishes, quiet patios, or
              group tables — and even let partner hotels like <em>Palm Courtyard Hotel</em> book your table securely without
              sharing private guest data.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {[
                "Gluten-free dinner under ₹2,500",
                "Quiet vegan spot for 4",
                "Compare Saffron & Ember vs Toit",
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onNavigate(`/concierge?q=${encodeURIComponent(prompt)}`)}
                  className="rounded-lg border border-white/14 bg-[#14100d] px-3 py-2 text-xs text-[#f5efe6] transition hover:border-[#e5a952]/55"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-hidden rounded-xl">
            <img
              src="/images/burma-burma.jpg"
              alt="Serene dining table"
              className="tp-photo aspect-[16/10] w-full object-cover"
            />
          </div>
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
  const [cuisine, setCuisine] = useState(initialParams.get("cuisine") ?? "all");
  const [dietary, setDietary] = useState(initialParams.get("dietary") ?? "all");
  const [collection, setCollection] = useState(initialParams.get("collection") ?? "all");
  const [priceBand, setPriceBand] = useState(initialParams.get("priceBand") ?? "0");
  const [sort, setSort] = useState(initialParams.get("sort") ?? "featured");
  const [wwawOnly, setWwawOnly] = useState(initialParams.get("wwawOnly") === "true");

  const [venues, setVenues] = useState<RestaurantVenue[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setErr(null);
    void restaurantApi
      .restaurants({
        q,
        neighborhood,
        cuisine,
        dietary,
        collection,
        priceBand: priceBand === "0" ? "" : priceBand,
        sort,
        wwawOnly: wwawOnly ? "true" : "",
      })
      .then((res) => setVenues(res.restaurants))
      .catch((e) => setErr(e instanceof Error ? e.message : "Failed to load restaurants."))
      .finally(() => setLoading(false));
  }, [q, neighborhood, cuisine, dietary, collection, priceBand, sort, wwawOnly]);

  function resetFilters() {
    setQ("");
    setNeighborhood("all");
    setCuisine("all");
    setDietary("all");
    setCollection("all");
    setPriceBand("0");
    setSort("featured");
    setWwawOnly(false);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-5 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-[#e5a952]">Registry Directory</p>
          <h1 className="font-display mt-1 text-4xl font-semibold">Bengaluru Restaurants</h1>
        </div>
        <span className="text-sm tabular-nums text-[#b5a798]">
          {loading ? "Updating…" : `${venues.length} restaurant${venues.length === 1 ? "" : "s"}`}
        </span>
      </div>

      {/* Filter Bar */}
      <div className="tp-card space-y-3 p-4">
        <div className="grid gap-3 md:grid-cols-[1.5fr_repeat(4,1fr)]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#b5a798]" />
            <input
              className="tp-input pl-9"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, dish, vibe…"
            />
          </div>
          <select className="tp-input" value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)}>
            <option value="all">All areas</option>
            {platform.neighborhoods.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
          <select className="tp-input" value={cuisine} onChange={(e) => setCuisine(e.target.value)}>
            <option value="all">All cuisines</option>
            {platform.cuisines.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select className="tp-input" value={dietary} onChange={(e) => setDietary(e.target.value)}>
            <option value="all">Any dietary</option>
            <option value="vegetarian">Vegetarian</option>
            <option value="vegan">Vegan</option>
            <option value="gluten_free">Gluten-free</option>
            <option value="spicy">Spicy</option>
          </select>
          <select className="tp-input" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="featured">Featured</option>
            <option value="rating">Highest rated</option>
            <option value="votes">Most reviewed</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="partner">AI Partners first</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-1.5">
            {["0", "1", "2", "3"].map((band) => (
              <button
                key={band}
                type="button"
                onClick={() => setPriceBand(band)}
                className={`rounded-full px-3 py-1 text-xs transition ${
                  priceBand === band
                    ? "bg-[#e5a952] font-medium text-[#110e0c]"
                    : "border border-white/12 text-[#d6c8b8] hover:border-[#e5a952]/40"
                }`}
              >
                {band === "0" ? "Any price" : "₹".repeat(Number(band))}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setWwawOnly((v) => !v)}
              className={`rounded-full px-3 py-1 text-xs transition ${
                wwawOnly
                  ? "bg-[#7fa98f] font-medium text-[#110e0c]"
                  : "border border-white/12 text-[#d6c8b8] hover:border-[#7fa98f]/45"
              }`}
            >
              AI Partner only
            </button>
            {collection !== "all" && (
              <button
                type="button"
                onClick={() => setCollection("all")}
                className="rounded-full bg-[#c8633e]/22 px-3 py-1 text-xs text-[#f5efe6]"
              >
                Collection: {collection} ×
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 text-xs text-[#b5a798] hover:text-[#f5efe6]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </div>

      {err && (
        <div className="rounded-xl border border-[#c8633e]/40 bg-[#c8633e]/12 p-4 text-sm text-[#f1a184]">
          {err}
        </div>
      )}

      {!loading && venues.length === 0 ? (
        <div className="tp-card flex flex-col items-center justify-center gap-3 py-16 text-center">
          <h2 className="font-display text-2xl font-semibold">No restaurants match those filters</h2>
          <p className="max-w-sm text-sm text-[#b5a798]">
            Try clearing a dietary tag or price tier to view all {platform.neighborhoods.length} neighborhoods.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="rounded-lg bg-[#e5a952] px-4 py-2 text-sm font-medium text-[#110e0c]"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {venues.map((v) => (
            <VenueCard
              key={v.slug}
              venue={v}
              isFavorite={user.favorites.includes(v.slug)}
              onToggleFavorite={onToggleFavorite}
              onOpen={(slug) => onNavigate(`/restaurants/${slug}`)}
              onBookSlot={(slug, slot) => onNavigate(`/book/${slug}${slot ? `?slot=${encodeURIComponent(slot)}` : ""}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
