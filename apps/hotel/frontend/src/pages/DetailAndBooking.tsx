import { useEffect, useState } from "react";
import { ArrowLeft, Car, Check, CheckCircle2, Heart, MapPin, Network, ShieldCheck, Sparkles, Star } from "lucide-react";
import {
  formatInr,
  hotelApi,
  type DemoUser,
  type HotelProperty,
  type HotelReview,
  type PartnerRestaurant,
  type RoomType,
  type StayBooking,
} from "../api";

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
  onAskAi: (prompt?: string) => void;
}) {
  const [hotel, setHotel] = useState<HotelProperty | null>(null);
  const [rooms, setRooms] = useState<RoomType[]>([]);
  const [reviews, setReviews] = useState<HotelReview[]>([]);
  const [partners, setPartners] = useState<PartnerRestaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [revComment, setRevComment] = useState("");
  const [revRating, setRevRating] = useState(5);

  useEffect(() => {
    setLoading(true);
    void Promise.all([
      hotelApi.hotelDetail(slug).then((d) => {
        setHotel(d.hotel);
        setRooms(d.rooms);
        setReviews(d.reviews);
      }),
      hotelApi.partnerDining().then((p) => setPartners(p.restaurants)).catch(() => {}),
    ]).finally(() => setLoading(false));
  }, [slug]);

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!hotel || !revComment.trim()) return;
    const { review } = await hotelApi.createReview({
      hotelSlug: hotel.slug,
      userId: user.id,
      author: user.name,
      rating: revRating,
      comment: revComment.trim(),
      tripType: "Leisure",
    });
    setReviews((prev) => [review, ...prev]);
    setRevComment("");
  }

  if (loading) return <div className="mx-auto max-w-6xl px-5 py-16 text-sm text-[#a6b0bc]">Loading property…</div>;
  if (!hotel) {
    return (
      <div className="mx-auto max-w-lg space-y-4 px-5 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold">Hotel not found</h1>
        <button type="button" onClick={() => onNavigate("/hotels")} className="rounded-lg bg-[#d6b77f] px-4 py-2 text-sm text-[#0e1319]">
          Back to hotels
        </button>
      </div>
    );
  }

  const isFav = user.favorites.includes(hotel.slug);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-5 py-8 pb-20">
      <button type="button" onClick={() => onNavigate("/hotels")} className="inline-flex items-center gap-1.5 text-sm text-[#a6b0bc] hover:text-[#f4f1ea]">
        <ArrowLeft className="h-4 w-4" /> Back to hotels
      </button>

      <div className="grid gap-3 md:grid-cols-[1.6fr_0.9fr]">
        <img src={hotel.image} alt={hotel.name} className="vs-photo aspect-[16/9] h-full w-full rounded-2xl object-cover" />
        <div className="hidden grid-rows-2 gap-3 md:grid">
          {hotel.gallery.slice(1, 3).map((src, i) => (
            <img key={`${src}-${i}`} src={src} alt={`${hotel.name} view`} className="vs-photo h-full w-full rounded-2xl object-cover" />
          ))}
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-10">
          <div className="space-y-3 border-b border-white/10 pb-6">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full bg-[#d6b77f]/16 px-2.5 py-0.5 font-medium capitalize text-[#d6b77f]">
                {hotel.category.replace("_", " ")} · {hotel.starClass}-Star
              </span>
              {hotel.wwawConnected && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#82b3a4]/16 px-2.5 py-0.5 text-[#a7d2c5]">
                  <Network className="h-3 w-3" /> WWAW Dining Concierge
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="font-display text-4xl font-semibold sm:text-5xl">{hotel.name}</h1>
                <p className="mt-1 text-base text-[#cbd4de]">{hotel.tagline}</p>
              </div>
              <button
                type="button"
                onClick={() => onToggleFavorite(hotel.slug)}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-2 text-xs hover:border-[#d6b77f]/55"
              >
                <Heart className={`h-4 w-4 ${isFav ? "fill-[#d6b77f] text-[#d6b77f]" : ""}`} /> {isFav ? "Saved" : "Save"}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-[#cbd4de]">
              <span className="inline-flex items-center gap-1 font-medium tabular-nums text-[#d6b77f]">
                <Star className="h-4 w-4 fill-[#d6b77f]" /> {hotel.rating} ({hotel.reviewCount.toLocaleString("en-IN")} reviews)
              </span>
              <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4 text-[#82b3a4]" /> {hotel.address}</span>
            </div>
            <p className="max-w-2xl pt-2 text-sm leading-relaxed text-[#a6b0bc]">{hotel.summary}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              {hotel.amenities.map((a) => (
                <span key={a} className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#151c25] px-2.5 py-1 text-xs text-[#d6dce2]">
                  <Check className="h-3 w-3 text-[#82b3a4]" /> {a}
                </span>
              ))}
            </div>
          </div>

          <section className="space-y-4">
            <h2 className="font-display text-3xl font-semibold">Rooms &amp; Suites</h2>
            <div className="space-y-3">
              {rooms.map((rm) => (
                <div key={rm.id} className="vs-card flex flex-wrap items-center justify-between gap-4 p-5">
                  <div className="space-y-1.5">
                    <h3 className="font-display text-2xl font-semibold">{rm.name}</h3>
                    <p className="text-xs text-[#a6b0bc]">
                      {rm.sizeSqm} sqm · {rm.bed} · Up to {rm.maxGuests} guests · {rm.view}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {rm.amenities.map((a) => (
                        <span key={a} className="rounded bg-white/8 px-2 py-0.5 text-xs text-[#cbd4de]">{a}</span>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="font-display text-2xl font-semibold tabular-nums text-[#d6b77f]">{formatInr(rm.nightlyInr)}</div>
                      <div className="text-xs text-[#a6b0bc]">per night + taxes</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(`/book/${hotel.slug}?room=${encodeURIComponent(rm.id)}`)}
                      className="vs-btn-press rounded-lg bg-[#d6b77f] px-4 py-2 text-xs font-semibold text-[#0e1319] hover:bg-[#e3c794]"
                    >
                      Book suite
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {partners.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-end justify-between">
                <h2 className="font-display text-3xl font-semibold">Partner Dining on DineBook</h2>
                <button type="button" onClick={() => onAskAi(`Where should I eat near ${hotel.name} tonight?`)} className="text-xs font-medium text-[#82b3a4] hover:underline">
                  Ask AI to recommend
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {partners.slice(0, 4).map((p) => (
                  <div key={p.slug} className="vs-card flex items-center justify-between gap-3 p-4 text-xs">
                    <div>
                      <div className="font-semibold text-[#f4f1ea]">{p.name}</div>
                      <div className="text-[#a6b0bc] tabular-nums">{p.neighborhood} · {formatInr(p.costForTwoInr)} for 2</div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[#d6b77f] tabular-nums">
                      <Star className="h-3 w-3 fill-[#d6b77f]" /> {p.rating}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-4">
            <h2 className="font-display text-3xl font-semibold">Guest Reviews</h2>
            <form onSubmit={submitReview} className="vs-card space-y-3 p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">Post as {user.name}</span>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" onClick={() => setRevRating(n)} aria-label={`Rate ${n}`}>
                      <Star className={`h-4 w-4 ${n <= revRating ? "fill-[#d6b77f] text-[#d6b77f]" : "text-[#a6b0bc]/40"}`} />
                    </button>
                  ))}
                </div>
              </div>
              <textarea className="vs-input min-h-[72px]" value={revComment} onChange={(e) => setRevComment(e.target.value)} placeholder="Share thoughts on your stay…" />
              <button type="submit" disabled={!revComment.trim()} className="rounded-lg bg-[#d6b77f] px-4 py-2 text-xs font-medium text-[#0e1319] disabled:opacity-50">
                Submit review
              </button>
            </form>
            <div className="space-y-3">
              {reviews.map((r) => (
                <article key={r.id} className="vs-card space-y-1.5 p-4">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{r.author}</span>
                    <span className="text-[#d6b77f] tabular-nums">{r.rating}.0 ★ · {r.date}</span>
                  </div>
                  <p className="text-sm text-[#cbd4de]">{r.comment}</p>
                </article>
              ))}
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <div className="vs-card sticky top-20 space-y-4 p-5">
            <div>
              <div className="text-xs text-[#a6b0bc]">Starting from</div>
              <div className="font-display text-4xl font-semibold tabular-nums text-[#d6b77f]">
                {formatInr(hotel.startingNightlyInr)}
                <span className="ml-1 font-sans text-xs font-normal text-[#a6b0bc]">/ night</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(`/book/${hotel.slug}`)}
              className="vs-btn-press w-full rounded-xl bg-[#d6b77f] py-3 text-sm font-semibold text-[#0e1319] hover:bg-[#e3c794]"
            >
              Reserve your stay
            </button>
            <button
              type="button"
              onClick={() => onAskAi(`Where should I eat near ${hotel.name}? Check partner restaurants.`)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#82b3a4]/45 py-2.5 text-xs font-medium text-[#a7d2c5]"
            >
              <Sparkles className="h-3.5 w-3.5" /> Ask where to eat nearby
            </button>
            <div className="space-y-2 border-t border-white/10 pt-3 text-xs text-[#a6b0bc]">
              <div>Check-in: <strong className="text-[#f4f1ea]">{hotel.checkIn}</strong> · Check-out: <strong className="text-[#f4f1ea]">{hotel.checkOut}</strong></div>
              {hotel.hasEvShuttle && (
                <div className="flex items-center gap-1.5 text-[#82b3a4]"><Car className="h-3.5 w-3.5" /> Complimentary EV dinner shuttle</div>
              )}
              <div className="flex items-center gap-1.5 text-[#82b3a4]"><ShieldCheck className="h-3.5 w-3.5" /> Room &amp; folio kept private</div>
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
  onNavigate,
}: {
  slug: string;
  user: DemoUser;
  initialParams: URLSearchParams;
  onNavigate: (to: string) => void;
}) {
  const [hotel, setHotel] = useState<HotelProperty | null>(null);
  const [rooms, setRooms] = useState<RoomType[]>([]);
  const [roomId, setRoomId] = useState(initialParams.get("room") ?? "");
  const [checkIn, setCheckIn] = useState(() => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
  const [checkOut, setCheckOut] = useState(() => new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10));
  const [guests, setGuests] = useState(user.preferences.guests || 2);
  const [guestName, setGuestName] = useState(user.name);
  const [guestEmail, setGuestEmail] = useState(user.email);
  const [addons, setAddons] = useState<string[]>(["Complimentary EV Dinner Shuttle"]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<StayBooking | null>(null);

  useEffect(() => {
    void hotelApi.hotelDetail(slug).then((d) => {
      setHotel(d.hotel);
      setRooms(d.rooms);
      setRoomId((curr) => (d.rooms.some((r) => r.id === curr) ? curr : (d.rooms[0]?.id ?? "")));
    }).catch(() => setHotel(null));
  }, [slug]);

  const selectedRoom = rooms.find((r) => r.id === roomId) ?? rooms[0];
  const nights = Math.max(
    0,
    Math.round((new Date(`${checkOut}T00:00:00Z`).getTime() - new Date(`${checkIn}T00:00:00Z`).getTime()) / 86_400_000),
  );
  const addonFee = addons.includes("Airport Sedan (₹2,400)") ? 2400 : 0;
  const subtotal = (selectedRoom?.nightlyInr ?? 0) * nights + addonFee;
  const taxes = Math.round(subtotal * 0.18);
  const total = subtotal + taxes;

  function toggleAddon(name: string) {
    setAddons((prev) => (prev.includes(name) ? prev.filter((a) => a !== name) : [...prev, name]));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!hotel || !selectedRoom) return;
    if (nights <= 0) {
      setError("Check-out must be after check-in.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { booking } = await hotelApi.createBooking({
        hotelSlug: hotel.slug,
        roomId: selectedRoom.id,
        userId: user.id,
        guestName: guestName.trim(),
        guestEmail: guestEmail.trim(),
        checkIn,
        checkOut,
        guests,
        addons,
      });
      setConfirmed(booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete booking.");
    } finally {
      setBusy(false);
    }
  }

  if (!hotel) return <div className="mx-auto max-w-4xl px-5 py-16 text-sm text-[#a6b0bc]">Loading stay checkout…</div>;

  if (confirmed) {
    return (
      <div className="mx-auto max-w-xl px-5 py-16">
        <div className="vs-card space-y-5 p-8 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#82b3a4]/20 text-[#82b3a4]">
            <CheckCircle2 className="h-6 w-6" />
          </span>
          <div>
            <p className="text-xs uppercase tracking-[0.08em] text-[#d6b77f]">Stay Confirmed</p>
            <h1 className="font-display text-4xl font-semibold">{confirmed.hotelName}</h1>
            <p className="font-mono-tech mt-1 text-sm text-[#82b3a4]">{confirmed.bookingCode} · Room {confirmed.roomNumber}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-[#10161d] p-4 text-left text-xs">
            <div><span className="text-[#a6b0bc]">Check-in</span><div className="font-medium tabular-nums">{confirmed.checkIn}</div></div>
            <div><span className="text-[#a6b0bc]">Check-out</span><div className="font-medium tabular-nums">{confirmed.checkOut}</div></div>
            <div><span className="text-[#a6b0bc]">Room</span><div className="font-medium">{confirmed.roomName}</div></div>
            <div><span className="text-[#a6b0bc]">Total (incl. GST)</span><div className="font-semibold tabular-nums text-[#d6b77f]">{formatInr(confirmed.totalInr)}</div></div>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => onNavigate("/profile")} className="rounded-lg bg-[#d6b77f] px-5 py-2.5 text-sm font-medium text-[#0e1319]">
              View in My Stays
            </button>
            <button type="button" onClick={() => onNavigate("/concierge?q=Where%20should%20I%20eat%20near%20my%20hotel%20tonight%3F")} className="rounded-lg border border-[#82b3a4]/50 px-5 py-2.5 text-sm text-[#a7d2c5]">
              Ask AI where to eat
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-5 py-10">
      <button type="button" onClick={() => onNavigate(`/hotels/${hotel.slug}`)} className="inline-flex items-center gap-1.5 text-sm text-[#a6b0bc]">
        <ArrowLeft className="h-4 w-4" /> Back to {hotel.name}
      </button>

      <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <form onSubmit={submit} className="vs-card space-y-5 p-6">
          <div>
            <p className="text-xs uppercase tracking-[0.08em] text-[#d6b77f]">Reserve Your Stay</p>
            <h1 className="font-display mt-1 text-3xl font-semibold">{hotel.name}</h1>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="text-[#a6b0bc]">Suite type</span>
              <select className="vs-input" value={roomId} onChange={(e) => setRoomId(e.target.value)}>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>{r.name} — {formatInr(r.nightlyInr)}/night</option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#a6b0bc]">Check-in</span>
              <input type="date" className="vs-input" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#a6b0bc]">Check-out</span>
              <input type="date" className="vs-input" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#a6b0bc]">Guests</span>
              <select className="vs-input" value={guests} onChange={(e) => setGuests(Number(e.target.value))}>
                {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} {n === 1 ? "guest" : "guests"}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#a6b0bc]">Guest name</span>
              <input className="vs-input" value={guestName} onChange={(e) => setGuestName(e.target.value)} required />
            </label>
            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="text-[#a6b0bc]">Email (kept private inside hotel)</span>
              <input type="email" className="vs-input" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} />
            </label>
          </div>
          <div className="space-y-2 border-t border-white/10 pt-4 text-xs">
            <div className="font-medium text-[#f4f1ea]">Optional stay add-ons</div>
            {["Complimentary EV Dinner Shuttle", "Late Checkout 2:00 PM", "Airport Sedan (₹2,400)"].map((a) => (
              <label key={a} className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#10161d] px-3 py-2">
                <span>{a}</span>
                <input type="checkbox" checked={addons.includes(a)} onChange={() => toggleAddon(a)} className="h-4 w-4 accent-[#d6b77f]" />
              </label>
            ))}
          </div>
          {error && <p className="rounded-lg border border-[#d98276]/40 bg-[#d98276]/12 px-3 py-2 text-xs text-[#f0b4ab]">{error}</p>}
          <button type="submit" disabled={busy || nights <= 0} className="vs-btn-press w-full rounded-xl bg-[#d6b77f] py-3 text-sm font-semibold text-[#0e1319] disabled:opacity-50">
            {busy ? "Confirming stay…" : `Confirm stay · ${formatInr(total)}`}
          </button>
        </form>

        <aside className="vs-card h-fit space-y-4 p-5 text-xs">
          <img src={hotel.image} alt={hotel.name} className="vs-photo aspect-[16/10] w-full rounded-xl object-cover" />
          <div className="space-y-2 border-t border-white/10 pt-3 tabular-nums">
            <div className="flex justify-between"><span className="text-[#a6b0bc]">{selectedRoom?.name} × {nights} night{nights === 1 ? "" : "s"}</span><span>{formatInr((selectedRoom?.nightlyInr ?? 0) * nights)}</span></div>
            {addonFee > 0 && <div className="flex justify-between"><span className="text-[#a6b0bc]">Airport sedan</span><span>{formatInr(addonFee)}</span></div>}
            <div className="flex justify-between"><span className="text-[#a6b0bc]">Taxes &amp; GST (18%)</span><span>{formatInr(taxes)}</span></div>
            <div className="flex justify-between border-t border-white/10 pt-2 text-base font-semibold text-[#d6b77f]">
              <span>Total</span><span>{formatInr(total)}</span>
            </div>
            <div className="text-right text-xs text-[#a6b0bc]">≈ ${Math.round(total / 84)} USD (demo booking, no card charged)</div>
          </div>
        </aside>
      </div>
    </div>
  );
}
