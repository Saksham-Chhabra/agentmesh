import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createChatStore } from "./chat-store.js";
import {
  HOTELS,
  INITIAL_BOOKINGS,
  INITIAL_REQUESTS,
  INITIAL_REVIEWS,
  INITIAL_USERS,
  PLATFORM_PROFILE,
  ROOMS,
  type DemoUser,
  type GuestRequest,
  type HotelProperty,
  type HotelReview,
  type StayBooking,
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

const PORT = Number(process.env.HOTEL_PORT ?? 6102);
const HOST = process.env.HOTEL_HOST ?? "0.0.0.0";
const PUBLIC_ORIGIN = (process.env.HOTEL_PUBLIC_ORIGIN ?? `http://localhost:${PORT}`).replace(/\/+$/, "");
const RESTAURANT_ORIGIN = (process.env.RESTAURANT_ORIGIN ?? "http://localhost:6101").replace(/\/+$/, "");
const RESTAURANT_MANIFEST_URL = `${RESTAURANT_ORIGIN}/.well-known/agent-manifest.json`;
const RESTAURANT_MCP_URL = `${RESTAURANT_ORIGIN}/mcp`;
const AGENTMESH_RUNTIME_URL = (process.env.AGENTMESH_RUNTIME_URL ?? "http://127.0.0.1:4100").replace(/\/+$/, "");
const AGENTMESH_NETWORK_SLUG = process.env.AGENTMESH_NETWORK_SLUG?.trim() || "veranda-stays-concierge";

const WWAW_SPEC_PROFILE = "worldwide-agentic-web-mvp-0.3";
const NETWORK_SLUG = "veranda-stays-concierge";
const NETWORK_VERSION = "1.0.0";

const bookings: StayBooking[] = structuredClone(INITIAL_BOOKINGS);
const guestRequests: GuestRequest[] = structuredClone(INITIAL_REQUESTS);
const reviews: HotelReview[] = structuredClone(INITIAL_REVIEWS);
const users: DemoUser[] = structuredClone(INITIAL_USERS);
const chatStore = createChatStore("veranda-stays");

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

async function fetchWithTimeout(url: string, init?: RequestInit, timeoutMs = 4_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callRestaurantMcp(name: string, args: Record<string, unknown>) {
  const resp = await fetchWithTimeout(RESTAURANT_MCP_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
  const rpc = (await resp.json().catch(() => ({}))) as {
    result?: { content?: Array<{ text?: string }> };
    error?: { message?: string };
  };
  if (!resp.ok || rpc.error) {
    throw new Error(rpc.error?.message ?? `Partner MCP returned HTTP ${resp.status}`);
  }
  return JSON.parse(rpc.result?.content?.[0]?.text ?? "{}") as Record<string, unknown>;
}

const hotelSummaryText = HOTELS.map(
  (h) => `- ${h.name} [slug:${h.slug}] (${h.neighborhood}, ${h.category}, ₹${h.startingNightlyInr}/night, ${h.rating}★, dining ${h.distanceToDiningKm} km)`,
).join("\n");

const resolvedNetwork = {
  max_steps: 14,
  max_iterations: 8,
  max_execution_seconds: 60,
  max_attempts: 2,
  metadata: {
    name: NETWORK_SLUG,
    title: "StayFinder Registry Concierge",
    description: "Bengaluru boutique & luxury hotel registry concierge coordinating stays and cross-origin restaurant discovery/booking with DineBook.",
    version: NETWORK_VERSION,
    tags: ["hotel", "registry", "hospitality", "bengaluru"],
  },
  llm_config: { tier: "caller_default", temperature: 0.25, max_tokens: 1500 },
  tools: [
    {
      name: "stay_concierge",
      instructions:
        `You are the AI concierge for StayFinder (${HOTELS.length} curated Bengaluru hotels). ` +
        `ALWAYS strip private guest data (roomNumber, email, phone, folioId, paymentMethod) before calling peer:tablepass_dining. ` +
        `Route hotel comparison/room queries to stay_advisor, and ALWAYS delegate dining/restaurant/food queries to peer:tablepass_dining.`,
      command: "Help travelers choose hotels, compare suites in INR ₹, and discover or book nearby DineBook restaurants privately.",
      function: {
        description: "Front-desk concierge across all StayFinder Bengaluru hotels.",
        parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
      },
      tools: ["stay_advisor", "mcp:veranda_stays", "mcp:tablepass", "peer:tablepass_dining"],
    },
    {
      name: "stay_advisor",
      instructions: `Advise guests using these Bengaluru hotels:\n${hotelSummaryText}`,
      command: "Match neighborhood, budget (INR ₹/night), amenities, and walking distance to Indiranagar dining.",
      function: {
        description: "Compares hotels, suite tiers, and neighborhoods.",
        parameters: { type: "object", properties: { task: { type: "string" } }, required: ["task"] },
      },
      tools: [],
    },
  ],
};

const resolvedNetworkJson = JSON.stringify(resolvedNetwork, null, 2);
const networkChecksum = sha256(resolvedNetworkJson);

const linksManifest = {
  spec_profile: WWAW_SPEC_PROFILE,
  network: NETWORK_SLUG,
  peers: {
    tablepass_dining: {
      manifest_url: RESTAURANT_MANIFEST_URL,
      network_name: "saffron-concierge",
      description: "DineBook Bengaluru restaurant registry & Saffron & Ember chain for menus, reviews, availability, and confirmed MCP table bookings.",
      requires_consent: true,
    },
  },
  mcp_servers: {
    veranda_stays: {
      url: `${PUBLIC_ORIGIN}/mcp`,
      description: "Live StayFinder hotel catalog and room availability.",
      allowed_tools: ["search_hotels", "list_rooms"],
      allow_writes: false,
    },
    tablepass: {
      url: RESTAURANT_MCP_URL,
      description: "Live DineBook Bengaluru restaurant list, menus, open slots, and reviews (read-only by default).",
      allowed_tools: ["search_restaurants", "search_menu", "check_table_availability", "get_review_summary"],
      allow_writes: false,
    },
  },
};

function computeNights(checkIn: string, checkOut: string): number {
  const start = new Date(`${checkIn}T00:00:00Z`).getTime();
  const end = new Date(`${checkOut}T00:00:00Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return Math.round((end - start) / 86_400_000);
}

function filterHotels(params: URLSearchParams): HotelProperty[] {
  const q = (params.get("q") ?? "").trim().toLowerCase();
  const neighborhood = (params.get("neighborhood") ?? "").trim().toLowerCase();
  const category = (params.get("category") ?? "").trim().toLowerCase();
  const amenity = (params.get("amenity") ?? "").trim().toLowerCase();
  const collection = (params.get("collection") ?? "").trim().toLowerCase();
  const maxNightly = Number(params.get("maxNightly") || 0);
  const minRating = Number(params.get("minRating") || 0);
  const sort = params.get("sort") ?? "featured";

  let items = HOTELS.filter((h) => {
    if (neighborhood && neighborhood !== "all" && h.neighborhood.toLowerCase() !== neighborhood) return false;
    if (category && category !== "all" && h.category !== category) return false;
    if (collection && collection !== "all" && !h.collections.some((c) => c.toLowerCase() === collection)) return false;
    if (amenity && amenity !== "all" && !h.amenities.some((a) => a.toLowerCase().includes(amenity))) return false;
    if (maxNightly > 0 && h.startingNightlyInr > maxNightly) return false;
    if (minRating > 0 && h.rating < minRating) return false;
    if (q) {
      const hay = `${h.name} ${h.tagline} ${h.neighborhood} ${h.amenities.join(" ")} ${h.summary}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  switch (sort) {
    case "rating":
      items = [...items].sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
      break;
    case "price_asc":
      items = [...items].sort((a, b) => a.startingNightlyInr - b.startingNightlyInr);
      break;
    case "price_desc":
      items = [...items].sort((a, b) => b.startingNightlyInr - a.startingNightlyInr);
      break;
    case "dining_near":
      items = [...items].sort((a, b) => a.distanceToDiningKm - b.distanceToDiningKm);
      break;
    default:
      items = [...items].sort((a, b) => Number(b.featured) - Number(a.featured) || b.rating - a.rating);
      break;
  }

  return items;
}

function matchHotelCards(text: string) {
  const lower = text.toLowerCase();
  return HOTELS.filter((h) => lower.includes(h.name.toLowerCase()) || lower.includes(h.slug)).map((h) => ({
    slug: h.slug,
    name: h.name,
    neighborhood: h.neighborhood,
    rating: h.rating,
    startingNightlyInr: h.startingNightlyInr,
    image: h.image,
    starClass: h.starClass,
  }));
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
    // WWAW MVP 0.3
    if (method === "GET" && url.pathname === "/.well-known/agent-manifest.json") {
      return sendJson(res, 200, {
        spec_profile: WWAW_SPEC_PROFILE,
        site: {
          name: PLATFORM_PROFILE.brand,
          origin: PUBLIC_ORIGIN,
          description: PLATFORM_PROFILE.tagline,
        },
        generated_at: new Date().toISOString(),
        policies: {
          caller_controls_router: true,
          cross_origin_requires_consent: true,
          private_context_stripped: true,
        },
        allowed_peers: [RESTAURANT_MANIFEST_URL],
        networks: [
          {
            name: NETWORK_SLUG,
            slug: NETWORK_SLUG,
            version: NETWORK_VERSION,
            front_agent: "stay_concierge",
            description: resolvedNetwork.metadata.description,
            network_url: `${PUBLIC_ORIGIN}/networks/${NETWORK_SLUG}/${NETWORK_VERSION}/network.json`,
            links_url: `${PUBLIC_ORIGIN}/networks/${NETWORK_SLUG}/${NETWORK_VERSION}/links.json`,
            capabilities: ["stay_concierge", "stay_advisor", "peer:tablepass_dining"],
            execution_modes: ["browser_local"],
            tags: resolvedNetwork.metadata.tags,
            checksum_sha256: networkChecksum,
          },
        ],
      });
    }

    if (
      method === "GET" &&
      (url.pathname === `/networks/${NETWORK_SLUG}/${NETWORK_VERSION}/network.json` ||
        url.pathname === `/networks/${NETWORK_SLUG}/latest/network.json`)
    ) {
      setCors(res);
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("ETag", `"${networkChecksum}"`);
      res.end(resolvedNetworkJson);
      return;
    }

    if (
      method === "GET" &&
      (url.pathname === `/networks/${NETWORK_SLUG}/${NETWORK_VERSION}/links.json` ||
        url.pathname === `/networks/${NETWORK_SLUG}/latest/links.json`)
    ) {
      return sendJson(res, 200, linksManifest);
    }

    // Hotel MCP
    if (method === "GET" && url.pathname === "/mcp") {
      return sendJson(res, 200, {
        service: "veranda-stays-mcp",
        protocol: "mcp-jsonrpc-2.0",
        endpoint: `${PUBLIC_ORIGIN}/mcp`,
        note: "MCP JSON-RPC expects POST /mcp with method='tools/list' or method='tools/call'.",
        example: { jsonrpc: "2.0", id: 1, method: "tools/list" },
        tools: [
          { name: "search_hotels", description: "Filter Bengaluru hotels by neighborhood, category, or maxNightlyInr.", isWriteOperation: false },
          { name: "list_rooms", description: "List suites for a hotel slug.", isWriteOperation: false },
          { name: "create_guest_request", description: "Create a front-desk request ticket.", isWriteOperation: true },
        ],
      });
    }

    if (method === "POST" && url.pathname === "/mcp") {
      const body = await readJsonBody(req);
      const id = body.id ?? 1;
      if (body.method === "tools/list") {
        return sendJson(res, 200, {
          jsonrpc: "2.0",
          id,
          result: {
            tools: [
              { name: "search_hotels", description: "Filter Bengaluru hotels by neighborhood, category, or maxNightlyInr.", isWriteOperation: false },
              { name: "list_rooms", description: "List suites for a hotel slug.", isWriteOperation: false },
              { name: "create_guest_request", description: "Create a front-desk request ticket.", isWriteOperation: true },
            ],
          },
        });
      }
      if (body.method === "tools/call") {
        const params = (body.params ?? {}) as Record<string, unknown>;
        const name = String(params.name ?? "");
        const args = (params.arguments ?? {}) as Record<string, unknown>;
        if (name === "search_hotels") {
          const sp = new URLSearchParams();
          for (const [k, v] of Object.entries(args)) sp.set(k, String(v));
          const list = filterHotels(sp).map((h) => ({
            slug: h.slug,
            name: h.name,
            neighborhood: h.neighborhood,
            category: h.category,
            rating: h.rating,
            startingNightlyInr: h.startingNightlyInr,
            distanceToDiningKm: h.distanceToDiningKm,
            hasEvShuttle: h.hasEvShuttle,
          }));
          return sendJson(res, 200, {
            jsonrpc: "2.0",
            id,
            result: { content: [{ type: "text", text: JSON.stringify({ hotels: list }) }] },
          });
        }
        if (name === "list_rooms") {
          const slug = typeof args.hotelSlug === "string" ? args.hotelSlug : undefined;
          const items = ROOMS.filter((r) => !slug || r.hotelSlug === slug);
          return sendJson(res, 200, {
            jsonrpc: "2.0",
            id,
            result: { content: [{ type: "text", text: JSON.stringify({ rooms: items }, null, 2) }] },
          });
        }
      }
      return sendJson(res, 404, { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown MCP method/tool" } });
    }

    // REST: Core & Registry
    if (method === "GET" && url.pathname === "/api/health") {
      return sendJson(res, 200, {
        service: "veranda-stays-hotel-registry",
        status: "ok",
        hotelCount: HOTELS.length,
        wwawProfile: WWAW_SPEC_PROFILE,
        manifestUrl: `${PUBLIC_ORIGIN}/.well-known/agent-manifest.json`,
        partnerManifestUrl: RESTAURANT_MANIFEST_URL,
        agentmeshConfigured: Boolean(process.env.AGENTMESH_API_KEY?.trim()),
      });
    }

    if (method === "GET" && url.pathname === "/api/profile") {
      return sendJson(res, 200, {
        platform: PLATFORM_PROFILE,
        neighborhoods: [...new Set(HOTELS.map((h) => h.neighborhood))],
        amenities: [...new Set(HOTELS.flatMap((h) => h.amenities))],
        collections: [...new Set(HOTELS.flatMap((h) => h.collections))],
        wwaw: {
          manifestUrl: `${PUBLIC_ORIGIN}/.well-known/agent-manifest.json`,
          networkUrl: `${PUBLIC_ORIGIN}/networks/${NETWORK_SLUG}/${NETWORK_VERSION}/network.json`,
          linksUrl: `${PUBLIC_ORIGIN}/networks/${NETWORK_SLUG}/${NETWORK_VERSION}/links.json`,
          mcpUrl: `${PUBLIC_ORIGIN}/mcp`,
          partnerManifestUrl: RESTAURANT_MANIFEST_URL,
          slug: NETWORK_SLUG,
          version: NETWORK_VERSION,
          checksumSha256: networkChecksum,
        },
      });
    }

    if (method === "GET" && url.pathname === "/api/hotels") {
      const list = filterHotels(url.searchParams);
      return sendJson(res, 200, { count: list.length, hotels: list });
    }

    const hotelDetailMatch = /^\/api\/hotels\/([^/]+)$/.exec(url.pathname);
    if (method === "GET" && hotelDetailMatch) {
      const slug = decodeURIComponent(hotelDetailMatch[1]!);
      const hotel = HOTELS.find((h) => h.slug === slug);
      if (!hotel) return sendJson(res, 404, { error: "Hotel not found." });
      return sendJson(res, 200, {
        hotel,
        rooms: ROOMS.filter((r) => r.hotelSlug === slug),
        reviews: reviews.filter((r) => r.hotelSlug === slug),
      });
    }

    if (method === "GET" && url.pathname === "/api/rooms") {
      const slug = url.searchParams.get("hotelSlug") ?? "";
      return sendJson(res, 200, { rooms: slug ? ROOMS.filter((r) => r.hotelSlug === slug) : ROOMS });
    }

    // Stays / Bookings
    if (method === "GET" && url.pathname === "/api/bookings") {
      const userId = url.searchParams.get("userId") ?? "";
      return sendJson(res, 200, { bookings: userId ? bookings.filter((b) => b.userId === userId) : bookings });
    }

    if (method === "POST" && url.pathname === "/api/bookings") {
      const body = await readJsonBody(req);
      const hotel = HOTELS.find((h) => h.slug === String(body.hotelSlug ?? ""));
      const room = ROOMS.find((r) => r.id === String(body.roomId ?? ""));
      if (!hotel || !room) return sendJson(res, 400, { error: "Valid hotel and room selection required." });
      const checkIn = String(body.checkIn ?? "");
      const checkOut = String(body.checkOut ?? "");
      const nights = computeNights(checkIn, checkOut);
      if (nights <= 0) return sendJson(res, 400, { error: "Check-out date must be after check-in date." });
      const guestName = String(body.guestName ?? "").trim();
      if (!guestName) return sendJson(res, 400, { error: "Guest name is required." });
      const addons = Array.isArray(body.addons) ? body.addons.map(String) : [];
      const addonTotal = addons.reduce((acc, a) => (a.includes("Airport") ? acc + 2400 : acc), 0);
      const subtotalInr = room.nightlyInr * nights + addonTotal;
      const taxesInr = Math.round(subtotalInr * 0.18);
      const created: StayBooking = {
        id: crypto.randomUUID(),
        bookingCode: `VS-${Math.floor(1000 + Math.random() * 8999)}`,
        hotelSlug: hotel.slug,
        hotelName: hotel.name,
        roomId: room.id,
        roomName: room.name,
        userId: String(body.userId ?? "usr-aarav"),
        guestName,
        guestEmail: String(body.guestEmail ?? ""),
        roomNumber: String(Math.floor(201 + Math.random() * 500)),
        folioId: `FOL-${Math.floor(1000 + Math.random() * 8999)}`,
        checkIn,
        checkOut,
        nights,
        guests: Math.max(1, Math.min(room.maxGuests, Number(body.guests ?? 2))),
        nightlyInr: room.nightlyInr,
        subtotalInr,
        taxesInr,
        totalInr: subtotalInr + taxesInr,
        addons,
        status: "confirmed",
        createdAt: new Date().toISOString(),
      };
      bookings.unshift(created);
      return sendJson(res, 201, { booking: created });
    }

    const cancelBookingMatch = /^\/api\/bookings\/([^/]+)$/.exec(url.pathname);
    if (method === "DELETE" && cancelBookingMatch) {
      const found = bookings.find((b) => b.id === decodeURIComponent(cancelBookingMatch[1]!));
      if (!found) return sendJson(res, 404, { error: "Booking not found." });
      found.status = "canceled";
      return sendJson(res, 200, { booking: found });
    }

    // Concierge Desk Tickets
    if (method === "GET" && url.pathname === "/api/requests") {
      const userId = url.searchParams.get("userId") ?? "";
      return sendJson(res, 200, { requests: userId ? guestRequests.filter((r) => r.userId === userId) : guestRequests });
    }

    if (method === "POST" && url.pathname === "/api/requests") {
      const body = await readJsonBody(req);
      const guestName = String(body.guestName ?? "").trim();
      const roomNumber = String(body.roomNumber ?? "402").trim();
      if (!guestName) return sendJson(res, 400, { error: "Guest name is required." });
      const created: GuestRequest = {
        id: crypto.randomUUID(),
        ticketCode: `VS-${Math.floor(200 + Math.random() * 799)}`,
        hotelSlug: String(body.hotelSlug ?? "veranda-house"),
        roomNumber,
        guestName,
        userId: String(body.userId ?? "usr-aarav"),
        category: String(body.category ?? "dining_shuttle") as GuestRequest["category"],
        notes: String(body.notes ?? "").trim(),
        status: "open",
        createdAt: new Date().toISOString(),
      };
      guestRequests.unshift(created);
      return sendJson(res, 201, { request: created });
    }

    const cancelReqMatch = /^\/api\/requests\/([^/]+)$/.exec(url.pathname);
    if (method === "DELETE" && cancelReqMatch) {
      const found = guestRequests.find((r) => r.id === decodeURIComponent(cancelReqMatch[1]!));
      if (!found) return sendJson(res, 404, { error: "Ticket not found." });
      found.status = "canceled";
      return sendJson(res, 200, { request: found });
    }

    // Reviews
    if (method === "GET" && url.pathname === "/api/reviews") {
      const slug = url.searchParams.get("hotelSlug") ?? "";
      const userId = url.searchParams.get("userId") ?? "";
      let list = reviews;
      if (slug) list = list.filter((r) => r.hotelSlug === slug);
      if (userId) list = list.filter((r) => r.userId === userId);
      return sendJson(res, 200, { reviews: list });
    }

    if (method === "POST" && url.pathname === "/api/reviews") {
      const body = await readJsonBody(req);
      const author = String(body.author ?? "").trim();
      const comment = String(body.comment ?? "").trim();
      if (!author || !comment) return sendJson(res, 400, { error: "Author and comment are required." });
      const created: HotelReview = {
        id: crypto.randomUUID(),
        hotelSlug: String(body.hotelSlug ?? "veranda-house"),
        userId: typeof body.userId === "string" ? body.userId : undefined,
        author,
        date: new Date().toISOString().slice(0, 10),
        rating: Math.max(1, Math.min(5, Math.round(Number(body.rating ?? 5)))),
        comment,
        tripType: String(body.tripType ?? "Leisure"),
      };
      reviews.unshift(created);
      return sendJson(res, 201, { review: created });
    }

    // Users / Favorites / Privacy
    if (method === "GET" && url.pathname === "/api/users") {
      return sendJson(res, 200, { users });
    }

    const userMatch = /^\/api\/users\/([^/]+)$/.exec(url.pathname);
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
      const slug = String(body.slug ?? "").trim();
      if (!slug) return sendJson(res, 400, { error: "slug is required." });
      user.favorites = user.favorites.includes(slug)
        ? user.favorites.filter((f) => f !== slug)
        : [...user.favorites, slug];
      return sendJson(res, 200, { user, favorites: user.favorites });
    }

    // Cross-origin Partner Discovery & REAL MCP Booking (StayFinder -> DineBook :6101)
    if (method === "GET" && url.pathname === "/api/partners/dining") {
      try {
        const resList = await callRestaurantMcp("search_restaurants", { wwawOnly: true });
        return sendJson(res, 200, {
          online: true,
          manifestUrl: RESTAURANT_MANIFEST_URL,
          partnerCount: resList.count ?? 0,
          restaurants: resList.restaurants ?? [],
        });
      } catch (err) {
        return sendJson(res, 200, {
          online: false,
          manifestUrl: RESTAURANT_MANIFEST_URL,
          error: err instanceof Error ? err.message : "DineBook unreachable.",
          restaurants: [],
        });
      }
    }

    if (method === "POST" && url.pathname === "/api/partners/dining/book") {
      const body = await readJsonBody(req);
      if (body.writeConfirmed !== true) {
        return sendJson(res, 422, { error: "Explicit guest confirmation (writeConfirmed=true) is required." });
      }
      const idempotencyKey =
        typeof body.idempotencyKey === "string" && body.idempotencyKey.trim()
          ? body.idempotencyKey.trim()
          : crypto.randomUUID();

      // Notice ZERO private hotel context (roomNumber, guestEmail, folioId) crosses origins!
      const mcpResult = await callRestaurantMcp("create_reservation", {
        restaurantSlug: String(body.restaurantSlug ?? "saffron-ember"),
        guestName: String(body.guestName ?? "Veranda Guest"),
        partySize: Number(body.partySize ?? 2),
        date: String(body.date ?? new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)),
        timeSlot: String(body.timeSlot ?? "19:30"),
        zone: String(body.zone ?? "patio"),
        dietaryNotes: String(body.dietaryNotes ?? ""),
        occasion: "Hotel Guest Dinner",
        source: "hotel_concierge_mcp",
        writeConfirmed: true,
        idempotencyKey,
      });

      return sendJson(res, 201, {
        ok: true,
        reservation: mcpResult.reservation,
        duplicate: Boolean(mcpResult.duplicate),
        strippedFields: ["roomNumber", "guestEmail", "phone", "folioId", "paymentMethod"],
      });
    }

    // AI Concierge History (MongoDB-backed per user)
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

    // AI Concierge (AgentMesh POST /v1/execute + Local Bridge)
    if (method === "GET" && url.pathname === "/api/concierge/status") {
      let partnerOnline = false;
      try {
        const r = await fetchWithTimeout(RESTAURANT_MANIFEST_URL, undefined, 1500);
        partnerOnline = r.ok;
      } catch {
        partnerOnline = false;
      }
      return sendJson(res, 200, {
        agentmeshConfigured: Boolean(process.env.AGENTMESH_API_KEY?.trim()),
        runtimeUrl: AGENTMESH_RUNTIME_URL,
        networkSlug: AGENTMESH_NETWORK_SLUG,
        partnerOnline,
      });
    }

    if (method === "POST" && url.pathname === "/api/concierge/chat") {
      const body = await readJsonBody(req);
      const message = String(body.message ?? "").trim();
      if (!message) return sendJson(res, 400, { error: "Message is required." });
      const userId = typeof body.userId === "string" && body.userId.trim() ? body.userId.trim() : "usr-aarav";
      await chatStore.append({ userId, role: "user", content: message });

      const headerKey = typeof req.headers["x-agentmesh-key"] === "string" ? req.headers["x-agentmesh-key"].trim() : "";
      const apiKey = headerKey || process.env.AGENTMESH_API_KEY?.trim() || "";
      const runtimeUrl = (typeof body.runtimeUrl === "string" && body.runtimeUrl.trim() ? body.runtimeUrl.trim() : AGENTMESH_RUNTIME_URL).replace(/\/+$/, "");
      const networkSlug = typeof body.networkSlug === "string" && body.networkSlug.trim() ? body.networkSlug.trim() : AGENTMESH_NETWORK_SLUG;

      const userCtx = (body.userContext ?? {}) as Record<string, unknown>;
      const privacyShared: string[] = [];
      const privacyStripped = ["roomNumber", "guestEmail", "phone", "folioId", "paymentMethod"];
      if (userCtx.shareDietary !== false && Array.isArray(userCtx.dietary) && userCtx.dietary.length > 0) {
        privacyShared.push(`dietary=${userCtx.dietary.join(",")}`);
      }
      if (userCtx.sharePartySize !== false && userCtx.guests) {
        privacyShared.push(`guests=${userCtx.guests}`);
      }
      if (userCtx.shareNeighborhood !== false && userCtx.preferredNeighborhood) {
        privacyShared.push(`area=${userCtx.preferredNeighborhood}`);
      }

      if (!apiKey) {
        return sendJson(res, 503, {
          mode: "unavailable",
          error: "AGENTMESH_API_KEY is not configured on the StayFinder server.",
          hint: "Add AGENTMESH_API_KEY to apps/hotel/.env (or paste a demo key in API Setup), or click Local Bridge (No LLM) to run live cross-origin discovery to DineBook.",
          canUseLocalBridge: true,
          privacyLog: { shared: privacyShared, stripped: privacyStripped },
        });
      }

      const history = Array.isArray(body.history) ? (body.history as Array<{ role?: string; content?: string }>).slice(-6) : [];
      const promptInput = [
        `VERANDA STAYS BENGALURU HOTELS (INR ₹/night):\n${hotelSummaryText}`,
        privacyShared.length ? `\nGUEST PREFERENCES (non-PII): ${privacyShared.join(" | ")}` : "",
        history.length ? `\nRECENT CONVERSATION:\n${history.map((m) => `${m.role === "assistant" ? "Assistant" : "User"}: ${String(m.content ?? "")}`).join("\n")}` : "",
        `\nUSER QUESTION: ${message}`,
        `\nNever mention or request private room/folio IDs. Give specific Bengaluru hotel recommendations in INR ₹ and suggest DineBook dining partners if the guest asks where to eat.`,
      ].filter(Boolean).join("\n");

      const started = Date.now();
      try {
        const resp = await fetch(`${runtimeUrl}/v1/execute`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ networkSlug, input: promptInput.slice(0, 30_000), modelTier: "primary" }),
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
        const recommendedHotels = matchHotelCards(reply);
        const latencyMs = Date.now() - started;
        await chatStore.append({
          userId,
          role: "assistant",
          content: reply || "No text output returned from AgentMesh.",
          mode: "agentmesh",
          latencyMs,
          recommendedHotels,
        });
        return sendJson(res, 200, {
          mode: "agentmesh",
          reply: reply || "No text output returned from AgentMesh.",
          networkSlug,
          modelTier: "primary",
          latencyMs,
          recommendedHotels,
          privacyLog: { shared: privacyShared, stripped: privacyStripped },
        });
      } catch (err) {
        return sendJson(res, 503, {
          mode: "unavailable",
          error: err instanceof Error ? err.message : "Could not reach AgentMesh Hosted Runtime.",
          hint: `Check ${runtimeUrl} and your DeepSeek key.`,
          canUseLocalBridge: true,
          privacyLog: { shared: privacyShared, stripped: privacyStripped },
        });
      }
    }

    if (method === "POST" && url.pathname === "/api/concierge/bridge") {
      const body = await readJsonBody(req);
      const userId = typeof body.userId === "string" && body.userId.trim() ? body.userId.trim() : "usr-aarav";
      const q = String(body.message ?? "").trim().toLowerCase();
      const dietary = q.includes("vegan") ? "vegan" : q.includes("gluten") ? "gluten_free" : q.includes("veg") ? "vegetarian" : "all";
      const partySize = q.includes("4") ? 4 : q.includes("6") ? 6 : 2;
      const trace: Array<{ step: number; hop: string; status: string; detail: string }> = [
        { step: 1, hop: "veranda_stays:concierge", status: "ok", detail: `Received guest query (${dietary}, party ${partySize}).` },
        { step: 2, hop: "privacy_boundary:sly_data", status: "stripped", detail: "Stripped roomNumber, guestEmail, phone, folioId, paymentMethod." },
      ];
      try {
        const mResp = await fetchWithTimeout(RESTAURANT_MANIFEST_URL);
        if (!mResp.ok) throw new Error(`DineBook manifest HTTP ${mResp.status}`);
        const manifest = (await mResp.json()) as { site?: { name?: string }; networks?: Array<{ slug?: string }> };
        trace.push({ step: 3, hop: `discover → ${RESTAURANT_MANIFEST_URL}`, status: "ok", detail: `Connected to ${manifest.site?.name ?? "DineBook"} (${manifest.networks?.[0]?.slug}).` });

        const restRes = (await callRestaurantMcp("search_restaurants", {
          ...(dietary !== "all" ? { dietary } : {}),
          wwawOnly: false,
        })) as { restaurants?: Array<{ slug: string; name: string; neighborhood: string; rating: number; costForTwoInr: number; cuisines: string[]; wwawConnected: boolean }> };
        const matched = (restRes.restaurants ?? []).slice(0, 4);
        trace.push({ step: 4, hop: "peer:tablepass_dining → mcp:search_restaurants", status: "ok", detail: `Found ${matched.length} matching restaurant(s) with zero private guest data.` });

        const reply = [
          `Live Cross-Origin Bridge (No LLM) discovered ${manifest.site?.name ?? "DineBook"} and found ${matched.length} Bengaluru restaurants${dietary !== "all" ? ` with ${dietary.replace("_", "-")} menus` : ""}.`,
          matched.length
            ? matched.map((r) => `• ${r.name} (${r.neighborhood}, ${r.rating}★, ₹${r.costForTwoInr} for 2)`).join("\n")
            : "No matches found.",
          "Click “Book Table via MCP” on any partner below to confirm a real reservation straight onto DineBook.",
        ].join("\n\n");

        const recommendedHotels = HOTELS.slice(0, 2).map((h) => ({
          slug: h.slug,
          name: h.name,
          neighborhood: h.neighborhood,
          rating: h.rating,
          startingNightlyInr: h.startingNightlyInr,
          image: h.image,
          starClass: h.starClass,
        }));
        await chatStore.append({
          userId,
          role: "assistant",
          content: reply,
          mode: "local_bridge",
          partnerRestaurants: matched,
          recommendedHotels,
          trace,
        });
        return sendJson(res, 200, {
          mode: "local_bridge",
          reply,
          partnerRestaurants: matched,
          recommendedHotels,
          privacyLog: {
            shared: [dietary !== "all" ? `dietary=${dietary}` : "dietary=any", `partySize=${partySize}`],
            stripped: ["roomNumber", "guestEmail", "phone", "folioId", "paymentMethod"],
          },
          trace,
        });
      } catch (err) {
        trace.push({ step: 3, hop: `discover → ${RESTAURANT_MANIFEST_URL}`, status: "error", detail: err instanceof Error ? err.message : "DineBook unreachable" });
        return sendJson(res, 502, {
          mode: "unavailable",
          error: "Could not reach DineBook (:6101). Start @agentmesh/restaurant first.",
          trace,
        });
      }
    }

    return sendJson(res, 404, { error: "NOT_FOUND", path: url.pathname });
  } catch (err) {
    return sendJson(res, 400, { error: err instanceof Error ? err.message : "Bad request." });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`StayFinder Registry API listening on http://${HOST}:${PORT}`);
  console.log(`  WWAW Manifest: ${PUBLIC_ORIGIN}/.well-known/agent-manifest.json`);
  console.log(`  Partner DineBook: ${RESTAURANT_MANIFEST_URL}`);
  console.log(`  AgentMesh URL: ${AGENTMESH_RUNTIME_URL} (key configured: ${Boolean(process.env.AGENTMESH_API_KEY?.trim())})`);
});
