import { Heart, MapPin, Network, Star } from "lucide-react";
import { formatInr, type RestaurantVenue } from "../api";

export function VenueCard({
  venue,
  isFavorite,
  onToggleFavorite,
  onOpen,
  onBookSlot,
}: {
  venue: RestaurantVenue;
  isFavorite: boolean;
  onToggleFavorite: (slug: string) => void;
  onOpen: (slug: string) => void;
  onBookSlot: (slug: string, slot?: string) => void;
}) {
  return (
    <article className="tp-card tp-card-hover group flex h-full flex-col overflow-hidden">
      <div className="relative aspect-[16/10] overflow-hidden bg-[#181310]">
        <button
          type="button"
          onClick={() => onOpen(venue.slug)}
          className="block h-full w-full text-left"
          aria-label={`View ${venue.name}`}
        >
          <img
            src={venue.image}
            alt={venue.name}
            loading="lazy"
            className="tp-photo h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </button>
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-3">
          {venue.wwawConnected ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#110e0c]/82 px-2.5 py-1 text-xs font-medium text-[#e5a952] backdrop-blur-sm">
              <Network className="h-3 w-3" /> AI Partner
            </span>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(venue.slug);
            }}
            aria-label={isFavorite ? `Remove ${venue.name} from saved` : `Save ${venue.name}`}
            className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full bg-[#110e0c]/75 text-[#f5efe6] backdrop-blur-sm transition hover:bg-[#110e0c]"
          >
            <Heart className={`h-4 w-4 ${isFavorite ? "fill-[#e5a952] text-[#e5a952]" : ""}`} />
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => onOpen(venue.slug)}
              className="text-left"
            >
              <h3 className="font-display text-2xl font-semibold leading-tight text-[#f5efe6] hover:text-[#e5a952]">
                {venue.name}
              </h3>
            </button>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#e5a952]/14 px-2 py-0.5 text-xs font-semibold tabular-nums text-[#e5a952]">
              <Star className="h-3 w-3 fill-[#e5a952]" />
              {venue.rating.toFixed(1)}
            </span>
          </div>
          <p className="text-xs text-[#b5a798]">
            {venue.cuisines.slice(0, 3).join(" · ")}
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#d6c8b8]">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3 text-[#b5a798]" />
              {venue.neighborhood}
            </span>
            <span className="tabular-nums">{formatInr(venue.costForTwoInr)} for two</span>
            <span className="tabular-nums text-[#b5a798]">({venue.votes.toLocaleString("en-IN")})</span>
          </div>
        </div>

        <div className="space-y-2.5 border-t border-white/10 pt-3">
          {venue.openSlotsToday && venue.openSlotsToday.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {venue.openSlotsToday.slice(0, 3).map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => onBookSlot(venue.slug, slot)}
                  className="tp-btn-press rounded-md bg-[#e5a952] px-2.5 py-1 text-xs font-medium tabular-nums text-[#110e0c] hover:bg-[#f0b968]"
                >
                  {slot}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#b5a798]">{venue.noiseLevel} vibe · {venue.restType}</span>
            <button
              type="button"
              onClick={() => onOpen(venue.slug)}
              className="font-medium text-[#e5a952] hover:underline"
            >
              View table
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
