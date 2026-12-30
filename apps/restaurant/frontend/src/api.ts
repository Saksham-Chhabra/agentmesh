export type MenuCategory = "starters" | "wood_fired" | "mains" | "desserts" | "drinks";
export type DietaryTag = "vegan" | "vegetarian" | "gluten_free" | "spicy" | "signature";
export type SeatingZone = "patio" | "hearth" | "dining_room" | "chefs_counter";

export interface MenuItem {
  id: string;
  restaurantSlug: string;
  name: string;
  category: MenuCategory;
  description: string;
  priceInr: number;
  dietary: DietaryTag[];
  allergens: string[];
  prepMinutes: number;
  spiceLevel: 0 | 1 | 2 | 3;
  calories: number;
  available: boolean;
  pairing?: string;
}

export interface RestaurantTable {
  id: string;
  restaurantSlug: string;
  label: string;
  seats: number;
  zone: SeatingZone;
  availableSlots: string[];
}

export interface RestaurantVenue {
  slug: string;
  name: string;
  chain?: string;
  tagline: string;
  neighborhood: string;
  address: string;
  phone: string;
  restType: string;
  cuisines: string[];
  rating: number;
  votes: number;
  costForTwoInr: number;
  priceBand: 1 | 2 | 3;
  image: string;
  gallery: string[];
  highlights: string[];
  hours: Array<{ days: string; time: string }>;
  policies: {
    cancellation: string;
    allergens: string;
    dressCode: string;
    largeParties: string;
  };
  collections: string[];
  wwawConnected: boolean;
  peerAlias?: string;
  featured: boolean;
  summary: string;
  noiseLevel: "Quiet" | "Moderate" | "Lively";
  openSlotsToday?: string[];
}

export interface Reservation {
  id: string;
  confirmationCode: string;
  restaurantSlug: string;
  restaurantName: string;
  userId: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  partySize: number;
  date: string;
  timeSlot: string;
  zone: SeatingZone;
  occasion: string;
  dietaryNotes: string;
  source: "tablepass_web" | "hotel_concierge_mcp" | "ai_agent";
  status: "confirmed" | "canceled";
  createdAt: string;
}

export interface GuestReview {
  id: string;
  restaurantSlug: string;
  userId?: string;
  author: string;
  date: string;
  overall: number;
  food: number;
  service: number;
  ambiance: number;
  comment: string;
  dishMentioned: string;
}

export interface ReviewSummary {
  count: number;
  overall: number;
  food: number;
  service: number;
  ambiance: number;
}

export interface DemoUser {
  id: string;
  name: string;
  handle: string;
  email: string;
  phone: string;
  avatarInitials: string;
  memberTier: string;
  homeCity: string;
  favorites: string[];
  preferences: {
    dietary: DietaryTag[];
    preferredNeighborhood: string;
    maxBudgetForTwoInr: number;
    partySize: number;
    seatingPreference: SeatingZone;
  };
  privacy: {
    shareDietary: boolean;
    shareBudget: boolean;
    sharePartySize: boolean;
    shareNeighborhood: boolean;
  };
}

export interface PlatformPayload {
  platform: {
    brand: string;
    city: string;
    tagline: string;
    flagshipSlug: string;
    inrPerUsd: number;
  };
  flagship: RestaurantVenue;
  neighborhoods: string[];
  cuisines: string[];
  collections: string[];
  wwaw: {
    manifestUrl: string;
    networkUrl: string;
    linksUrl: string;
    mcpUrl: string;
    slug: string;
    version: string;
    checksumSha256: string;
    connectedPeers: Array<{ slug: string; name: string; manifestUrl: string }>;
  };
}

export interface ConciergeStatus {
  agentmeshConfigured: boolean;
  runtimeUrl: string;
  networkSlug: string;
  peerCount: number;
}

export interface RecommendedVenueCard {
  slug: string;
  name: string;
  neighborhood: string;
  rating: number;
  costForTwoInr: number;
  image: string;
  wwawConnected: boolean;
  cuisines: string[];
}

export interface ConciergeResponse {
  mode: "agentmesh" | "local_bridge" | "unavailable";
  reply?: string;
  error?: string;
  hint?: string;
  canUseLocalBridge?: boolean;
  networkSlug?: string;
  modelTier?: string;
  executionId?: string | null;
  costMicrocredits?: number | null;
  latencyMs?: number;
  recommendedVenues?: RecommendedVenueCard[];
  privacyLog?: { shared: string[]; stripped: string[] };
  trace?: Array<{ step: number; hop: string; status: string; detail: string }>;
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export const restaurantApi = {
  profile: () => req<PlatformPayload>("/api/profile"),
  restaurants: (params?: Record<string, string>) => {
    const qs = new URLSearchParams();
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v && v !== "all") qs.set(k, v);
      }
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return req<{ count: number; restaurants: RestaurantVenue[] }>(`/api/restaurants${suffix}`);
  },
  restaurantDetail: (slug: string) =>
    req<{
      restaurant: RestaurantVenue;
      menu: MenuItem[];
      tables: RestaurantTable[];
      reviews: GuestReview[];
      reviewSummary: ReviewSummary;
    }>(`/api/restaurants/${encodeURIComponent(slug)}`),
  reservations: (userId?: string) =>
    req<{ reservations: Reservation[] }>(userId ? `/api/reservations?userId=${encodeURIComponent(userId)}` : "/api/reservations"),
  createReservation: (payload: {
    restaurantSlug: string;
    userId: string;
    guestName: string;
    guestEmail: string;
    guestPhone: string;
    partySize: number;
    date: string;
    timeSlot: string;
    zone: SeatingZone;
    occasion: string;
    dietaryNotes: string;
  }) => req<{ reservation: Reservation; duplicate: boolean }>("/api/reservations", { method: "POST", body: JSON.stringify(payload) }),
  cancelReservation: (id: string) =>
    req<{ reservation: Reservation }>(`/api/reservations/${encodeURIComponent(id)}`, { method: "DELETE" }),
  reviews: (params?: { restaurantSlug?: string; userId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.restaurantSlug) qs.set("restaurantSlug", params.restaurantSlug);
    if (params?.userId) qs.set("userId", params.userId);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return req<{ reviews: GuestReview[]; summary: ReviewSummary }>(`/api/reviews${suffix}`);
  },
  createReview: (payload: {
    restaurantSlug: string;
    userId?: string;
    author: string;
    overall: number;
    food: number;
    service: number;
    ambiance: number;
    comment: string;
    dishMentioned: string;
  }) => req<{ review: GuestReview; summary: ReviewSummary }>("/api/reviews", { method: "POST", body: JSON.stringify(payload) }),
  users: () => req<{ users: DemoUser[] }>("/api/users"),
  updateUser: (id: string, patch: { preferences?: Partial<DemoUser["preferences"]>; privacy?: Partial<DemoUser["privacy"]> }) =>
    req<{ user: DemoUser }>(`/api/users/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) }),
  toggleFavorite: (id: string, slug: string) =>
    req<{ user: DemoUser; favorites: string[] }>(`/api/users/${encodeURIComponent(id)}/favorites/toggle`, {
      method: "POST",
      body: JSON.stringify({ slug }),
    }),
  conciergeHistory: (userId: string) =>
    req<{ storage: "mongodb" | "memory"; messages: Array<{ _id: string; role: "user" | "assistant"; content: string; mode?: ConciergeResponse["mode"]; latencyMs?: number; recommendedVenues?: RecommendedVenueCard[]; trace?: ConciergeResponse["trace"] }> }>(
      `/api/concierge/history?userId=${encodeURIComponent(userId)}`,
    ),
  clearConciergeHistory: (userId: string) =>
    req<{ ok: boolean }>(`/api/concierge/history?userId=${encodeURIComponent(userId)}`, { method: "DELETE" }),
  conciergeStatus: () => req<ConciergeStatus>("/api/concierge/status"),
  conciergeChat: async (
    payload: {
      userId?: string;
      message: string;
      history: Array<{ role: "user" | "assistant"; content: string }>;
      venueSlug?: string;
      userContext?: Record<string, unknown>;
      runtimeUrl?: string;
      networkSlug?: string;
    },
    apiKeyOverride?: string,
  ): Promise<ConciergeResponse> => {
    const res = await fetch("/api/concierge/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(apiKeyOverride?.trim() ? { "X-AgentMesh-Key": apiKeyOverride.trim() } : {}),
      },
      body: JSON.stringify(payload),
    });
    return (await res.json()) as ConciergeResponse;
  },
  conciergeBridge: async (message: string, userId?: string): Promise<ConciergeResponse> => {
    const res = await fetch("/api/concierge/bridge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, userId }),
    });
    return (await res.json()) as ConciergeResponse;
  },
};
