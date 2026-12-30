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
  idempotencyKey?: string;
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

export interface UserPreferences {
  dietary: DietaryTag[];
  preferredNeighborhood: string;
  maxBudgetForTwoInr: number;
  partySize: number;
  seatingPreference: SeatingZone;
}

export interface PrivacySharingPrefs {
  shareDietary: boolean;
  shareBudget: boolean;
  sharePartySize: boolean;
  shareNeighborhood: boolean;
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
  preferences: UserPreferences;
  privacy: PrivacySharingPrefs;
}

export const PLATFORM_PROFILE = {
  brand: "DineBook",
  city: "Bengaluru",
  tagline: "Discover Bengaluru’s best tables — connected by AgentMesh.",
  flagshipSlug: "saffron-ember",
  inrPerUsd: 84,
};

export const RESTAURANTS: RestaurantVenue[] = [
  {
    slug: "saffron-ember",
    name: "Saffron & Ember",
    chain: "Saffron & Ember Kitchens",
    tagline: "Wood-fired seasonal kitchen & natural wine bar",
    neighborhood: "Indiranagar",
    address: "42 12th Main Road, Indiranagar, Bengaluru 560038",
    phone: "+91 80 4123 7890",
    restType: "Fine Casual Dining",
    cuisines: ["Wood-Fired", "Modern Indian", "Wine Bar"],
    rating: 4.7,
    votes: 3420,
    costForTwoInr: 2600,
    priceBand: 3,
    image: "/images/saffron-ember.jpg",
    gallery: ["/images/saffron-ember.jpg", "/images/chianti.jpg", "/images/fatty-bao.jpg"],
    highlights: ["Live Oak Hearth", "Heated Garden Patio", "Natural Wines", "EV Shuttle Partner", "Gluten-Free Friendly"],
    hours: [
      { days: "Tue – Thu", time: "5:30 PM – 11:00 PM" },
      { days: "Fri – Sun", time: "12:00 PM – 3:30 PM · 5:30 PM – 11:45 PM" },
      { days: "Monday", time: "Closed for sourdough & spice prep" },
    ],
    policies: {
      cancellation: "Free cancellation up to 2 hours before seating.",
      allergens: "Nut, sesame, dairy, and gluten dishes share a hearth kitchen; staff confirm severe allergies at seating.",
      dressCode: "Smart casual — heated patio ideal for quiet evenings.",
      largeParties: "Parties of 7+ sit in the Hearth Room with our family-style tasting menu.",
    },
    collections: ["Date Night", "Partner Connected", "Gluten-Free Friendly"],
    wwawConnected: true,
    peerAlias: "saffron_ember",
    featured: true,
    noiseLevel: "Moderate",
    summary:
      "Flagship hearth-driven kitchen 5 minutes on foot from Palm Courtyard Hotel. Known for blistered sourdough flatbreads, saffron-fig burrata, and low-intervention natural wines.",
  },
  {
    slug: "toit",
    name: "Toit",
    tagline: "Iconic multi-level craft microbrewery & wood-fired pizza",
    neighborhood: "Indiranagar",
    address: "298 100 Feet Road, Indiranagar, Bengaluru 560038",
    phone: "+91 80 2520 1460",
    restType: "Microbrewery",
    cuisines: ["Microbrewery", "Pizza", "Continental"],
    rating: 4.4,
    votes: 48200,
    costForTwoInr: 2200,
    priceBand: 2,
    image: "/images/toit.jpg",
    gallery: ["/images/toit.jpg", "/images/saffron-ember.jpg"],
    highlights: ["House Craft Beer", "Wood-Fired Pizzas", "Group Tables", "Vibrant Mezzanine"],
    hours: [
      { days: "Mon – Sun", time: "12:00 PM – 1:00 AM" },
    ],
    policies: {
      cancellation: "Hold valid for 15 minutes past reservation slot.",
      allergens: "Barley/gluten present in house brews; ask server for cider or GF bites.",
      dressCode: "Casual.",
      largeParties: "Long timber tables accommodate up to 10 guests.",
    },
    collections: ["Craft Brewpubs", "Partner Connected", "Group Favorites"],
    wwawConnected: true,
    peerAlias: "toit_indiranagar",
    featured: true,
    noiseLevel: "Lively",
    summary:
      "Pioneer of Bengaluru’s craft brewing culture on 100 Feet Road. Three timber-lined floors pouring Toit Weiss and seasonal ales alongside crisp wood-fired pizzas.",
  },
  {
    slug: "the-fatty-bao",
    name: "The Fatty Bao",
    tagline: "Playful modern Pan-Asian gastro-bar, bao & ramen",
    neighborhood: "Indiranagar",
    address: "610 12th Main Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038",
    phone: "+91 80 4411 4488",
    restType: "Gastro Bar",
    cuisines: ["Pan-Asian", "Japanese", "Sushi", "Ramen"],
    rating: 4.3,
    votes: 11850,
    costForTwoInr: 1850,
    priceBand: 2,
    image: "/images/fatty-bao.jpg",
    gallery: ["/images/fatty-bao.jpg", "/images/burma-burma.jpg"],
    highlights: ["Fluffy Bao", "Handcrafted Sushi", "Rooftop Bar", "Vegan Broth Options"],
    hours: [
      { days: "Mon – Sun", time: "12:00 PM – 3:30 PM · 7:00 PM – 11:30 PM" },
    ],
    policies: {
      cancellation: "Free cancellation up to 2 hours prior.",
      allergens: "Soy, sesame, peanuts, and shellfish are used widely; vegan menu clearly marked.",
      dressCode: "Smart casual.",
      largeParties: "Parties of 6+ may preorder sharing dim sum platters.",
    },
    collections: ["Pan-Asian", "Date Night", "Partner Connected"],
    wwawConnected: true,
    peerAlias: "fatty_bao",
    featured: true,
    noiseLevel: "Moderate",
    summary:
      "Bold Asian small plates, steaming bowls of tantanmen ramen, creative sushi rolls, and sunlit rooftop seating right off 12th Main.",
  },
  {
    slug: "burma-burma",
    name: "Burma Burma",
    tagline: "100% vegetarian Burmese kitchen & artisanal tea room",
    neighborhood: "Indiranagar",
    address: "607 12th Main Road, Indiranagar, Bengaluru 560038",
    phone: "+91 80 4300 8180",
    restType: "Casual Dining",
    cuisines: ["Burmese", "Asian", "Vegetarian", "Tea Room"],
    rating: 4.5,
    votes: 9640,
    costForTwoInr: 1700,
    priceBand: 2,
    image: "/images/burma-burma.jpg",
    gallery: ["/images/burma-burma.jpg", "/images/fatty-bao.jpg"],
    highlights: ["100% Vegetarian", "Dedicated Vegan Menu", "Zero Alcohol", "Calm Ambiance"],
    hours: [
      { days: "Mon – Sun", time: "12:00 PM – 3:00 PM · 6:30 PM – 10:30 PM" },
    ],
    policies: {
      cancellation: "Free cancellation anytime before seating.",
      allergens: "Roasted peanuts appear in tea leaf salad; nut-free alternatives available on request.",
      dressCode: "Casual.",
      largeParties: "Ideal for family gatherings with no-alcohol hospitality.",
    },
    collections: ["Vegetarian Gems", "Partner Connected", "Quiet Dining"],
    wwawConnected: true,
    peerAlias: "burma_burma",
    featured: true,
    noiseLevel: "Quiet",
    summary:
      "A warm, serene tea room and restaurant celebrating Burmese heirloom recipes — from Oh No Khowsuey to crunchy tea leaf salad, all completely vegetarian with extensive vegan plates.",
  },
  {
    slug: "truffles",
    name: "Truffles",
    tagline: "Cult Bengaluru diner for loaded burgers, steaks & shakes",
    neighborhood: "Indiranagar",
    address: "1108 100 Feet Road, Indiranagar, Bengaluru 560038",
    phone: "+91 80 4123 1199",
    restType: "Casual Diner",
    cuisines: ["American", "Burgers", "Cafe", "Desserts"],
    rating: 4.3,
    votes: 24500,
    costForTwoInr: 950,
    priceBand: 1,
    image: "/images/truffles.jpg",
    gallery: ["/images/truffles.jpg", "/images/glens-bakehouse.jpg"],
    highlights: ["Pocket-Friendly", "Famous Burgers", "Thick Shakes", "Quick Turnaround"],
    hours: [
      { days: "Mon – Sun", time: "11:30 AM – 11:00 PM" },
    ],
    policies: {
      cancellation: "Walk-in friendly; advance bookings held 10 min.",
      allergens: "Dairy and gluten present in buns and shakes.",
      dressCode: "Casual.",
      largeParties: "Best for groups up to 6.",
    },
    collections: ["Late-Night Burgers", "Group Favorites"],
    wwawConnected: false,
    featured: false,
    noiseLevel: "Lively",
    summary:
      "A beloved Bengaluru institution serving towering American cheese burgers, creamy pastas, and dense ferrero milkshakes at everyday prices.",
  },
  {
    slug: "glens-bakehouse",
    name: "Glen’s Bakehouse",
    tagline: "Cozy red-brick bakery, cupcakes & late-evening coffee",
    neighborhood: "Indiranagar",
    address: "297 100 Feet Road, Indiranagar, Bengaluru 560038",
    phone: "+91 80 4122 8773",
    restType: "Bakery & Cafe",
    cuisines: ["Bakery", "Cafe", "Desserts", "Italian"],
    rating: 4.4,
    votes: 22100,
    costForTwoInr: 850,
    priceBand: 1,
    image: "/images/glens-bakehouse.jpg",
    gallery: ["/images/glens-bakehouse.jpg", "/images/chianti.jpg"],
    highlights: ["Red Velvet Cupcakes", "Fresh Sourdough", "Garden Porch", "Breakfast Pancakes"],
    hours: [
      { days: "Mon – Sun", time: "9:00 AM – 12:00 AM" },
    ],
    policies: {
      cancellation: "Free cancellation anytime.",
      allergens: "Bakery processes wheat, eggs, dairy, and nuts.",
      dressCode: "Casual.",
      largeParties: "Outdoor porch seats small groups comfortably.",
    },
    collections: ["Dessert & Coffee", "Quiet Dining"],
    wwawConnected: false,
    featured: false,
    noiseLevel: "Moderate",
    summary:
      "Rustic cottage-style bakery tucked beside Toit. Celebrated for warm red velvet cupcakes, baked cheesecakes, thin-crust pizzas, and lingering late-night coffees.",
  },
  {
    slug: "chianti",
    name: "Chianti",
    tagline: "Intimate regional Italian trattoria & handmade pastas",
    neighborhood: "Indiranagar",
    address: "960 12th Main Road, Indiranagar, Bengaluru 560038",
    phone: "+91 80 4123 3355",
    restType: "Trattoria",
    cuisines: ["Italian", "Pasta", "Wine Bar"],
    rating: 4.4,
    votes: 7820,
    costForTwoInr: 1950,
    priceBand: 2,
    image: "/images/chianti.jpg",
    gallery: ["/images/chianti.jpg", "/images/saffron-ember.jpg"],
    highlights: ["Handmade Pasta", "Candlelit Tables", "Classic Tiramisu", "Tuscan Wines"],
    hours: [
      { days: "Mon – Sun", time: "12:00 PM – 3:30 PM · 7:00 PM – 11:00 PM" },
    ],
    policies: {
      cancellation: "Free cancellation up to 2 hours prior.",
      allergens: "Gluten-free pasta available on request with 15 min prep.",
      dressCode: "Smart casual.",
      largeParties: "Set menu available for celebrations of 8+.",
    },
    collections: ["Date Night", "Quiet Dining"],
    wwawConnected: false,
    featured: false,
    noiseLevel: "Quiet",
    summary:
      "Warm brick walls, fresh rosemary focaccia, slow-simmered ragù, and tiramisu spooned tableside — a favorite Indiranagar anniversary hideout.",
  },
  {
    slug: "vidyarthi-bhavan",
    name: "Vidyarthi Bhavan",
    tagline: "1943 heritage tiffin house famed for crisp masala dosa",
    neighborhood: "Basavanagudi",
    address: "32 Gandhi Bazaar Main Road, Basavanagudi, Bengaluru 560004",
    phone: "+91 80 2667 7588",
    restType: "Heritage Tiffin",
    cuisines: ["South Indian", "Breakfast", "Vegetarian"],
    rating: 4.6,
    votes: 52300,
    costForTwoInr: 350,
    priceBand: 1,
    image: "/images/vidyarthi-bhavan.jpg",
    gallery: ["/images/vidyarthi-bhavan.jpg", "/images/burma-burma.jpg"],
    highlights: ["Since 1943", "Pure Vegetarian", "Filter Coffee", "Iconic Masala Dosa"],
    hours: [
      { days: "Sat – Thu", time: "6:30 AM – 11:30 AM · 2:00 PM – 8:00 PM" },
      { days: "Friday", time: "Closed" },
    ],
    policies: {
      cancellation: "Express seating queue passes held for 10 min.",
      allergens: "100% vegetarian; ghee used generously (can request oil).",
      dressCode: "Casual.",
      largeParties: "Cozy vintage booths seat 4 per table.",
    },
    collections: ["Vegetarian Gems", "Heritage Icons"],
    wwawConnected: false,
    featured: false,
    noiseLevel: "Lively",
    summary:
      "One of Bengaluru’s most storied dining landmarks. Servers balance towering stacks of golden, ghee-crisp masala dosas paired with coconut chutney and brass-tumbler filter coffee.",
  },
];

export const MENU_ITEMS: MenuItem[] = [
  // Saffron & Ember
  {
    id: "se-01",
    restaurantSlug: "saffron-ember",
    name: "Charred Burrata & Saffron Fig",
    category: "starters",
    description: "Creamy burrata, honey-roasted black figs, toasted pistachio dukkah, flaky sea salt.",
    priceInr: 790,
    dietary: ["vegetarian", "gluten_free", "signature"],
    allergens: ["dairy", "tree_nuts"],
    prepMinutes: 8,
    spiceLevel: 0,
    calories: 380,
    available: true,
    pairing: "Skin-Contact Chenin Blanc",
  },
  {
    id: "se-02",
    restaurantSlug: "saffron-ember",
    name: "Crispy Lotus Stem Chaat",
    category: "starters",
    description: "Tamarind-date glaze, mint emulsion, pomegranate jewels, pickled green chili.",
    priceInr: 560,
    dietary: ["vegan", "gluten_free", "spicy"],
    allergens: [],
    prepMinutes: 10,
    spiceLevel: 2,
    calories: 290,
    available: true,
    pairing: "Smoked Citrus Highball",
  },
  {
    id: "se-03",
    restaurantSlug: "saffron-ember",
    name: "Wood-Fired Truffle & Wild Mushroom",
    category: "wood_fired",
    description: "48-hour sourdough crust, chanterelles, fontina, thyme oil, shaved black truffle.",
    priceInr: 1180,
    dietary: ["vegetarian", "signature"],
    allergens: ["gluten", "dairy"],
    prepMinutes: 14,
    spiceLevel: 0,
    calories: 690,
    available: true,
    pairing: "Oregon Pinot Noir",
  },
  {
    id: "se-04",
    restaurantSlug: "saffron-ember",
    name: "Ember-Roasted Cauliflower Steak",
    category: "wood_fired",
    description: "Tahini-saffron purée, blistered cherry tomatoes, crispy capers, pomegranate molasses.",
    priceInr: 980,
    dietary: ["vegan", "gluten_free"],
    allergens: ["sesame"],
    prepMinutes: 18,
    spiceLevel: 1,
    calories: 440,
    available: true,
    pairing: "Vermentino di Sardegna",
  },
  {
    id: "se-05",
    restaurantSlug: "saffron-ember",
    name: "Harissa Lamb Shank",
    category: "wood_fired",
    description: "12-hour slow-braised shank finished over oak coals, preserved lemon jus, herb couscous.",
    priceInr: 1750,
    dietary: ["spicy", "signature"],
    allergens: ["gluten"],
    prepMinutes: 20,
    spiceLevel: 2,
    calories: 780,
    available: true,
    pairing: "Priorat Garnacha",
  },
  {
    id: "se-06",
    restaurantSlug: "saffron-ember",
    name: "Malabar Sea Bass",
    category: "mains",
    description: "Crisp-skin line-caught sea bass, kokum-coconut moilee, charred curry leaves.",
    priceInr: 1580,
    dietary: ["gluten_free", "signature"],
    allergens: ["fish"],
    prepMinutes: 16,
    spiceLevel: 1,
    calories: 510,
    available: true,
    pairing: "Dry Riesling",
  },
  {
    id: "se-07",
    restaurantSlug: "saffron-ember",
    name: "Saffron Pistachio Burnt Cheesecake",
    category: "desserts",
    description: "Caramelized Basque crust, Kashmiri saffron cream, crushed roasted pistachio.",
    priceInr: 680,
    dietary: ["vegetarian", "gluten_free", "signature"],
    allergens: ["dairy", "eggs", "tree_nuts"],
    prepMinutes: 5,
    spiceLevel: 0,
    calories: 460,
    available: true,
  },
  {
    id: "se-08",
    restaurantSlug: "saffron-ember",
    name: "Smoked Kokum Spritz",
    category: "drinks",
    description: "Coastal kokum shrub, zero-proof botanical gin, rosemary smoke, tonic.",
    priceInr: 420,
    dietary: ["vegan", "gluten_free"],
    allergens: [],
    prepMinutes: 4,
    spiceLevel: 0,
    calories: 95,
    available: true,
  },
  // Toit
  {
    id: "to-01",
    restaurantSlug: "toit",
    name: "Toit Weiss (500 ml)",
    category: "drinks",
    description: "Classic unfiltered Bavarian wheat beer with subtle banana & clove notes.",
    priceInr: 480,
    dietary: ["vegan", "signature"],
    allergens: ["gluten"],
    prepMinutes: 3,
    spiceLevel: 0,
    calories: 210,
    available: true,
  },
  {
    id: "to-02",
    restaurantSlug: "toit",
    name: "Wood-Fired Meat Feast Pizza",
    category: "wood_fired",
    description: "San Marzano tomato, pepperoni, smoked chicken, fresh mozzarella, chili oil.",
    priceInr: 790,
    dietary: ["spicy", "signature"],
    allergens: ["gluten", "dairy"],
    prepMinutes: 14,
    spiceLevel: 2,
    calories: 820,
    available: true,
  },
  {
    id: "to-03",
    restaurantSlug: "toit",
    name: "Beer-Battered Crispy Mushrooms",
    category: "starters",
    description: "Golden button mushrooms with roasted garlic aioli and pickled jalapeños.",
    priceInr: 440,
    dietary: ["vegetarian"],
    allergens: ["gluten", "dairy"],
    prepMinutes: 10,
    spiceLevel: 1,
    calories: 390,
    available: true,
  },
  // The Fatty Bao
  {
    id: "fb-01",
    restaurantSlug: "the-fatty-bao",
    name: "Char Siu Pork Belly Bao",
    category: "starters",
    description: "Pillow-soft steamed bao, glazed belly, green apple kimchi, hoisin sesame.",
    priceInr: 560,
    dietary: ["signature"],
    allergens: ["gluten", "soy", "sesame"],
    prepMinutes: 9,
    spiceLevel: 1,
    calories: 440,
    available: true,
  },
  {
    id: "fb-02",
    restaurantSlug: "the-fatty-bao",
    name: "Miso Glazed Eggplant Bao",
    category: "starters",
    description: "Caramelized Japanese eggplant, pickled cucumber, crunchy scallions.",
    priceInr: 490,
    dietary: ["vegan", "signature"],
    allergens: ["gluten", "soy", "sesame"],
    prepMinutes: 9,
    spiceLevel: 0,
    calories: 320,
    available: true,
  },
  {
    id: "fb-03",
    restaurantSlug: "the-fatty-bao",
    name: "Spicy Mushroom Tantanmen Ramen",
    category: "mains",
    description: "Rich sesame-chili vegan broth, charred bok choy, crispy tofu, spring noodles.",
    priceInr: 720,
    dietary: ["vegan", "spicy", "signature"],
    allergens: ["gluten", "soy", "sesame"],
    prepMinutes: 15,
    spiceLevel: 2,
    calories: 590,
    available: true,
  },
  // Burma Burma
  {
    id: "bb-01",
    restaurantSlug: "burma-burma",
    name: "Samosa Soup",
    category: "starters",
    description: "Tangy chickpea broth poured over crisp pastry, cabbage slaw, tamarind chili.",
    priceInr: 440,
    dietary: ["vegan", "spicy", "signature"],
    allergens: ["gluten"],
    prepMinutes: 10,
    spiceLevel: 2,
    calories: 340,
    available: true,
  },
  {
    id: "bb-02",
    restaurantSlug: "burma-burma",
    name: "Oh No Khowsuey",
    category: "mains",
    description: "Silky lemongrass-coconut curry noodles with nine traditional crunchy garnishes.",
    priceInr: 760,
    dietary: ["vegan", "signature"],
    allergens: ["gluten", "peanuts"],
    prepMinutes: 14,
    spiceLevel: 1,
    calories: 620,
    available: true,
  },
  {
    id: "bb-03",
    restaurantSlug: "burma-burma",
    name: "Burmese Tea Leaf Salad",
    category: "starters",
    description: "Fermented Laphet leaves, crisp garlic chips, heirloom tomatoes, toasted seeds.",
    priceInr: 490,
    dietary: ["vegan", "gluten_free", "signature"],
    allergens: ["peanuts", "sesame"],
    prepMinutes: 8,
    spiceLevel: 1,
    calories: 280,
    available: true,
  },
  // Truffles
  {
    id: "tr-01",
    restaurantSlug: "truffles",
    name: "All-American Cheese Burger",
    category: "mains",
    description: "Chargrilled patty, double melted cheddar, house relish, crispy salted fries.",
    priceInr: 360,
    dietary: ["signature"],
    allergens: ["gluten", "dairy"],
    prepMinutes: 12,
    spiceLevel: 0,
    calories: 760,
    available: true,
  },
  {
    id: "tr-02",
    restaurantSlug: "truffles",
    name: "Ferrero Rocher Thick Shake",
    category: "drinks",
    description: "Rich hazelnut-chocolate gelato shake topped with toasted wafer crunch.",
    priceInr: 280,
    dietary: ["vegetarian", "signature"],
    allergens: ["dairy", "tree_nuts"],
    prepMinutes: 5,
    spiceLevel: 0,
    calories: 520,
    available: true,
  },
  // Glen's Bakehouse
  {
    id: "gb-01",
    restaurantSlug: "glens-bakehouse",
    name: "Classic Red Velvet Cupcake",
    category: "desserts",
    description: "Velvety cocoa sponge crowned with tangy whipped cream-cheese frosting.",
    priceInr: 180,
    dietary: ["vegetarian", "signature"],
    allergens: ["gluten", "dairy", "eggs"],
    prepMinutes: 2,
    spiceLevel: 0,
    calories: 340,
    available: true,
  },
  {
    id: "gb-02",
    restaurantSlug: "glens-bakehouse",
    name: "Burnt Basque Cheesecake Slice",
    category: "desserts",
    description: "Silky caramelized custard center with warm dark berry compote.",
    priceInr: 320,
    dietary: ["vegetarian", "gluten_free"],
    allergens: ["dairy", "eggs"],
    prepMinutes: 2,
    spiceLevel: 0,
    calories: 410,
    available: true,
  },
  // Chianti
  {
    id: "ch-01",
    restaurantSlug: "chianti",
    name: "Truffle Mushroom Tagliatelle",
    category: "mains",
    description: "Fresh egg ribbon pasta, wild porcini cream, aged Parmigiano, parsley.",
    priceInr: 920,
    dietary: ["vegetarian", "signature"],
    allergens: ["gluten", "dairy", "eggs"],
    prepMinutes: 15,
    spiceLevel: 0,
    calories: 640,
    available: true,
  },
  {
    id: "ch-02",
    restaurantSlug: "chianti",
    name: "Classic Mascarpone Tiramisu",
    category: "desserts",
    description: "Espresso-soaked savoiardi layered with whipped mascarpone and dark cocoa.",
    priceInr: 540,
    dietary: ["vegetarian", "signature"],
    allergens: ["gluten", "dairy", "eggs"],
    prepMinutes: 5,
    spiceLevel: 0,
    calories: 450,
    available: true,
  },
  // Vidyarthi Bhavan
  {
    id: "vb-01",
    restaurantSlug: "vidyarthi-bhavan",
    name: "Heritage Masala Dosa",
    category: "mains",
    description: "Thick golden crisp dosa finished with pure ghee, spiced potato palya & coconut chutney.",
    priceInr: 110,
    dietary: ["vegetarian", "gluten_free", "signature"],
    allergens: ["dairy"],
    prepMinutes: 8,
    spiceLevel: 1,
    calories: 430,
    available: true,
  },
  {
    id: "vb-02",
    restaurantSlug: "vidyarthi-bhavan",
    name: "Brass-Tumbler Filter Coffee",
    category: "drinks",
    description: "Slow-dripped Chikmagalur decoction frothed with farm milk and jaggery optional.",
    priceInr: 60,
    dietary: ["vegetarian", "gluten_free", "signature"],
    allergens: ["dairy"],
    prepMinutes: 3,
    spiceLevel: 0,
    calories: 110,
    available: true,
  },
];

const STANDARD_SLOTS = ["18:00", "18:30", "19:00", "19:30", "20:00", "20:30", "21:00", "21:30"];
const DAY_SLOTS = ["08:00", "09:00", "10:00", "12:30", "13:30", "18:00", "19:00"];

export const TABLES: RestaurantTable[] = RESTAURANTS.flatMap((venue) => {
  const slots = venue.slug === "vidyarthi-bhavan" ? DAY_SLOTS : STANDARD_SLOTS;
  return [
    { id: `${venue.slug}-p1`, restaurantSlug: venue.slug, label: "Patio 2-Top", seats: 2, zone: "patio", availableSlots: slots.slice(0, 6) },
    { id: `${venue.slug}-p2`, restaurantSlug: venue.slug, label: "Garden Booth", seats: 4, zone: "patio", availableSlots: slots.slice(1, 7) },
    { id: `${venue.slug}-d1`, restaurantSlug: venue.slug, label: "Main Dining Table", seats: 4, zone: "dining_room", availableSlots: slots },
    { id: `${venue.slug}-h1`, restaurantSlug: venue.slug, label: "Hearth / Group Table", seats: 6, zone: "hearth", availableSlots: slots.slice(2) },
    { id: `${venue.slug}-c1`, restaurantSlug: venue.slug, label: "Chef’s Counter", seats: 2, zone: "chefs_counter", availableSlots: slots.slice(1, 6) },
  ];
});

export const INITIAL_USERS: DemoUser[] = [
  {
    id: "usr-aarav",
    name: "Aarav Mehta",
    handle: "@aaravm",
    email: "aarav.mehta@example.com",
    phone: "+91 98450 11223",
    avatarInitials: "AM",
    memberTier: "DineBook Gold",
    homeCity: "Bengaluru",
    favorites: ["saffron-ember", "burma-burma", "vidyarthi-bhavan"],
    preferences: {
      dietary: ["vegetarian"],
      preferredNeighborhood: "Indiranagar",
      maxBudgetForTwoInr: 2500,
      partySize: 2,
      seatingPreference: "patio",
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
    handle: "@riyanair",
    email: "riya.nair@example.com",
    phone: "+91 99001 44556",
    avatarInitials: "RN",
    memberTier: "DineBook Insider",
    homeCity: "Mumbai",
    favorites: ["saffron-ember", "the-fatty-bao", "chianti"],
    preferences: {
      dietary: ["gluten_free"],
      preferredNeighborhood: "Indiranagar",
      maxBudgetForTwoInr: 3000,
      partySize: 2,
      seatingPreference: "chefs_counter",
    },
    privacy: {
      shareDietary: true,
      shareBudget: false,
      sharePartySize: true,
      shareNeighborhood: true,
    },
  },
];

export const INITIAL_RESERVATIONS: Reservation[] = [
  {
    id: "res-demo-1",
    confirmationCode: "TP-4821",
    restaurantSlug: "saffron-ember",
    restaurantName: "Saffron & Ember",
    userId: "usr-aarav",
    guestName: "Aarav Mehta",
    guestEmail: "aarav.mehta@example.com",
    guestPhone: "+91 98450 11223",
    partySize: 2,
    date: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    timeSlot: "19:30",
    zone: "patio",
    occasion: "Evening Dinner",
    dietaryNotes: "Vegetarian, prefer quiet corner table",
    source: "hotel_concierge_mcp",
    status: "confirmed",
    createdAt: new Date(Date.now() - 3600_000).toISOString(),
  },
  {
    id: "res-demo-2",
    confirmationCode: "TP-3194",
    restaurantSlug: "burma-burma",
    restaurantName: "Burma Burma",
    userId: "usr-aarav",
    guestName: "Aarav Mehta",
    guestEmail: "aarav.mehta@example.com",
    guestPhone: "+91 98450 11223",
    partySize: 4,
    date: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10),
    timeSlot: "20:00",
    zone: "dining_room",
    occasion: "Family Lunch",
    dietaryNotes: "No peanuts at table",
    source: "tablepass_web",
    status: "confirmed",
    createdAt: new Date(Date.now() - 7200_000).toISOString(),
  },
];

export const INITIAL_REVIEWS: GuestReview[] = [
  {
    id: "rev-1",
    restaurantSlug: "saffron-ember",
    userId: "usr-riya",
    author: "Riya Nair",
    date: "2026-12-20",
    overall: 5,
    food: 5,
    service: 5,
    ambiance: 5,
    comment: "The heated patio is peaceful even on Friday night. Charred burrata and Malabar sea bass are spotless gluten-free picks.",
    dishMentioned: "Charred Burrata & Saffron Fig",
  },
  {
    id: "rev-2",
    restaurantSlug: "saffron-ember",
    author: "Kabir Deshmukh",
    date: "2026-12-16",
    overall: 4,
    food: 5,
    service: 4,
    ambiance: 4,
    comment: "Harissa lamb shank melted right off the bone. Hearth room gets energetic after 8 PM — book the patio if you want a quiet chat.",
    dishMentioned: "Harissa Lamb Shank",
  },
  {
    id: "rev-3",
    restaurantSlug: "toit",
    author: "Siddharth Rao",
    date: "2026-12-18",
    overall: 5,
    food: 4,
    service: 4,
    ambiance: 5,
    comment: "Still the undisputed Indiranagar hangout. Toit Weiss paired with the wood-fired pizza hits every time.",
    dishMentioned: "Toit Weiss (500 ml)",
  },
  {
    id: "rev-4",
    restaurantSlug: "burma-burma",
    userId: "usr-aarav",
    author: "Aarav Mehta",
    date: "2026-12-14",
    overall: 5,
    food: 5,
    service: 5,
    ambiance: 5,
    comment: "Serene, beautifully plated, and genuinely vegan-friendly. Oh No Khowsuey is comfort in a bowl.",
    dishMentioned: "Oh No Khowsuey",
  },
  {
    id: "rev-5",
    restaurantSlug: "the-fatty-bao",
    author: "Meera Krishnan",
    date: "2026-12-12",
    overall: 4,
    food: 5,
    service: 4,
    ambiance: 4,
    comment: "The miso eggplant bao and tantanmen ramen keep pulling us back every month. Great rooftop breeze.",
    dishMentioned: "Spicy Mushroom Tantanmen Ramen",
  },
  {
    id: "rev-6",
    restaurantSlug: "vidyarthi-bhavan",
    author: "Raghavendra K.",
    date: "2026-12-10",
    overall: 5,
    food: 5,
    service: 4,
    ambiance: 5,
    comment: "Pure Bengaluru nostalgia. Arrive early for the crispest ghee masala dosa and brass-tumbler filter coffee.",
    dishMentioned: "Heritage Masala Dosa",
  },
];
