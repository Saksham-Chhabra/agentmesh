export type HotelCategory = "boutique" | "luxury_palace" | "all_suite" | "contemporary";

export interface RoomType {
  id: string;
  hotelSlug: string;
  name: string;
  sizeSqm: number;
  maxGuests: number;
  nightlyInr: number;
  bed: string;
  view: string;
  amenities: string[];
  available: boolean;
}

export interface HotelProperty {
  slug: string;
  name: string;
  tagline: string;
  neighborhood: string;
  address: string;
  phone: string;
  category: HotelCategory;
  starClass: 4 | 5;
  rating: number;
  reviewCount: number;
  startingNightlyInr: number;
  distanceToDiningKm: number;
  checkIn: string;
  checkOut: string;
  image: string;
  gallery: string[];
  amenities: string[];
  collections: string[];
  summary: string;
  wwawConnected: boolean;
  featured: boolean;
  hasEvShuttle: boolean;
}

export interface StayBooking {
  id: string;
  bookingCode: string;
  hotelSlug: string;
  hotelName: string;
  roomId: string;
  roomName: string;
  userId: string;
  guestName: string;
  guestEmail: string;
  roomNumber: string;
  folioId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: number;
  nightlyInr: number;
  subtotalInr: number;
  taxesInr: number;
  totalInr: number;
  addons: string[];
  status: "confirmed" | "canceled";
  createdAt: string;
}

export interface GuestRequest {
  id: string;
  ticketCode: string;
  hotelSlug: string;
  roomNumber: string;
  guestName: string;
  userId: string;
  category: "dining_shuttle" | "late_checkout" | "housekeeping" | "airport_transfer" | "spa";
  notes: string;
  status: "open" | "completed" | "canceled";
  createdAt: string;
}

export interface HotelReview {
  id: string;
  hotelSlug: string;
  userId?: string;
  author: string;
  date: string;
  rating: number;
  comment: string;
  tripType: string;
}

export interface DemoUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatarInitials: string;
  memberTier: string;
  homeCity: string;
  activeRoomNumber: string;
  activeFolioId: string;
  favorites: string[];
  preferences: {
    dietary: string[];
    preferredNeighborhood: string;
    maxNightlyInr: number;
    guests: number;
    quietRoom: boolean;
  };
  privacy: {
    shareDietary: boolean;
    shareBudget: boolean;
    sharePartySize: boolean;
    shareNeighborhood: boolean;
  };
}

export interface PlatformPayload {
  platform: { brand: string; city: string; tagline: string; inrPerUsd: number };
  neighborhoods: string[];
  amenities: string[];
  collections: string[];
  wwaw: {
    manifestUrl: string;
    networkUrl: string;
    linksUrl: string;
    mcpUrl: string;
    partnerManifestUrl: string;
    slug: string;
    version: string;
    checksumSha256: string;
  };
}

export interface PartnerRestaurant {
  slug: string;
  name: string;
  neighborhood: string;
  rating: number;
  costForTwoInr: number;
  cuisines: string[];
  wwawConnected: boolean;
}

export interface ConciergeResponse {
  mode: "agentmesh" | "local_bridge" | "unavailable";
  reply?: string;
  error?: string;
  hint?: string;
  canUseLocalBridge?: boolean;
  latencyMs?: number;
  partnerRestaurants?: PartnerRestaurant[];
  recommendedHotels?: Array<{
    slug: string;
    name: string;
    neighborhood: string;
    rating: number;
    startingNightlyInr: number;
    image: string;
    starClass: number;
  }>;
  privacyLog?: { shared: string[]; stripped: string[] };
  trace?: Array<{ step: number; hop: string; status: string; detail: string }>;
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}

export const hotelApi = {
  profile: () => req<PlatformPayload>("/api/profile"),
  hotels: (params?: Record<string, string>) => {
    const qs = new URLSearchParams();
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v && v !== "all") qs.set(k, v);
      }
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return req<{ count: number; hotels: HotelProperty[] }>(`/api/hotels${suffix}`);
  },
  hotelDetail: (slug: string) =>
    req<{ hotel: HotelProperty; rooms: RoomType[]; reviews: HotelReview[] }>(`/api/hotels/${encodeURIComponent(slug)}`),
  bookings: (userId?: string) =>
    req<{ bookings: StayBooking[] }>(userId ? `/api/bookings?userId=${encodeURIComponent(userId)}` : "/api/bookings"),
  createBooking: (payload: {
    hotelSlug: string;
    roomId: string;
    userId: string;
    guestName: string;
    guestEmail: string;
    checkIn: string;
    checkOut: string;
    guests: number;
    addons: string[];
  }) => req<{ booking: StayBooking }>("/api/bookings", { method: "POST", body: JSON.stringify(payload) }),
  cancelBooking: (id: string) => req<{ booking: StayBooking }>(`/api/bookings/${encodeURIComponent(id)}`, { method: "DELETE" }),
  requests: (userId?: string) =>
    req<{ requests: GuestRequest[] }>(userId ? `/api/requests?userId=${encodeURIComponent(userId)}` : "/api/requests"),
  createRequest: (payload: {
    hotelSlug: string;
    roomNumber: string;
    guestName: string;
    userId: string;
    category: GuestRequest["category"];
    notes: string;
  }) => req<{ request: GuestRequest }>("/api/requests", { method: "POST", body: JSON.stringify(payload) }),
  cancelRequest: (id: string) => req<{ request: GuestRequest }>(`/api/requests/${encodeURIComponent(id)}`, { method: "DELETE" }),
  reviews: (params?: { hotelSlug?: string; userId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.hotelSlug) qs.set("hotelSlug", params.hotelSlug);
    if (params?.userId) qs.set("userId", params.userId);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return req<{ reviews: HotelReview[] }>(`/api/reviews${suffix}`);
  },
  createReview: (payload: { hotelSlug: string; userId?: string; author: string; rating: number; comment: string; tripType: string }) =>
    req<{ review: HotelReview }>("/api/reviews", { method: "POST", body: JSON.stringify(payload) }),
  users: () => req<{ users: DemoUser[] }>("/api/users"),
  updateUser: (id: string, patch: { preferences?: Partial<DemoUser["preferences"]>; privacy?: Partial<DemoUser["privacy"]> }) =>
    req<{ user: DemoUser }>(`/api/users/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) }),
  toggleFavorite: (id: string, slug: string) =>
    req<{ user: DemoUser; favorites: string[] }>(`/api/users/${encodeURIComponent(id)}/favorites/toggle`, {
      method: "POST",
      body: JSON.stringify({ slug }),
    }),
  partnerDining: () => req<{ online: boolean; restaurants: PartnerRestaurant[]; error?: string }>("/api/partners/dining"),
  bookPartnerTable: (payload: {
    restaurantSlug: string;
    guestName: string;
    partySize: number;
    date: string;
    timeSlot: string;
    zone: string;
    dietaryNotes: string;
    writeConfirmed: true;
    idempotencyKey: string;
  }) =>
    req<{ ok: boolean; reservation: { confirmationCode: string; restaurantName: string; date: string; timeSlot: string }; duplicate: boolean; strippedFields: string[] }>(
      "/api/partners/dining/book",
      { method: "POST", body: JSON.stringify(payload) },
    ),
  conciergeHistory: (userId: string) =>
    req<{ storage: "mongodb" | "memory"; messages: Array<{ _id: string; role: "user" | "assistant"; content: string; mode?: ConciergeResponse["mode"]; latencyMs?: number; partnerRestaurants?: PartnerRestaurant[]; recommendedHotels?: ConciergeResponse["recommendedHotels"]; trace?: ConciergeResponse["trace"] }> }>(
      `/api/concierge/history?userId=${encodeURIComponent(userId)}`,
    ),
  clearConciergeHistory: (userId: string) =>
    req<{ ok: boolean }>(`/api/concierge/history?userId=${encodeURIComponent(userId)}`, { method: "DELETE" }),
  conciergeStatus: () =>
    req<{ agentmeshConfigured: boolean; runtimeUrl: string; networkSlug: string; partnerOnline: boolean }>("/api/concierge/status"),
  conciergeChat: async (
    payload: {
      userId?: string;
      message: string;
      history: Array<{ role: "user" | "assistant"; content: string }>;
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
