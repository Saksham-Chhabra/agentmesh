import { Car, Heart, MapPin, Network, Star } from "lucide-react";
import { formatInr, type HotelProperty } from "../api";

export function HotelCard({
  hotel,
  isFavorite,
  onToggleFavorite,
  onOpen,
  onBook,
}: {
  hotel: HotelProperty;
  isFavorite: boolean;
  onToggleFavorite: (slug: string) => void;
  onOpen: (slug: string) => void;
  onBook: (slug: string) => void;
}) {
  return (
    <article className="vs-card vs-card-hover group flex h-full flex-col overflow-hidden">
      <div className="relative aspect-[16/10] overflow-hidden bg-[#151c25]">
        <button type="button" onClick={() => onOpen(hotel.slug)} className="block h-full w-full text-left" aria-label={`View ${hotel.name}`}>
          <img
            src={hotel.image}
            alt={hotel.name}
            loading="lazy"
            className="vs-photo h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </button>
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-3">
          {hotel.wwawConnected ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0e1319]/85 px-2.5 py-1 text-xs font-medium text-[#82b3a4] backdrop-blur-sm">
              <Network className="h-3 w-3" /> Dining Concierge
            </span>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(hotel.slug);
            }}
            aria-label={isFavorite ? `Remove ${hotel.name} from saved` : `Save ${hotel.name}`}
            className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full bg-[#0e1319]/75 text-[#f4f1ea] backdrop-blur-sm hover:bg-[#0e1319]"
          >
            <Heart className={`h-4 w-4 ${isFavorite ? "fill-[#d6b77f] text-[#d6b77f]" : ""}`} />
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <button type="button" onClick={() => onOpen(hotel.slug)} className="text-left">
              <h3 className="font-display text-2xl font-semibold leading-tight text-[#f4f1ea] hover:text-[#d6b77f]">
                {hotel.name}
              </h3>
            </button>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#d6b77f]/16 px-2 py-0.5 text-xs font-semibold tabular-nums text-[#d6b77f]">
              <Star className="h-3 w-3 fill-[#d6b77f]" /> {hotel.rating.toFixed(1)}
            </span>
          </div>
          <p className="text-xs text-[#a6b0bc]">{hotel.tagline}</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#d6dce2]">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3 text-[#82b3a4]" /> {hotel.neighborhood}
            </span>
            <span className="tabular-nums text-[#a6b0bc]">{hotel.distanceToDiningKm} km to Indiranagar</span>
            {hotel.hasEvShuttle && (
              <span className="inline-flex items-center gap-1 text-[#82b3a4]">
                <Car className="h-3 w-3" /> EV Shuttle
              </span>
            )}
          </div>
        </div>

        <div className="flex items-end justify-between border-t border-white/10 pt-3">
          <div>
            <span className="font-display text-2xl font-semibold tabular-nums text-[#d6b77f]">
              {formatInr(hotel.startingNightlyInr)}
            </span>
            <span className="ml-1 text-xs text-[#a6b0bc]">/ night</span>
          </div>
          <button
            type="button"
            onClick={() => onBook(hotel.slug)}
            className="vs-btn-press rounded-lg bg-[#d6b77f] px-3.5 py-2 text-xs font-medium text-[#0e1319] hover:bg-[#e3c794]"
          >
            Select room
          </button>
        </div>
      </div>
    </article>
  );
}
