import { useEffect, useState } from "react";
import { Lock, ShieldCheck, Star } from "lucide-react";
import {
  restaurantApi,
  type DemoUser,
  type DietaryTag,
  type GuestReview,
  type Reservation,
  type RestaurantVenue,
} from "../api";
import { VenueCard } from "../components/VenueCard";

export function ProfilePage({
  users,
  activeUser,
  onSelectUser,
  onUserUpdated,
  onToggleFavorite,
  onNavigate,
}: {
  users: DemoUser[];
  activeUser: DemoUser;
  onSelectUser: (id: string) => void;
  onUserUpdated: (user: DemoUser) => void;
  onToggleFavorite: (slug: string) => void;
  onNavigate: (to: string) => void;
}) {
  const [tab, setTab] = useState<"bookings" | "saved" | "reviews" | "privacy">("bookings");
  const [bookings, setBookings] = useState<Reservation[]>([]);
  const [venues, setVenues] = useState<RestaurantVenue[]>([]);
  const [reviews, setReviews] = useState<GuestReview[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void Promise.all([
      restaurantApi.reservations(activeUser.id).then((r) => setBookings(r.reservations)),
      restaurantApi.restaurants().then((r) => setVenues(r.restaurants)),
      restaurantApi.reviews({ userId: activeUser.id }).then((r) => setReviews(r.reviews)),
    ]).catch(() => {});
  }, [activeUser.id]);

  async function cancelBooking(id: string) {
    const { reservation } = await restaurantApi.cancelReservation(id);
    setBookings((prev) => prev.map((b) => (b.id === reservation.id ? reservation : b)));
  }

  async function togglePrivacy(key: keyof DemoUser["privacy"]) {
    setSaving(true);
    try {
      const { user } = await restaurantApi.updateUser(activeUser.id, {
        privacy: { [key]: !activeUser.privacy[key] },
      });
      onUserUpdated(user);
    } finally {
      setSaving(false);
    }
  }

  async function toggleDietaryPref(tag: DietaryTag) {
    const current = activeUser.preferences.dietary;
    const next = current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag];
    const { user } = await restaurantApi.updateUser(activeUser.id, {
      preferences: { dietary: next },
    });
    onUserUpdated(user);
  }

  const savedVenues = venues.filter((v) => activeUser.favorites.includes(v.slug));

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-5 py-10">
      <div className="tp-card flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#e5a952] text-lg font-semibold text-[#110e0c]">
            {activeUser.avatarInitials}
          </span>
          <div>
            <h1 className="font-display text-3xl font-semibold">{activeUser.name}</h1>
            <p className="text-xs text-[#b5a798]">
              {activeUser.memberTier} · {activeUser.homeCity} · {activeUser.email}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-[#b5a798]">Demo account:</span>
          {users.map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => onSelectUser(u.id)}
              className={`rounded-full px-3 py-1.5 text-xs transition ${
                u.id === activeUser.id
                  ? "bg-[#e5a952] font-medium text-[#110e0c]"
                  : "border border-white/14 text-[#d6c8b8] hover:border-[#e5a952]/50"
              }`}
            >
              {u.name}
            </button>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {[
          { id: "bookings", label: `My Bookings (${bookings.length})` },
          { id: "saved", label: `Saved (${savedVenues.length})` },
          { id: "reviews", label: `Reviews (${reviews.length})` },
          { id: "privacy", label: "Preferences & AI Privacy" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition ${
              tab === t.id ? "bg-[#e5a952]/18 text-[#e5a952]" : "text-[#b5a798] hover:text-[#f5efe6]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "bookings" && (
        <div className="space-y-3">
          {bookings.length === 0 ? (
            <div className="tp-card py-12 text-center text-sm text-[#b5a798]">
              No reservations yet. Browse Bengaluru restaurants to book a table.
            </div>
          ) : (
            bookings.map((b) => (
              <div key={b.id} className="tp-card flex flex-wrap items-center justify-between gap-4 p-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tech text-xs text-[#e5a952]">{b.confirmationCode}</span>
                    <button
                      type="button"
                      onClick={() => onNavigate(`/restaurants/${b.restaurantSlug}`)}
                      className="font-display text-xl font-semibold hover:text-[#e5a952]"
                    >
                      {b.restaurantName}
                    </button>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs uppercase tracking-wider ${
                        b.status === "confirmed"
                          ? "bg-[#7fa98f]/18 text-[#a7ccb5]"
                          : "bg-white/10 text-[#b5a798] line-through"
                      }`}
                    >
                      {b.status}
                    </span>
                    {b.source === "hotel_concierge_mcp" && (
                      <span className="rounded-full bg-[#e5a952]/14 px-2 py-0.5 text-xs text-[#e5a952]">
                        Booked via Hotel AI
                      </span>
                    )}
                  </div>
                  <p className="text-xs tabular-nums text-[#b5a798]">
                    {b.date} at {b.timeSlot} · {b.partySize} guests · {b.zone.replace("_", " ")}
                    {b.dietaryNotes ? ` · ${b.dietaryNotes}` : ""}
                  </p>
                </div>
                {b.status === "confirmed" && (
                  <button
                    type="button"
                    onClick={() => void cancelBooking(b.id)}
                    className="rounded-lg border border-white/14 px-3 py-1.5 text-xs text-[#b5a798] hover:border-[#c8633e]/60 hover:text-[#f1a184]"
                  >
                    Cancel
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "saved" && (
        savedVenues.length === 0 ? (
          <div className="tp-card py-12 text-center text-sm text-[#b5a798]">
            Tap the heart icon on any restaurant to save it here.
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {savedVenues.map((v) => (
              <VenueCard
                key={v.slug}
                venue={v}
                isFavorite
                onToggleFavorite={onToggleFavorite}
                onOpen={(slug) => onNavigate(`/restaurants/${slug}`)}
                onBookSlot={(slug, slot) => onNavigate(`/book/${slug}${slot ? `?slot=${encodeURIComponent(slot)}` : ""}`)}
              />
            ))}
          </div>
        )
      )}

      {tab === "reviews" && (
        <div className="space-y-3">
          {reviews.length === 0 ? (
            <div className="tp-card py-12 text-center text-sm text-[#b5a798]">
              You haven’t posted a review yet.
            </div>
          ) : (
            reviews.map((r) => (
              <div key={r.id} className="tp-card space-y-1.5 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#f5efe6]">{r.restaurantSlug}</span>
                  <span className="inline-flex items-center gap-1 tabular-nums text-[#e5a952]">
                    <Star className="h-3 w-3 fill-[#e5a952]" /> {r.overall}.0 · {r.date}
                  </span>
                </div>
                <p className="text-sm text-[#d6c8b8]">{r.comment}</p>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "privacy" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="tp-card space-y-4 p-5">
            <h2 className="font-display text-2xl font-semibold">Dining Preferences</h2>
            <div className="space-y-2">
              <div className="text-xs text-[#b5a798]">Dietary profile</div>
              <div className="flex flex-wrap gap-2">
                {(["vegetarian", "vegan", "gluten_free", "spicy"] as DietaryTag[]).map((tag) => {
                  const active = activeUser.preferences.dietary.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => void toggleDietaryPref(tag)}
                      className={`rounded-full px-3 py-1.5 text-xs transition ${
                        active
                          ? "bg-[#7fa98f] font-medium text-[#110e0c]"
                          : "border border-white/14 text-[#d6c8b8]"
                      }`}
                    >
                      {tag.replace("_", "-")}
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="text-xs text-[#b5a798]">
              Preferred area: <strong className="text-[#f5efe6]">{activeUser.preferences.preferredNeighborhood}</strong> ·
              Comfort budget: <strong className="tabular-nums text-[#f5efe6]">₹{activeUser.preferences.maxBudgetForTwoInr}</strong> for two
            </p>
          </div>

          <div className="tp-card space-y-4 p-5">
            <div className="flex items-center gap-2 text-sm font-medium text-[#e5a952]">
              <ShieldCheck className="h-4 w-4" /> AI Privacy Controls (<span className="font-mono-tech">sly_data</span>)
            </div>
            <div className="rounded-lg border border-[#c8633e]/30 bg-[#c8633e]/10 p-3 text-xs">
              <div className="flex items-center gap-1.5 font-medium text-[#f1a184]">
                <Lock className="h-3.5 w-3.5" /> Permanently locked private
              </div>
              <p className="mt-1 text-[#e8d5cc]">
                Email, phone number, and payment details are never sent to partner AI agents across origins.
              </p>
            </div>
            <div className="space-y-2 text-xs">
              {(
                [
                  ["shareDietary", "Share dietary restrictions with AI agents"],
                  ["shareBudget", "Share target budget for two"],
                  ["sharePartySize", "Share default party size"],
                  ["shareNeighborhood", "Share preferred neighborhood"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#14100d] px-3 py-2.5">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={activeUser.privacy[key]}
                    disabled={saving}
                    onChange={() => void togglePrivacy(key)}
                    className="h-4 w-4 accent-[#e5a952]"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
