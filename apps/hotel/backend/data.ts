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

export const PLATFORM_PROFILE = {
  brand: "StayFinder",
  city: "Bengaluru",
  tagline: "Boutique sanctuaries & heritage palaces — connected to Bengaluru’s best tables.",
  inrPerUsd: 84,
};

export const HOTELS: HotelProperty[] = [
  {
    slug: "veranda-house",
    name: "Palm Courtyard Hotel",
    tagline: "Serene courtyard boutique hotel on 100 Feet Road",
    neighborhood: "Indiranagar",
    address: "18 100 Feet Road, Indiranagar, Bengaluru 560038",
    phone: "+91 80 4900 2200",
    category: "boutique",
    starClass: 5,
    rating: 4.8,
    reviewCount: 412,
    startingNightlyInr: 13500,
    distanceToDiningKm: 0.4,
    checkIn: "2:00 PM",
    checkOut: "12:00 PM",
    image: "/images/veranda-house.jpg",
    gallery: ["/images/veranda-house.jpg", "/images/oberoi.jpg", "/images/the-paul.jpg"],
    amenities: ["Rooftop Pool", "EV Shuttle", "Botanical Courtyard", "Ayurveda Spa", "Complimentary Breakfast", "AI Concierge"],
    collections: ["Indiranagar Boutique", "EV Dining Shuttle", "Quiet Retreats"],
    summary:
      "Frangipani courtyard sanctuary 5 minutes on foot from Saffron & Ember, Toit, and Burma Burma. Includes a complimentary EV dinner shuttle and live WWAW dining concierge.",
    wwawConnected: true,
    featured: true,
    hasEvShuttle: true,
  },
  {
    slug: "the-oberoi",
    name: "The Oberoi, Bengaluru",
    tagline: "Century-old rain trees & tranquil koi gardens on MG Road",
    neighborhood: "MG Road",
    address: "37–39 Mahatma Gandhi Road, Bengaluru 560001",
    phone: "+91 80 2558 5858",
    category: "luxury_palace",
    starClass: 5,
    rating: 4.8,
    reviewCount: 4820,
    startingNightlyInr: 24000,
    distanceToDiningKm: 3.1,
    checkIn: "2:00 PM",
    checkOut: "12:00 PM",
    image: "/images/oberoi.jpg",
    gallery: ["/images/oberoi.jpg", "/images/leela-palace.jpg"],
    amenities: ["Koi Garden", "Private Balconies", "Heated Pool", "Luxury Spa", "Airport Transfer", "Fine Dining"],
    collections: ["Heritage Palaces", "Quiet Retreats", "Garden Luxury"],
    summary:
      "An iconic sanctuary draped in greenery in central Bengaluru. Every room opens to a private garden balcony overlooking reflection ponds and mature rain trees.",
    wwawConnected: true,
    featured: true,
    hasEvShuttle: true,
  },
  {
    slug: "the-leela-palace",
    name: "The Leela Palace",
    tagline: "Ornate Vijayanagara-inspired palace & glowing lagoons",
    neighborhood: "Old Airport Road",
    address: "23 HAL Old Airport Road, Bengaluru 560008",
    phone: "+91 80 2521 1234",
    category: "luxury_palace",
    starClass: 5,
    rating: 4.7,
    reviewCount: 6940,
    startingNightlyInr: 28500,
    distanceToDiningKm: 2.4,
    checkIn: "2:00 PM",
    checkOut: "12:00 PM",
    image: "/images/leela-palace.jpg",
    gallery: ["/images/leela-palace.jpg", "/images/oberoi.jpg"],
    amenities: ["Palace Lagoon", "Butler Service", "Spa", "Pool", "Airport Transfer", "Rooftop Bar"],
    collections: ["Heritage Palaces", "Iconic Luxury"],
    summary:
      "Carved sandstone domes, gold-leaf ceilings, and sprawling landscaped lawns just minutes from Indiranagar’s dining district.",
    wwawConnected: true,
    featured: true,
    hasEvShuttle: true,
  },
  {
    slug: "conrad-bengaluru",
    name: "Conrad Bengaluru",
    tagline: "Towering glass luxury with sweeping Ulsoor Lake views",
    neighborhood: "Ulsoor",
    address: "25/3 Kensington Road, Ulsoor, Bengaluru 560008",
    phone: "+91 80 2214 4444",
    category: "contemporary",
    starClass: 5,
    rating: 4.6,
    reviewCount: 3890,
    startingNightlyInr: 16500,
    distanceToDiningKm: 1.8,
    checkIn: "3:00 PM",
    checkOut: "12:00 PM",
    image: "/images/conrad.jpg",
    gallery: ["/images/conrad.jpg", "/images/the-park.jpg"],
    amenities: ["Infinity Pool", "Lake Views", "Spa", "Executive Lounge", "Fitness Studio", "Airport Transfer"],
    collections: ["Lake & Skyline Views", "Business Luxury"],
    summary:
      "Soaring above Ulsoor Lake between the CBD and Indiranagar, offering crisp modern suites, an infinity pool deck, and seamless city access.",
    wwawConnected: false,
    featured: true,
    hasEvShuttle: false,
  },
  {
    slug: "the-paul",
    name: "The Paul Bangalore",
    tagline: "All-suite European boutique residence near Domlur",
    neighborhood: "Domlur",
    address: "139/28 Domlur Layout, Off Intermediate Ring Road, Bengaluru 560071",
    phone: "+91 80 4047 7777",
    category: "all_suite",
    starClass: 5,
    rating: 4.5,
    reviewCount: 2410,
    startingNightlyInr: 12800,
    distanceToDiningKm: 1.9,
    checkIn: "2:00 PM",
    checkOut: "12:00 PM",
    image: "/images/the-paul.jpg",
    gallery: ["/images/the-paul.jpg", "/images/veranda-house.jpg"],
    amenities: ["All-Suite Living", "Stained-Glass Atrium", "Heated Pool", "Microbrewery", "Spa", "Breakfast"],
    collections: ["All-Suite Living", "Indiranagar Boutique"],
    summary:
      "Quiet residential luxury with generously proportioned suites, European colonnades, and a sunlit atrium right next to Indiranagar.",
    wwawConnected: false,
    featured: false,
    hasEvShuttle: false,
  },
  {
    slug: "the-park",
    name: "The Park, Bangalore",
    tagline: "Avant-garde design hotel with vibrant poolside energy",
    neighborhood: "MG Road",
    address: "14/7 Mahatma Gandhi Road, Bengaluru 560042",
    phone: "+91 80 2559 4666",
    category: "boutique",
    starClass: 4,
    rating: 4.3,
    reviewCount: 3120,
    startingNightlyInr: 11200,
    distanceToDiningKm: 2.9,
    checkIn: "2:00 PM",
    checkOut: "12:00 PM",
    image: "/images/the-park.jpg",
    gallery: ["/images/the-park.jpg", "/images/conrad.jpg"],
    amenities: ["Rooftop Pool", "Nightlife Lounge", "Spa", "Design Interiors", "Breakfast"],
    collections: ["Indiranagar Boutique", "Lake & Skyline Views"],
    summary:
      "Contemporary art-driven boutique hotel off MG Road pairing bold interior design with lively terrace bars and central metro connectivity.",
    wwawConnected: false,
    featured: false,
    hasEvShuttle: false,
  },
  {
    slug: "the-pentouz",
    name: "The Pentouz",
    tagline: "Intimate Lavelle Road penthouse studios beside UB City",
    neighborhood: "Lavelle Road",
    address: "46 6th Cross, Lavelle Road, Bengaluru 560001",
    phone: "+91 80 4123 8999",
    category: "all_suite",
    starClass: 4,
    rating: 4.5,
    reviewCount: 980,
    startingNightlyInr: 14900,
    distanceToDiningKm: 4.2,
    checkIn: "2:00 PM",
    checkOut: "11:00 AM",
    image: "/images/the-pentouz.jpg",
    gallery: ["/images/the-pentouz.jpg", "/images/veranda-house.jpg"],
    amenities: ["Rooftop Terrace", "Kitchenette Suites", "Private Lounge", "Skyline Views", "EV Shuttle"],
    collections: ["All-Suite Living", "Quiet Retreats"],
    summary:
      "High-floor boutique studios tucked off Lavelle Road offering privacy, warm residential finishes, and sunset views over Cubbon Park.",
    wwawConnected: false,
    featured: false,
    hasEvShuttle: true,
  },
];

export const ROOMS: RoomType[] = HOTELS.flatMap((h) => [
  {
    id: `${h.slug}-king`,
    hotelSlug: h.slug,
    name: h.category === "all_suite" ? "Signature Studio Suite" : "Courtyard King Room",
    sizeSqm: h.category === "all_suite" ? 48 : 34,
    maxGuests: 2,
    nightlyInr: h.startingNightlyInr,
    bed: "1 King",
    view: "Garden / quiet street",
    amenities: ["Rain shower", "Espresso bar", "Acoustic glass", "High-speed Wi-Fi"],
    available: true,
  },
  {
    id: `${h.slug}-terrace`,
    hotelSlug: h.slug,
    name: "Veranda Terrace Suite",
    sizeSqm: 56,
    maxGuests: 3,
    nightlyInr: Math.round(h.startingNightlyInr * 1.32),
    bed: "1 King + Daybed",
    view: "Private balcony",
    amenities: ["Soaking tub", "Private balcony", "Evening tea ritual", "Breakfast included"],
    available: true,
  },
  {
    id: `${h.slug}-penthouse`,
    hotelSlug: h.slug,
    name: "Grand Corner Penthouse",
    sizeSqm: 92,
    maxGuests: 4,
    nightlyInr: Math.round(h.startingNightlyInr * 1.95),
    bed: "1 King + Living Lounge",
    view: "Panoramic Bengaluru skyline",
    amenities: ["Butler service", "Airport sedan", "Priority dining", "Late checkout 2 PM"],
    available: true,
  },
]);

export const INITIAL_USERS: DemoUser[] = [
  {
    id: "usr-aarav",
    name: "Aarav Mehta",
    email: "aarav.mehta@example.com",
    phone: "+91 98450 11223",
    avatarInitials: "AM",
    memberTier: "Veranda Club Gold",
    homeCity: "Bengaluru",
    activeRoomNumber: "402",
    activeFolioId: "FOL-8841",
    favorites: ["veranda-house", "the-oberoi"],
    preferences: {
      dietary: ["vegetarian"],
      preferredNeighborhood: "Indiranagar",
      maxNightlyInr: 20000,
      guests: 2,
      quietRoom: true,
    },
    privacy: {
      shareDietary: true,
      shareBudget: true,
      sharePartySize: true,
      shareNeighborhood: true,
    },
  },
  {
    id: "usr-riya",
    name: "Riya Nair",
    email: "riya.nair@example.com",
    phone: "+91 99001 44556",
    avatarInitials: "RN",
    memberTier: "Veranda Insider",
    homeCity: "Mumbai",
    activeRoomNumber: "608",
    activeFolioId: "FOL-9104",
    favorites: ["the-leela-palace", "veranda-house", "the-pentouz"],
    preferences: {
      dietary: ["gluten_free"],
      preferredNeighborhood: "Indiranagar",
      maxNightlyInr: 30000,
      guests: 2,
      quietRoom: true,
    },
    privacy: {
      shareDietary: true,
      shareBudget: false,
      sharePartySize: true,
      shareNeighborhood: true,
    },
  },
];

export const INITIAL_BOOKINGS: StayBooking[] = [
  {
    id: "stay-demo-1",
    bookingCode: "VS-7412",
    hotelSlug: "veranda-house",
    hotelName: "Palm Courtyard Hotel",
    roomId: "veranda-house-king",
    roomName: "Courtyard King Room",
    userId: "usr-aarav",
    guestName: "Aarav Mehta",
    guestEmail: "aarav.mehta@example.com",
    roomNumber: "402",
    folioId: "FOL-8841",
    checkIn: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    checkOut: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10),
    nights: 2,
    guests: 2,
    nightlyInr: 13500,
    subtotalInr: 27000,
    taxesInr: 4860,
    totalInr: 31860,
    addons: ["Complimentary EV Dinner Shuttle"],
    status: "confirmed",
    createdAt: new Date(Date.now() - 86_400_000).toISOString(),
  },
];

export const INITIAL_REQUESTS: GuestRequest[] = [
  {
    id: "req-demo-1",
    ticketCode: "VH-204",
    hotelSlug: "veranda-house",
    roomNumber: "402",
    guestName: "Aarav Mehta",
    userId: "usr-aarav",
    category: "dining_shuttle",
    notes: "Drop-off to Saffron & Ember at 7:15 PM for 2 guests",
    status: "open",
    createdAt: new Date(Date.now() - 1800_000).toISOString(),
  },
];

export const INITIAL_REVIEWS: HotelReview[] = [
  {
    id: "hr-1",
    hotelSlug: "veranda-house",
    userId: "usr-aarav",
    author: "Aarav Mehta",
    date: "2026-12-18",
    rating: 5,
    comment: "Peaceful frangipani courtyard right in Indiranagar. The concierge booked Saffron & Ember in seconds without exposing our room info.",
    tripType: "Weekend Getaway",
  },
  {
    id: "hr-2",
    hotelSlug: "the-oberoi",
    author: "Devika Sen",
    date: "2026-12-14",
    rating: 5,
    comment: "Still the calmest garden escape on MG Road. Morning coffee overlooking the koi pond is unmatched.",
    tripType: "Leisure",
  },
  {
    id: "hr-3",
    hotelSlug: "the-leela-palace",
    author: "Rohan Malhotra",
    date: "2026-12-11",
    rating: 5,
    comment: "Grand architecture, attentive butlers, and a quick drive over to 12th Main Indiranagar for dinner.",
    tripType: "Anniversary",
  },
];
