import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createChatStore } from "./chat-store.js";
import {
  INITIAL_RESERVATIONS,
  INITIAL_REVIEWS,
  INITIAL_USERS,
  MENU_ITEMS,
  PLATFORM_PROFILE,
  RESTAURANTS,
  TABLES,
  type DemoUser,
  type DietaryTag,
  type GuestReview,
  type MenuCategory,
  type Reservation,
  type RestaurantVenue,
  type SeatingZone,
} from "./data.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
function loadLocalEnv(): void {
  const envPath = path.resolve(__dirname, "../.env");
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}
loadLocalEnv();

const PORT = Number(process.env.RESTAURANT_PORT ?? 6101);
const HOST = process.env.RESTAURANT_HOST ?? "0.0.0.0";
const PUBLIC_ORIGIN = (process.env.RESTAURANT_PUBLIC_ORIGIN ?? `http://localhost:${PORT}`).replace(/\/+$/, "");
const AGENTMESH_RUNTIME_URL = (process.env.AGENTMESH_RUNTIME_URL ?? "http://127.0.0.1:4100").replace(/\/+$/, "");
const AGENTMESH_NETWORK_SLUG = process.env.AGENTMESH_NETWORK_SLUG?.trim() || "saffron-concierge";

const WWAW_SPEC_PROFILE = "worldwide-agentic-web-mvp-0.3";
const NETWORK_SLUG = "saffron-concierge";
const NETWORK_VERSION = "1.0.0";

const reservations: Reservation[] = structuredClone(INITIAL_RESERVATIONS);
const reviews: GuestReview[] = structuredClone(INITIAL_REVIEWS);
const users: DemoUser[] = structuredClone(INITIAL_USERS);
const chatStore = createChatStore("tablepass");

function sha256(content: string): string {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

function setCors(res: http.ServerResponse): void {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-AgentMesh-Key");
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  setCors(res);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload, null, 2));
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > 256 * 1024) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw) as Record<string, unknown>);
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function computeReviewSummary(slug?: string) {
  const list = slug ? reviews.filter((r) => r.restaurantSlug === slug) : reviews;
  if (list.length === 0) {
    return { count: 0, overall: 0, food: 0, service: 0, ambiance: 0 };
  }
  const avg = (fn: (r: GuestReview) => number) =>
    Number((list.reduce((sum, r) => sum + fn(r), 0) / list.length).toFixed(1));
  return {
    count: list.length,
    overall: avg((r) => r.overall),
    food: avg((r) => r.food),
    service: avg((r) => r.service),
    ambiance: avg((r) => r.ambiance),
  };
}

function buildVenueNetwork(venue: RestaurantVenue) {
  const venueMenu = MENU_ITEMS.filter((m) => m.restaurantSlug === venue.slug);
  const summary = computeReviewSummary(venue.slug);
  const menuText =
    venueMenu.length > 0
      ? venueMenu
          .map(
            (m) =>
              `- ${m.name} (₹${m.priceInr}, ${m.dietary.join("/") || "standard"}, allergens: ${m.allergens.join(",") || "none"}): ${m.description}`,
          )
          .join("\n")
      : `Signature cuisines: ${venue.cuisines.join(", ")}. Approx ₹${venue.costForTwoInr} for two.`;

  const peers = RESTAURANTS.filter((r) => r.wwawConnected && r.slug !== venue.slug && r.peerAlias).map(
    (r) => `peer:${r.peerAlias}`,
  );

  return {
    max_steps: 14,
    max_iterations: 8,
    max_execution_seconds: 60,
    max_attempts: 2,
    metadata: {
      name: venue.slug === "saffron-ember" ? NETWORK_SLUG : `${venue.slug}-concierge`,
      title: `${venue.name} Dining Concierge`,
      description: `${venue.tagline} in ${venue.neighborhood}, Bengaluru. Coordinates menu, allergen, seating, and peer restaurant overflow via WWAW.`,
      version: NETWORK_VERSION,
      tags: ["restaurant", "dining", "bengaluru", venue.neighborhood.toLowerCase()],
    },
    llm_config: {
      tier: "caller_default",
      temperature: 0.25,
      max_tokens: 1500,
    },
    tools: [
      {
        name: "host_stand",
        instructions:
          `You are the AI dining concierge for ${venue.name} (${venue.address}) on DineBook. ` +
          `Noise level: ${venue.noiseLevel}. Approx ₹${venue.costForTwoInr} for two. Rating: ${venue.rating}/5 (${venue.votes} votes). ` +
          `Route dish/dietary/allergen questions to menu_guide, seating/booking questions to reservation_desk, review/vibe questions to review_analyst. ` +
          `If this venue cannot meet a guest's dietary restriction, budget, or time preference, consult connected DineBook peers (${peers.join(", ")}) for alternatives.`,
        command: "Greet warmly, route to specialists, recommend real dishes with INR prices, and suggest peer venues if needed.",
        function: {
          description: `Front-desk AI host for ${venue.name}.`,
          parameters: {
            type: "object",
            properties: {
              query: { type: "string" },
              party_size: { type: "integer" },
              dietary: { type: "string" },
            },
            required: ["query"],
          },
        },
        tools: ["menu_guide", "reservation_desk", "review_analyst", "mcp:tablepass", ...peers],
      },
      {
        name: "menu_guide",
        instructions: `Recommend dishes strictly from this live menu for ${venue.name}:\n${menuText}\nAllergen policy: ${venue.policies.allergens}`,
        command: "Suggest balanced pairings and flag allergens explicitly.",
        function: {
          description: "Answers menu, dietary, allergen, and wine pairing questions.",
          parameters: { type: "object", properties: { task: { type: "string" } }, required: ["task"] },
        },
        tools: [],
      },
      {
        name: "reservation_desk",
        instructions:
          `Manage bookings for ${venue.name}. Zones: patio, dining_room, hearth, chefs_counter. ` +
          `Cancellation: ${venue.policies.cancellation} Large parties: ${venue.policies.largeParties} ` +
          `Confirmed writes go through POST ${PUBLIC_ORIGIN}/mcp (create_reservation) with writeConfirmed=true and idempotencyKey.`,
        command: "Recommend best seating zones and time slots.",
        function: {
          description: "Checks seating availability, zones, and booking rules.",
          parameters: { type: "object", properties: { task: { type: "string" } }, required: ["task"] },
        },
        tools: [],
      },
      {
        name: "review_analyst",
        instructions: `Summarize diner feedback for ${venue.name}. Platform rating ${venue.rating}/5 (${venue.votes} votes). Live verified reviews: ${summary.count} (${summary.overall}/5 overall, food ${summary.food}, service ${summary.service}, ambiance ${summary.ambiance}). Noise level: ${venue.noiseLevel}.`,
        command: "Summarize honest guest sentiment, standout dishes, and ambiance.",
        function: {
          description: "Synthesizes diner review scores and noise/ambiance feedback.",
          parameters: { type: "object", properties: { task: { type: "string" } }, required: ["task"] },
        },
        tools: [],
      },
    ],
  };
}

const flagshipVenue = RESTAURANTS.find((r) => r.slug === "saffron-ember")!;
const resolvedNetwork = buildVenueNetwork(flagshipVenue);
const resolvedNetworkJson = JSON.stringify(resolvedNetwork, null, 2);
const networkChecksum = sha256(resolvedNetworkJson);

function buildLinksManifest(slug: string) {
  const networkName = slug === "saffron-ember" ? NETWORK_SLUG : `${slug}-concierge`;
  const peers: Record<string, { manifest_url: string; network_name: string; description: string; requires_consent: boolean }> = {};
  for (const r of RESTAURANTS) {
    if (!r.wwawConnected || r.slug === slug || !r.peerAlias) continue;
    peers[r.peerAlias] = {
      manifest_url:
        r.slug === "saffron-ember"
          ? `${PUBLIC_ORIGIN}/.well-known/agent-manifest.json`
          : `${PUBLIC_ORIGIN}/.well-known/venues/${r.slug}/agent-manifest.json`,
      network_name: r.slug === "saffron-ember" ? NETWORK_SLUG : `${r.slug}-concierge`,
      description: `${r.name} (${r.neighborhood}) — ${r.cuisines.join(", ")} · ₹${r.costForTwoInr} for two.`,
      requires_consent: true,
    };
  }
  return {
    spec_profile: WWAW_SPEC_PROFILE,
    network: networkName,
    peers,
    mcp_servers: {
      tablepass: {
        url: `${PUBLIC_ORIGIN}/mcp`,
        description: "Live DineBook Bengaluru restaurant directory, menus, availability, and reviews.",
        allowed_tools: ["search_restaurants", "search_menu", "check_table_availability", "get_review_summary"],
        allow_writes: false,
      },
    },
  };
}

function buildManifest(venue: RestaurantVenue, isFlagship = false) {
  const net = isFlagship ? resolvedNetwork : buildVenueNetwork(venue);
  const netJson = isFlagship ? resolvedNetworkJson : JSON.stringify(net, null, 2);
  const checksum = isFlagship ? networkChecksum : sha256(netJson);
  const slug = isFlagship ? NETWORK_SLUG : `${venue.slug}-concierge`;
  const basePath = isFlagship
    ? `${PUBLIC_ORIGIN}/networks/${NETWORK_SLUG}/${NETWORK_VERSION}`
    : `${PUBLIC_ORIGIN}/networks/${slug}/${NETWORK_VERSION}`;

  return {
    manifest: {
      spec_profile: WWAW_SPEC_PROFILE,
      site: {
        name: isFlagship ? `${PLATFORM_PROFILE.brand} · ${venue.name}` : venue.name,
        origin: PUBLIC_ORIGIN,
        description: `${venue.tagline} — ${venue.neighborhood}, Bengaluru.`,
      },
      generated_at: new Date().toISOString(),
      policies: {
        caller_controls_router: true,
        cross_origin_requires_consent: true,
        private_context_stripped: true,
      },
      allowed_peers: RESTAURANTS.filter((r) => r.wwawConnected && r.slug !== venue.slug).map((r) =>
        r.slug === "saffron-ember"
          ? `${PUBLIC_ORIGIN}/.well-known/agent-manifest.json`
          : `${PUBLIC_ORIGIN}/.well-known/venues/${r.slug}/agent-manifest.json`,
      ),
      networks: [
        {
          name: slug,
          slug,
          version: NETWORK_VERSION,
          front_agent: "host_stand",
          description: net.metadata.description,
          network_url: `${basePath}/network.json`,
          links_url: `${basePath}/links.json`,
          capabilities: ["host_stand", "menu_guide", "reservation_desk", "review_analyst"],
          execution_modes: ["browser_local"],
          tags: net.metadata.tags,
          checksum_sha256: checksum,
        },
      ],
    },
    netJson,
    checksum,
    links: buildLinksManifest(venue.slug),
  };
}

const MCP_TOOLS = [
  {
    name: "search_restaurants",
    description: "Search DineBook Bengaluru restaurants by cuisine, neighborhood, dietary options, max cost for two (INR), or WWAW status.",
    isWriteOperation: false,
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string" },
        neighborhood: { type: "string" },
        cuisine: { type: "string" },
        dietary: { type: "string", enum: ["all", "vegan", "vegetarian", "gluten_free", "spicy", "signature"] },
        maxCostForTwoInr: { type: "number" },
        wwawOnly: { type: "boolean" },
      },
    },
  },
  {
    name: "search_menu",
    description: "Search menu items across DineBook or a specific restaurant slug by keyword, category, dietary tag, max price (INR), or excluded allergen.",
    isWriteOperation: false,
    inputSchema: {
      type: "object",
      properties: {
        restaurantSlug: { type: "string" },
        q: { type: "string" },
        category: { type: "string", enum: ["all", "starters", "mains", "wood_fired", "desserts", "drinks"] },
        dietary: { type: "string", enum: ["all", "vegan", "vegetarian", "gluten_free", "spicy", "signature"] },
        maxPriceInr: { type: "number" },
        maxPrice: { type: "number" },
        excludeAllergen: { type: "string" },
      },
    },
  },
  {
    name: "check_table_availability",
    description: "Check seating zones and time slots matching party size, zone, and restaurant slug.",
    isWriteOperation: false,
    inputSchema: {
      type: "object",
      properties: {
        restaurantSlug: { type: "string" },
        partySize: { type: "integer", minimum: 1, maximum: 12 },
        zone: { type: "string", enum: ["all", "patio", "hearth", "dining_room", "chefs_counter"] },
        timeSlot: { type: "string" },
      },
    },
  },
  {
    name: "get_review_summary",
    description: "Get multi-aspect guest review averages (food, service, ambiance) for a restaurant or Saffron & Ember.",
    isWriteOperation: false,
    inputSchema: {
      type: "object",
      properties: { restaurantSlug: { type: "string" } },
    },
  },
  {
    name: "create_reservation",
    description: "Create a confirmed table reservation (write operation — requires explicit user confirmation & idempotency key).",
    isWriteOperation: true,
    inputSchema: {
      type: "object",
      required: ["guestName", "partySize", "date", "timeSlot", "zone"],
      properties: {
        restaurantSlug: { type: "string" },
        guestName: { type: "string" },
        partySize: { type: "integer", minimum: 1, maximum: 12 },
        date: { type: "string" },
        timeSlot: { type: "string" },
        zone: { type: "string", enum: ["patio", "hearth", "dining_room", "chefs_counter"] },
        dietaryNotes: { type: "string" },
        occasion: { type: "string" },
        source: { type: "string", enum: ["tablepass_web", "hotel_concierge_mcp", "ai_agent"] },
        writeConfirmed: { type: "boolean" },
        idempotencyKey: { type: "string" },
      },
    },
  },
];

function createReservationRecord(input: {
  restaurantSlug?: string;
  userId?: string;
  guestName: string;
  guestEmail?: string;
  guestPhone?: string;
  partySize: number;
  date: string;
  timeSlot: string;
  zone: SeatingZone;
  occasion?: string;
  dietaryNotes?: string;
  source?: Reservation["source"];
  idempotencyKey?: string;
}): { reservation: Reservation; duplicate: boolean } {
  if (input.idempotencyKey) {
    const existing = reservations.find((r) => r.idempotencyKey === input.idempotencyKey);
    if (existing) return { reservation: existing, duplicate: true };
  }
  const venue =
    RESTAURANTS.find((r) => r.slug === input.restaurantSlug) ?? flagshipVenue;
  const created: Reservation = {
    id: crypto.randomUUID(),
    confirmationCode: `TP-${Math.floor(1000 + Math.random() * 8999)}`,
    restaurantSlug: venue.slug,
    restaurantName: venue.name,
    userId: input.userId || "usr-aarav",
    guestName: input.guestName,
    guestEmail: input.guestEmail || "",
    guestPhone: input.guestPhone || "",
    partySize: Math.max(1, Math.min(12, Math.round(input.partySize))),
    date: input.date,
    timeSlot: input.timeSlot,
    zone: input.zone,
    occasion: input.occasion || "Casual Dining",
    dietaryNotes: input.dietaryNotes || "",
    source: input.source || "tablepass_web",
    status: "confirmed",
    idempotencyKey: input.idempotencyKey,
    createdAt: new Date().toISOString(),
  };
  reservations.unshift(created);
  return { reservation: created, duplicate: false };
}

function buildCatalogSnapshot(venueSlug?: string): string {
  const venueLines = RESTAURANTS.map(
    (r) =>
      `- ${r.name} [slug:${r.slug}] (${r.neighborhood}, ${r.cuisines.join("/")}, ₹${r.costForTwoInr} for 2, ${r.rating}★, ${r.votes} votes, noise: ${r.noiseLevel}, WWAW: ${r.wwawConnected ? "yes" : "no"})`,
  ).join("\n");

  const focusMenu = venueSlug
    ? MENU_ITEMS.filter((m) => m.restaurantSlug === venueSlug)
    : MENU_ITEMS.filter((m) => m.dietary.includes("signature") || m.restaurantSlug === "saffron-ember").slice(0, 16);

  const menuLines = focusMenu
    .map(
      (m) =>
        `  * ${m.restaurantSlug} — ${m.name} (₹${m.priceInr}, ${m.dietary.join(",") || "standard"}, allergens: ${m.allergens.join(",") || "none"})`,
    )
    .join("\n");

  return `LIVE TABLEPASS CATALOG (${RESTAURANTS.length} Bengaluru venues, INR ₹):\n${venueLines}\n\nMENU SNAPSHOT:\n${menuLines}`;
}

function matchVenueCards(text: string) {
  const lower = text.toLowerCase();
  return RESTAURANTS.filter((r) => lower.includes(r.name.toLowerCase()) || lower.includes(r.slug)).map((r) => ({
    slug: r.slug,
    name: r.name,
    neighborhood: r.neighborhood,
    rating: r.rating,
    costForTwoInr: r.costForTwoInr,
    image: r.image,
    wwawConnected: r.wwawConnected,
    cuisines: r.cuisines,
  }));
}

function filterRestaurants(params: URLSearchParams | Record<string, unknown>) {
  const get = (k: string): string =>
    params instanceof URLSearchParams ? (params.get(k) ?? "") : String(params[k] ?? "");
  const q = get("q").trim().toLowerCase();
  const neighborhood = get("neighborhood").trim().toLowerCase();
  const cuisine = get("cuisine").trim().toLowerCase();
  const dietaryRaw = get("dietary").trim().toLowerCase().replace(/-/g, "_");
  const priceBand = Number(get("priceBand") || 0);
  const maxCost = Number(get("maxCost") || get("maxCostForTwoInr") || 0);
  const minRating = Number(get("minRating") || 0);
  const collection = get("collection").trim().toLowerCase();
  const wwawOnly = get("wwawOnly") === "true" || get("wwawOnly") === "1";
  const sort = get("sort") || "featured";

  let items = RESTAURANTS.filter((r) => {
    if (neighborhood && neighborhood !== "all" && r.neighborhood.toLowerCase() !== neighborhood) return false;
    if (cuisine && cuisine !== "all" && !r.cuisines.some((c) => c.toLowerCase().includes(cuisine))) return false;
    if (collection && collection !== "all" && !r.collections.some((c) => c.toLowerCase() === collection)) return false;
    if (priceBand > 0 && r.priceBand !== priceBand) return false;
    if (maxCost > 0 && r.costForTwoInr > maxCost) return false;
    if (minRating > 0 && r.rating < minRating) return false;
    if (wwawOnly && !r.wwawConnected) return false;
    if (dietaryRaw && dietaryRaw !== "all") {
      const hasMenuTag = MENU_ITEMS.some(
        (m) => m.restaurantSlug === r.slug && m.dietary.includes(dietaryRaw as DietaryTag),
      );
      if (!hasMenuTag) return false;
    }
    if (q) {
      const hay = `${r.name} ${r.tagline} ${r.neighborhood} ${r.cuisines.join(" ")} ${r.highlights.join(" ")} ${r.summary}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  switch (sort) {
    case "rating":
      items = [...items].sort((a, b) => b.rating - a.rating || b.votes - a.votes);
      break;
    case "votes":
      items = [...items].sort((a, b) => b.votes - a.votes);
      break;
    case "price_asc":
      items = [...items].sort((a, b) => a.costForTwoInr - b.costForTwoInr);
      break;
    case "price_desc":
      items = [...items].sort((a, b) => b.costForTwoInr - a.costForTwoInr);
      break;
    case "partner":
      items = [...items].sort((a, b) => Number(b.wwawConnected) - Number(a.wwawConnected) || b.rating - a.rating);
      break;
    default:
      items = [...items].sort((a, b) => Number(b.featured) - Number(a.featured) || b.rating - a.rating);
      break;
  }

  return items;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? `127.0.0.1:${PORT}`}`);
  const method = (req.method ?? "GET").toUpperCase();

  if (method === "OPTIONS") {
    setCors(res);
    res.statusCode = 204;
    res.end();
    return;
  }

  try {
    // -------------------------------------------------------------------------
    // WWAW MVP 0.3 Flagship & Per-Venue Manifests
    // -------------------------------------------------------------------------
    if (method === "GET" && url.pathname === "/.well-known/agent-manifest.json") {
      return sendJson(res, 200, buildManifest(flagshipVenue, true).manifest);
    }

    const perVenueManifestMatch = /^\/\.well-known\/venues\/([^/]+)\/agent-manifest\.json$/.exec(url.pathname);
    if (method === "GET" && perVenueManifestMatch) {
      const slug = decodeURIComponent(perVenueManifestMatch[1]!);
      const venue = RESTAURANTS.find((r) => r.slug === slug && r.wwawConnected);
      if (!venue) return sendJson(res, 404, { error: "VENUE_MANIFEST_NOT_FOUND" });
      return sendJson(res, 200, buildManifest(venue, false).manifest);
    }

    const netMatch = /^\/networks\/([^/]+)\/(?:1\.0\.0|latest)\/(network\.json|links\.json)$/.exec(url.pathname);
    if (method === "GET" && netMatch) {
      const netSlug = decodeURIComponent(netMatch[1]!);
      const file = netMatch[2]!;
      const isFlagship = netSlug === NETWORK_SLUG;
      const venue = isFlagship
        ? flagshipVenue
        : RESTAURANTS.find((r) => `${r.slug}-concierge` === netSlug && r.wwawConnected);
      if (!venue) return sendJson(res, 404, { error: "NETWORK_NOT_FOUND" });
      const bundle = buildManifest(venue, isFlagship);
      if (file === "links.json") return sendJson(res, 200, bundle.links);
      setCors(res);
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=300");
      res.setHeader("ETag", `"${bundle.checksum}"`);
      res.end(bundle.netJson);
      return;
    }

    // -------------------------------------------------------------------------
    // MCP JSON-RPC Server
    // -------------------------------------------------------------------------
    if (method === "GET" && url.pathname === "/mcp") {
      return sendJson(res, 200, {
        service: "tablepass-mcp",
        protocol: "mcp-jsonrpc-2.0",
        endpoint: `${PUBLIC_ORIGIN}/mcp`,
        note: "MCP JSON-RPC expects POST /mcp with method='tools/list' or method='tools/call'.",
        example: { jsonrpc: "2.0", id: 1, method: "tools/list" },
        tools: MCP_TOOLS,
      });
    }

    if (method === "POST" && url.pathname === "/mcp") {
      const body = await readJsonBody(req);
      const id = body.id ?? 1;
      const rpcMethod = String(body.method ?? "");
      const params = (body.params ?? {}) as Record<string, unknown>;

      if (rpcMethod === "tools/list") {
        return sendJson(res, 200, { jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } });
      }
      if (rpcMethod === "tools/call") {
        const name = String(params.name ?? "");
        const args = (params.arguments ?? {}) as Record<string, unknown>;

        if (name === "search_restaurants") {
          const items = filterRestaurants(args).map((r) => ({
            slug: r.slug,
            name: r.name,
            neighborhood: r.neighborhood,
            cuisines: r.cuisines,
            rating: r.rating,
            votes: r.votes,
            costForTwoInr: r.costForTwoInr,
            noiseLevel: r.noiseLevel,
            highlights: r.highlights.slice(0, 4),
            wwawConnected: r.wwawConnected,
          }));
          return sendJson(res, 200, {
            jsonrpc: "2.0",
            id,
            result: { content: [{ type: "text", text: JSON.stringify({ count: items.length, restaurants: items }) }] },
          });
        }

        if (name === "search_menu") {
          const slug = typeof args.restaurantSlug === "string" ? args.restaurantSlug : undefined;
          const q = typeof args.q === "string" ? args.q.trim().toLowerCase() : "";
          const category = typeof args.category === "string" ? args.category : "all";
          const dietaryRaw = typeof args.dietary === "string" ? args.dietary.trim().toLowerCase().replace(/-/g, "_") : "all";
          const maxPriceInr =
            typeof args.maxPriceInr === "number"
              ? args.maxPriceInr
              : typeof args.maxPrice === "number"
                ? args.maxPrice * PLATFORM_PROFILE.inrPerUsd
                : Infinity;
          const exclude = typeof args.excludeAllergen === "string" ? args.excludeAllergen.toLowerCase() : "";

          const items = MENU_ITEMS.filter((m) => {
            if (slug && m.restaurantSlug !== slug) return false;
            if (category !== "all" && m.category !== category) return false;
            if (dietaryRaw !== "all" && !m.dietary.includes(dietaryRaw as DietaryTag)) return false;
            if (m.priceInr > maxPriceInr) return false;
            if (exclude && m.allergens.some((a) => a.toLowerCase().includes(exclude))) return false;
            if (q && !`${m.name} ${m.description} ${m.dietary.join(" ")}`.toLowerCase().includes(q)) return false;
            return true;
          })
            .slice(0, 12)
            .map((m) => ({
              restaurantSlug: m.restaurantSlug,
              name: m.name,
              priceInr: m.priceInr,
              dietary: m.dietary,
              allergens: m.allergens,
              ...(m.pairing ? { pairing: m.pairing } : {}),
            }));

          return sendJson(res, 200, {
            jsonrpc: "2.0",
            id,
            result: { content: [{ type: "text", text: JSON.stringify({ count: items.length, items }) }] },
          });
        }

        if (name === "check_table_availability") {
          const slug = typeof args.restaurantSlug === "string" ? args.restaurantSlug : "saffron-ember";
          const partySize = Number(args.partySize ?? 2);
          const zone = typeof args.zone === "string" ? args.zone : "all";
          const timeSlot = typeof args.timeSlot === "string" ? args.timeSlot : "";
          const matching = TABLES.filter((t) => {
            if (t.restaurantSlug !== slug) return false;
            if (t.seats < partySize) return false;
            if (zone !== "all" && t.zone !== zone) return false;
            if (timeSlot && !t.availableSlots.includes(timeSlot)) return false;
            return true;
          });
          return sendJson(res, 200, {
            jsonrpc: "2.0",
            id,
            result: { content: [{ type: "text", text: JSON.stringify({ restaurantSlug: slug, tables: matching }, null, 2) }] },
          });
        }

        if (name === "get_review_summary") {
          const slug = typeof args.restaurantSlug === "string" ? args.restaurantSlug : undefined;
          const summary = computeReviewSummary(slug);
          return sendJson(res, 200, {
            jsonrpc: "2.0",
            id,
            result: { content: [{ type: "text", text: JSON.stringify({ ...summary, highlights: reviews.filter((r) => !slug || r.restaurantSlug === slug).slice(0, 3) }, null, 2) }] },
          });
        }

        if (name === "create_reservation") {
          if (args.writeConfirmed !== true) {
            return sendJson(res, 422, {
              jsonrpc: "2.0",
              id,
              error: { code: -32001, message: "Explicit user write confirmation (writeConfirmed=true) is required." },
            });
          }
          const guestName = typeof args.guestName === "string" ? args.guestName.trim() : "";
          if (!guestName) {
            return sendJson(res, 400, {
              jsonrpc: "2.0",
              id,
              error: { code: -32602, message: "guestName is required." },
            });
          }
          const { reservation, duplicate } = createReservationRecord({
            restaurantSlug: typeof args.restaurantSlug === "string" ? args.restaurantSlug : "saffron-ember",
            guestName,
            partySize: Number(args.partySize ?? 2),
            date: String(args.date ?? new Date().toISOString().slice(0, 10)),
            timeSlot: String(args.timeSlot ?? "19:30"),
            zone: String(args.zone ?? "patio") as SeatingZone,
            dietaryNotes: typeof args.dietaryNotes === "string" ? args.dietaryNotes : "",
            occasion: typeof args.occasion === "string" ? args.occasion : "Partner Booking",
            source: (typeof args.source === "string" ? args.source : "hotel_concierge_mcp") as Reservation["source"],
            idempotencyKey: typeof args.idempotencyKey === "string" ? args.idempotencyKey : undefined,
          });
          return sendJson(res, 200, {
            jsonrpc: "2.0",
            id,
            result: { content: [{ type: "text", text: JSON.stringify({ reservation, duplicate }, null, 2) }] },
          });
        }

        return sendJson(res, 404, {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Unknown MCP tool: ${name}` },
        });
      }
      return sendJson(res, 400, { jsonrpc: "2.0", id, error: { code: -32601, message: "Unsupported method" } });
    }

    // -------------------------------------------------------------------------
    // REST API: Profile, Restaurants, Menu, Tables, Bookings, Reviews
    // -------------------------------------------------------------------------
    if (method === "GET" && url.pathname === "/api/health") {
      return sendJson(res, 200, {
        service: "tablepass-restaurant-registry",
        status: "ok",
        wwawProfile: WWAW_SPEC_PROFILE,
        restaurantCount: RESTAURANTS.length,
        manifestUrl: `${PUBLIC_ORIGIN}/.well-known/agent-manifest.json`,
        agentmeshConfigured: Boolean(process.env.AGENTMESH_API_KEY?.trim()),
      });
    }

    if (method === "GET" && url.pathname === "/api/profile") {
      return sendJson(res, 200, {
        platform: PLATFORM_PROFILE,
        flagship: flagshipVenue,
        neighborhoods: [...new Set(RESTAURANTS.map((r) => r.neighborhood))],
        cuisines: [...new Set(RESTAURANTS.flatMap((r) => r.cuisines))],
        collections: [...new Set(RESTAURANTS.flatMap((r) => r.collections))],
        wwaw: {
          manifestUrl: `${PUBLIC_ORIGIN}/.well-known/agent-manifest.json`,
          networkUrl: `${PUBLIC_ORIGIN}/networks/${NETWORK_SLUG}/${NETWORK_VERSION}/network.json`,
          linksUrl: `${PUBLIC_ORIGIN}/networks/${NETWORK_SLUG}/${NETWORK_VERSION}/links.json`,
          mcpUrl: `${PUBLIC_ORIGIN}/mcp`,
          slug: NETWORK_SLUG,
          version: NETWORK_VERSION,
          checksumSha256: networkChecksum,
          connectedPeers: RESTAURANTS.filter((r) => r.wwawConnected).map((r) => ({
            slug: r.slug,
            name: r.name,
            manifestUrl:
              r.slug === "saffron-ember"
                ? `${PUBLIC_ORIGIN}/.well-known/agent-manifest.json`
                : `${PUBLIC_ORIGIN}/.well-known/venues/${r.slug}/agent-manifest.json`,
          })),
        },
      });
    }

    if (method === "GET" && url.pathname === "/api/restaurants") {
      const items = filterRestaurants(url.searchParams).map((r) => ({
        ...r,
        openSlotsToday: TABLES.find((t) => t.restaurantSlug === r.slug && t.zone === "dining_room")?.availableSlots.slice(0, 4) ?? [],
      }));
      return sendJson(res, 200, { count: items.length, restaurants: items });
    }

    const detailMatch = /^\/api\/restaurants\/([^/]+)$/.exec(url.pathname);
    if (method === "GET" && detailMatch) {
      const slug = decodeURIComponent(detailMatch[1]!);
      const venue = RESTAURANTS.find((r) => r.slug === slug);
      if (!venue) return sendJson(res, 404, { error: "Restaurant not found." });
      return sendJson(res, 200, {
        restaurant: venue,
        menu: MENU_ITEMS.filter((m) => m.restaurantSlug === slug),
        tables: TABLES.filter((t) => t.restaurantSlug === slug),
        reviews: reviews.filter((r) => r.restaurantSlug === slug),
        reviewSummary: computeReviewSummary(slug),
      });
    }

    if (method === "GET" && url.pathname === "/api/menu") {
      const slug = url.searchParams.get("restaurantSlug") ?? "";
      const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
      const category = (url.searchParams.get("category") ?? "all") as MenuCategory | "all";
      const dietary = (url.searchParams.get("dietary") ?? "all").replace(/-/g, "_") as DietaryTag | "all";
      const items = MENU_ITEMS.filter((m) => {
        if (slug && m.restaurantSlug !== slug) return false;
        if (category !== "all" && m.category !== category) return false;
        if (dietary !== "all" && !m.dietary.includes(dietary)) return false;
        if (q && !`${m.name} ${m.description} ${m.dietary.join(" ")}`.toLowerCase().includes(q)) return false;
        return true;
      });
      return sendJson(res, 200, { items });
    }

    if (method === "GET" && url.pathname === "/api/tables") {
      const slug = url.searchParams.get("restaurantSlug") ?? "";
      const items = slug ? TABLES.filter((t) => t.restaurantSlug === slug) : TABLES;
      return sendJson(res, 200, { tables: items });
    }

    if (method === "GET" && url.pathname === "/api/reservations") {
      const userId = url.searchParams.get("userId") ?? "";
      const list = userId ? reservations.filter((r) => r.userId === userId) : reservations;
      return sendJson(res, 200, { reservations: list });
    }

    if (method === "POST" && url.pathname === "/api/reservations") {
      const body = await readJsonBody(req);
      const guestName = typeof body.guestName === "string" ? body.guestName.trim() : "";
      if (!guestName) return sendJson(res, 400, { error: "Guest name is required." });
      const { reservation, duplicate } = createReservationRecord({
        restaurantSlug: typeof body.restaurantSlug === "string" ? body.restaurantSlug : "saffron-ember",
        userId: typeof body.userId === "string" ? body.userId : "usr-aarav",
        guestName,
        guestEmail: typeof body.guestEmail === "string" ? body.guestEmail : "",
        guestPhone: typeof body.guestPhone === "string" ? body.guestPhone : "",
        partySize: Number(body.partySize ?? 2),
        date: typeof body.date === "string" && body.date ? body.date : new Date().toISOString().slice(0, 10),
        timeSlot: typeof body.timeSlot === "string" && body.timeSlot ? body.timeSlot : "19:30",
        zone: (typeof body.zone === "string" ? body.zone : "patio") as SeatingZone,
        occasion: typeof body.occasion === "string" ? body.occasion : "Evening Dinner",
        dietaryNotes: typeof body.dietaryNotes === "string" ? body.dietaryNotes : "",
        source: "tablepass_web",
        idempotencyKey: typeof body.idempotencyKey === "string" ? body.idempotencyKey : undefined,
      });
      return sendJson(res, duplicate ? 200 : 201, { reservation, duplicate });
    }

    const cancelMatch = /^\/api\/reservations\/([^/]+)$/.exec(url.pathname);
    if (method === "DELETE" && cancelMatch) {
      const id = decodeURIComponent(cancelMatch[1]!);
      const found = reservations.find((r) => r.id === id);
      if (!found) return sendJson(res, 404, { error: "Reservation not found." });
      found.status = "canceled";
      return sendJson(res, 200, { reservation: found });
    }

    if (method === "GET" && url.pathname === "/api/reviews") {
      const slug = url.searchParams.get("restaurantSlug") ?? undefined;
      const userId = url.searchParams.get("userId") ?? undefined;
      let list = reviews;
      if (slug) list = list.filter((r) => r.restaurantSlug === slug);
      if (userId) list = list.filter((r) => r.userId === userId);
      return sendJson(res, 200, { reviews: list, summary: computeReviewSummary(slug) });
    }

    if (method === "POST" && url.pathname === "/api/reviews") {
      const body = await readJsonBody(req);
      const author = typeof body.author === "string" ? body.author.trim() : "";
      const comment = typeof body.comment === "string" ? body.comment.trim() : "";
      if (!author || !comment) return sendJson(res, 400, { error: "Author and comment are required." });
      const overall = Math.max(1, Math.min(5, Math.round(Number(body.overall ?? 5))));
      const created: GuestReview = {
        id: crypto.randomUUID(),
        restaurantSlug: typeof body.restaurantSlug === "string" ? body.restaurantSlug : "saffron-ember",
        userId: typeof body.userId === "string" ? body.userId : undefined,
        author,
        date: new Date().toISOString().slice(0, 10),
        overall,
        food: Math.max(1, Math.min(5, Math.round(Number(body.food ?? overall)))),
        service: Math.max(1, Math.min(5, Math.round(Number(body.service ?? overall)))),
        ambiance: Math.max(1, Math.min(5, Math.round(Number(body.ambiance ?? overall)))),
        comment,
        dishMentioned: typeof body.dishMentioned === "string" ? body.dishMentioned.trim() : "Chef’s Selection",
      };
      reviews.unshift(created);
      return sendJson(res, 201, { review: created, summary: computeReviewSummary(created.restaurantSlug) });
    }

    // -------------------------------------------------------------------------
    // Demo Users / Profiles / Favorites / Privacy Preferences
    // -------------------------------------------------------------------------
    if (method === "GET" && url.pathname === "/api/users") {
      return sendJson(res, 200, { users });
    }

    const userMatch = /^\/api\/users\/([^/]+)$/.exec(url.pathname);
    if (userMatch && method === "GET") {
      const user = users.find((u) => u.id === decodeURIComponent(userMatch[1]!));
      if (!user) return sendJson(res, 404, { error: "User not found." });
      return sendJson(res, 200, { user });
    }

    if (userMatch && method === "PATCH") {
      const user = users.find((u) => u.id === decodeURIComponent(userMatch[1]!));
      if (!user) return sendJson(res, 404, { error: "User not found." });
      const body = await readJsonBody(req);
      if (body.preferences && typeof body.preferences === "object") {
        user.preferences = { ...user.preferences, ...(body.preferences as Partial<DemoUser["preferences"]>) };
      }
      if (body.privacy && typeof body.privacy === "object") {
        user.privacy = { ...user.privacy, ...(body.privacy as Partial<DemoUser["privacy"]>) };
      }
      return sendJson(res, 200, { user });
    }

    const favMatch = /^\/api\/users\/([^/]+)\/favorites\/toggle$/.exec(url.pathname);
    if (favMatch && method === "POST") {
      const user = users.find((u) => u.id === decodeURIComponent(favMatch[1]!));
      if (!user) return sendJson(res, 404, { error: "User not found." });
      const body = await readJsonBody(req);
      const slug = typeof body.slug === "string" ? body.slug.trim() : "";
      if (!slug) return sendJson(res, 400, { error: "slug is required." });
      if (user.favorites.includes(slug)) {
        user.favorites = user.favorites.filter((f) => f !== slug);
      } else {
        user.favorites.push(slug);
      }
      return sendJson(res, 200, { user, favorites: user.favorites });
    }

    // -------------------------------------------------------------------------
    // AI Concierge (AgentMesh POST /v1/execute proxy + explicit Local Bridge)
    // -------------------------------------------------------------------------
    if (method === "GET" && url.pathname === "/api/concierge/history") {
      const userId = url.searchParams.get("userId") || "usr-aarav";
      const result = await chatStore.list(userId);
      return sendJson(res, 200, result);
    }

    if (method === "DELETE" && url.pathname === "/api/concierge/history") {
      const userId = url.searchParams.get("userId") || "usr-aarav";
      await chatStore.clear(userId);
      return sendJson(res, 200, { ok: true });
    }

    if (method === "GET" && url.pathname === "/api/concierge/status") {
      return sendJson(res, 200, {
        agentmeshConfigured: Boolean(process.env.AGENTMESH_API_KEY?.trim()),
        runtimeUrl: AGENTMESH_RUNTIME_URL,
        networkSlug: AGENTMESH_NETWORK_SLUG,
        peerCount: RESTAURANTS.filter((r) => r.wwawConnected).length,
      });
    }

    if (method === "POST" && url.pathname === "/api/concierge/chat") {
      const body = await readJsonBody(req);
      const message = typeof body.message === "string" ? body.message.trim() : "";
      if (!message) return sendJson(res, 400, { error: "Message is required." });
      const userId = typeof body.userId === "string" && body.userId.trim() ? body.userId.trim() : "usr-aarav";
      await chatStore.append({ userId, role: "user", content: message });

      const headerKey = typeof req.headers["x-agentmesh-key"] === "string" ? req.headers["x-agentmesh-key"].trim() : "";
      const apiKey = headerKey || process.env.AGENTMESH_API_KEY?.trim() || "";
      const runtimeUrl =
        (typeof body.runtimeUrl === "string" && body.runtimeUrl.trim()
          ? body.runtimeUrl.trim()
          : AGENTMESH_RUNTIME_URL
        ).replace(/\/+$/, "");
      const networkSlug =
        typeof body.networkSlug === "string" && body.networkSlug.trim()
          ? body.networkSlug.trim()
          : AGENTMESH_NETWORK_SLUG;

      const userCtx = (body.userContext ?? {}) as Record<string, unknown>;
      const privacyShared: string[] = [];
      const privacyStripped: string[] = ["email", "phone", "paymentMethod"];
      if (userCtx.shareDietary !== false && Array.isArray(userCtx.dietary) && userCtx.dietary.length > 0) {
        privacyShared.push(`dietary=${userCtx.dietary.join(",")}`);
      }
      if (userCtx.shareBudget !== false && userCtx.maxBudgetForTwoInr) {
        privacyShared.push(`budget≤₹${userCtx.maxBudgetForTwoInr}`);
      }
      if (userCtx.sharePartySize !== false && userCtx.partySize) {
        privacyShared.push(`partySize=${userCtx.partySize}`);
      }
      if (userCtx.shareNeighborhood !== false && userCtx.preferredNeighborhood) {
        privacyShared.push(`neighborhood=${userCtx.preferredNeighborhood}`);
      }

      if (!apiKey) {
        return sendJson(res, 503, {
          mode: "unavailable",
          error: "AGENTMESH_API_KEY is not configured on the DineBook server.",
          hint: "Add AGENTMESH_API_KEY to apps/restaurant/.env (or paste a demo key in Concierge Settings), or run the clearly labeled Local Registry Bridge (no LLM).",
          canUseLocalBridge: true,
          privacyLog: { shared: privacyShared, stripped: privacyStripped },
        });
      }

      const history = Array.isArray(body.history)
        ? (body.history as Array<{ role?: string; content?: string }>).slice(-6)
        : [];
      const venueSlug = typeof body.venueSlug === "string" && body.venueSlug ? body.venueSlug : undefined;
      const historyBlock = history.length
        ? `\nRECENT CONVERSATION:\n${history.map((m) => `${m.role === "assistant" ? "Assistant" : "User"}: ${String(m.content ?? "")}`).join("\n")}\n`
        : "";
      const promptInput = [
        buildCatalogSnapshot(venueSlug),
        venueSlug ? `\nCURRENT VENUE FOCUS: ${venueSlug}` : "",
        privacyShared.length ? `\nGUEST PREFERENCES (non-PII): ${privacyShared.join(" | ")}` : "",
        historyBlock,
        `\nUSER QUESTION: ${message}`,
        `\nRespond concisely with specific venue names, dish recommendations with ₹ prices, seating advice, and mention peer DineBook alternatives if helpful.`,
      ]
        .filter(Boolean)
        .join("\n");

      const started = Date.now();
      try {
        const resp = await fetch(`${runtimeUrl}/v1/execute`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            networkSlug,
            input: promptInput.slice(0, 30_000),
            modelTier: "primary",
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
        if (!resp.ok) {
          return sendJson(res, 503, {
            mode: "unavailable",
            error: String(data.message ?? data.error ?? `AgentMesh runtime returned HTTP ${resp.status}.`),
            hint: `Ensure AgentMesh Hosted Runtime is running at ${runtimeUrl} and "${networkSlug}" is published.`,
            canUseLocalBridge: true,
            privacyLog: { shared: privacyShared, stripped: privacyStripped },
          });
        }
        const reply = String(data.output ?? data.result ?? data.reply ?? data.text ?? "");
        const recommendedVenues = matchVenueCards(reply);
        const latencyMs = Date.now() - started;
        await chatStore.append({
          userId,
          role: "assistant",
          content: reply || "No text output returned from AgentMesh.",
          mode: "agentmesh",
          latencyMs,
          recommendedVenues,
        });
        return sendJson(res, 200, {
          mode: "agentmesh",
          reply: reply || "No text output returned from AgentMesh.",
          networkSlug,
          modelTier: "primary",
          executionId: data.executionId ?? null,
          costMicrocredits: data.costMicrocredits ?? data.chargedMicrocredits ?? null,
          latencyMs,
          recommendedVenues,
          privacyLog: { shared: privacyShared, stripped: privacyStripped },
        });
      } catch (err) {
        return sendJson(res, 503, {
          mode: "unavailable",
          error: err instanceof Error ? err.message : "Could not reach AgentMesh Hosted Runtime.",
          hint: `Start AgentMesh with your DeepSeek key and check ${runtimeUrl}.`,
          canUseLocalBridge: true,
          privacyLog: { shared: privacyShared, stripped: privacyStripped },
        });
      }
    }

    if (method === "POST" && url.pathname === "/api/concierge/bridge") {
      const body = await readJsonBody(req);
      const userId = typeof body.userId === "string" && body.userId.trim() ? body.userId.trim() : "usr-aarav";
      const q = typeof body.message === "string" ? body.message.trim().toLowerCase() : "";
      const dietary =
        q.includes("vegan") ? "vegan" : q.includes("gluten") ? "gluten_free" : q.includes("veg") ? "vegetarian" : "all";
      const budgetMatch = /₹?\s*(\d{3,5})/.exec(q);
      const maxCost = budgetMatch ? Number(budgetMatch[1]) : 3000;

      const matched = RESTAURANTS.filter((r) => {
        if (r.costForTwoInr > maxCost && budgetMatch) return false;
        if (dietary !== "all") {
          return MENU_ITEMS.some((m) => m.restaurantSlug === r.slug && m.dietary.includes(dietary as DietaryTag));
        }
        return true;
      }).slice(0, 4);

      const dishes = MENU_ITEMS.filter((m) =>
        matched.some((r) => r.slug === m.restaurantSlug) && (dietary === "all" || m.dietary.includes(dietary as DietaryTag)),
      ).slice(0, 5);

      const reply = [
        `Local Registry Bridge (No LLM) searched ${RESTAURANTS.length} Bengaluru venues across DineBook${dietary !== "all" ? ` for ${dietary.replace("_", "-")} plates` : ""}.`,
        matched.length
          ? `Top matches: ${matched.map((r) => `${r.name} (₹${r.costForTwoInr} for 2, ${r.rating}★)`).join(" · ")}.`
          : "No venues matched that strict budget — try raising it.",
        dishes.length
          ? `Standout dishes: ${dishes.map((d) => `${d.name} (₹${d.priceInr})`).join(", ")}.`
          : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      const recommendedVenues = matched.map((r) => ({
        slug: r.slug,
        name: r.name,
        neighborhood: r.neighborhood,
        rating: r.rating,
        costForTwoInr: r.costForTwoInr,
        image: r.image,
        wwawConnected: r.wwawConnected,
        cuisines: r.cuisines,
      }));
      const trace = [
        { step: 1, hop: "tablepass:registry_router", status: "ok", detail: `Evaluated ${RESTAURANTS.length} venues.` },
        {
          step: 2,
          hop: "wwaw:peer_filter",
          status: "ok",
          detail: `Matched ${matched.filter((r) => r.wwawConnected).length} WWAW-connected peer restaurant(s).`,
        },
        { step: 3, hop: "mcp:search_menu", status: "ok", detail: `Found ${dishes.length} matching dish(es).` },
      ];
      await chatStore.append({
        userId,
        role: "assistant",
        content: reply,
        mode: "local_bridge",
        recommendedVenues,
        trace,
      });
      return sendJson(res, 200, {
        mode: "local_bridge",
        reply,
        recommendedVenues,
        dishes,
        privacyLog: {
          shared: [dietary !== "all" ? `dietary=${dietary}` : "dietary=any", `maxBudget=₹${maxCost}`],
          stripped: ["email", "phone", "paymentMethod"],
        },
        trace,
      });
    }

    return sendJson(res, 404, { error: "NOT_FOUND", path: url.pathname });
  } catch (err) {
    return sendJson(res, 400, { error: err instanceof Error ? err.message : "Bad request." });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`DineBook Registry API listening on http://${HOST}:${PORT}`);
  console.log(`  WWAW Manifest: ${PUBLIC_ORIGIN}/.well-known/agent-manifest.json`);
  console.log(`  AgentMesh URL: ${AGENTMESH_RUNTIME_URL} (key configured: ${Boolean(process.env.AGENTMESH_API_KEY?.trim())})`);
});
