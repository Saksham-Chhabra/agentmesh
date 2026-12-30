import { useEffect, useState } from "react";
import { Lock, ShieldCheck } from "lucide-react";
import {
  formatInr,
  hotelApi,
  type DemoUser,
  type GuestRequest,
  type HotelProperty,
  type StayBooking,
} from "../api";
import { HotelCard } from "../components/HotelCard";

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
  const [tab, setTab] = useState<"stays" | "tickets" | "saved" | "privacy">("stays");
  const [bookings, setBookings] = useState<StayBooking[]>([]);
  const [tickets, setTickets] = useState<GuestRequest[]>([]);
  const [hotels, setHotels] = useState<HotelProperty[]>([]);

  useEffect(() => {
    void Promise.all([
      hotelApi.bookings(activeUser.id).then((r) => setBookings(r.bookings)),
      hotelApi.requests(activeUser.id).then((r) => setTickets(r.requests)),
      hotelApi.hotels().then((r) => setHotels(r.hotels)),
    ]).catch(() => {});
  }, [activeUser.id]);

  async function cancelStay(id: string) {
    const { booking } = await hotelApi.cancelBooking(id);
    setBookings((prev) => prev.map((b) => (b.id === booking.id ? booking : b)));
  }

  async function cancelTicket(id: string) {
    const { request } = await hotelApi.cancelRequest(id);
    setTickets((prev) => prev.map((t) => (t.id === request.id ? request : t)));
  }

  async function togglePrivacy(key: keyof DemoUser["privacy"]) {
    const { user } = await hotelApi.updateUser(activeUser.id, { privacy: { [key]: !activeUser.privacy[key] } });
    onUserUpdated(user);
  }

  const savedHotels = hotels.filter((h) => activeUser.favorites.includes(h.slug));

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-5 py-10">
      <div className="vs-card flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#d6b77f] text-lg font-semibold text-[#0e1319]">
            {activeUser.avatarInitials}
          </span>
          <div>
            <h1 className="font-display text-3xl font-semibold">{activeUser.name}</h1>
            <p className="text-xs text-[#a6b0bc]">
              {activeUser.memberTier} · Active Room {activeUser.activeRoomNumber} · Folio {activeUser.activeFolioId}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-[#a6b0bc]">Demo account:</span>
          {users.map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => onSelectUser(u.id)}
              className={`rounded-full px-3 py-1.5 text-xs ${u.id === activeUser.id ? "bg-[#d6b77f] font-medium text-[#0e1319]" : "border border-white/14 text-[#cbd4de]"}`}
            >
              {u.name}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {[
          { id: "stays", label: `My Stays (${bookings.length})` },
          { id: "tickets", label: `Concierge Tickets (${tickets.length})` },
          { id: "saved", label: `Saved Hotels (${savedHotels.length})` },
          { id: "privacy", label: "Privacy Controls" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium ${tab === t.id ? "bg-[#d6b77f]/18 text-[#d6b77f]" : "text-[#a6b0bc] hover:text-[#f4f1ea]"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "stays" && (
        <div className="space-y-3">
          {bookings.map((b) => (
            <div key={b.id} className="vs-card flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-tech text-xs text-[#d6b77f]">{b.bookingCode}</span>
                  <span className="font-display text-xl font-semibold">{b.hotelName}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs uppercase ${b.status === "confirmed" ? "bg-[#82b3a4]/18 text-[#a7d2c5]" : "bg-white/10 text-[#a6b0bc] line-through"}`}>
                    {b.status}
                  </span>
                </div>
                <p className="text-xs tabular-nums text-[#a6b0bc]">
                  {b.roomName} · {b.checkIn} → {b.checkOut} ({b.nights} nights) · {formatInr(b.totalInr)}
                </p>
              </div>
              {b.status === "confirmed" && (
                <button type="button" onClick={() => void cancelStay(b.id)} className="rounded-lg border border-white/14 px-3 py-1.5 text-xs text-[#a6b0bc] hover:text-[#f0b4ab]">
                  Cancel stay
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "tickets" && (
        <div className="space-y-3">
          {tickets.map((t) => (
            <div key={t.id} className="vs-card flex flex-wrap items-center justify-between gap-4 p-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech text-xs text-[#d6b77f]">{t.ticketCode}</span>
                  <span className="text-sm font-medium capitalize">{t.category.replace("_", " ")}</span>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs uppercase text-[#a6b0bc]">{t.status}</span>
                </div>
                <p className="mt-1 text-xs text-[#a6b0bc]">Room {t.roomNumber} · {t.notes}</p>
              </div>
              {t.status === "open" && (
                <button type="button" onClick={() => void cancelTicket(t.id)} className="rounded-lg border border-white/14 px-3 py-1.5 text-xs text-[#a6b0bc]">
                  Cancel
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "saved" && (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {savedHotels.map((h) => (
            <HotelCard key={h.slug} hotel={h} isFavorite onToggleFavorite={onToggleFavorite} onOpen={(s) => onNavigate(`/hotels/${s}`)} onBook={(s) => onNavigate(`/book/${s}`)} />
          ))}
        </div>
      )}

      {tab === "privacy" && (
        <div className="vs-card max-w-xl space-y-4 p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-[#82b3a4]">
            <ShieldCheck className="h-4 w-4" /> AI Privacy Controls (<span className="font-mono-tech">sly_data</span>)
          </div>
          <div className="rounded-lg border border-[#d6b77f]/30 bg-[#d6b77f]/10 p-3 text-xs">
            <div className="flex items-center gap-1.5 font-medium text-[#d6b77f]">
              <Lock className="h-3.5 w-3.5" /> Permanently locked private
            </div>
            <p className="mt-1 text-[#ebe1cd]">
              Room number ({activeUser.activeRoomNumber}), folio ID ({activeUser.activeFolioId}), email, phone, and payment method never leave StayFinder.
            </p>
          </div>
          {(
            [
              ["shareDietary", "Share dietary preferences with partner restaurants"],
              ["sharePartySize", "Share guest count for seating checks"],
              ["shareNeighborhood", "Share preferred neighborhood"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#10161d] px-3 py-2.5 text-xs">
              <span>{label}</span>
              <input type="checkbox" checked={activeUser.privacy[key]} onChange={() => void togglePrivacy(key)} className="h-4 w-4 accent-[#82b3a4]" />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
