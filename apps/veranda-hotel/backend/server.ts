import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

const PORT = Number(process.env.VERANDA_PORT ?? 6103);
const HOST = process.env.VERANDA_HOST ?? "0.0.0.0";
const PUBLIC_ORIGIN = (process.env.VERANDA_PUBLIC_ORIGIN ?? `http://localhost:${PORT}`).replace(/\/+$/, "");
const RESTAURANT_ORIGIN = (process.env.RESTAURANT_ORIGIN ?? "http://localhost:6101").replace(/\/+$/, "");
const RESTAURANT_MANIFEST_URL = `${RESTAURANT_ORIGIN}/.well-known/agent-manifest.json`;
const RESTAURANT_MCP_URL = `${RESTAURANT_ORIGIN}/mcp`;
const AGENTMESH_RUNTIME_URL = (process.env.AGENTMESH_RUNTIME_URL ?? "http://127.0.0.1:4100").replace(/\/+$/, "");
const AGENTMESH_NETWORK_SLUG = process.env.AGENTMESH_NETWORK_SLUG?.trim() || "veranda-concierge";

const WWAW_SPEC_PROFILE = "worldwide-agentic-web-mvp-0.3";
const NETWORK_SLUG = "veranda-concierge";
const NETWORK_VERSION = "1.0.0";

export const PROPERTY = {
  name: "Palm Courtyard Hotel",
  tagline: "An intimate courtyard sanctuary on 100 Feet Road, Indiranagar.",
  address: "18 100 Feet Road, Indiranagar, Bengaluru 560038",
  phone: "+91 80 4900 2200",
  checkIn: "2:00 PM",
  checkOut: "12:00 PM",
  breakfast: "7:00 AM – 10:30 AM · Courtyard Conservatory",
  heroImage: "/images/veranda-house.jpg",
};

export const SUITES = [
  { id: "courtyard-king", name: "Courtyard King", sizeSqm: 36, maxGuests: 2, nightlyInr: 13500, bed: "1 King", view: "Frangipani garden", perks: ["Rain shower", "Filter coffee ritual", "Acoustic glass", "Breakfast"] },
  { id: "veranda-terrace", name: "Veranda Terrace Suite", sizeSqm: 48, maxGuests: 3, nightlyInr: 18500, bed: "1 King + Daybed", view: "Shaded private veranda", perks: ["Soaking tub", "Private terrace", "EV dinner shuttle", "Breakfast"] },
  { id: "banyan-corner", name: "Banyan Corner Suite", sizeSqm: 64, maxGuests: 4, nightlyInr: 25500, bed: "1 King + Living Lounge", view: "Rain tree canopy", perks: ["Separate lounge", "Evening cocktails", "Late checkout 2 PM", "EV shuttle"] },
  { id: "glasshouse-ph", name: "Glasshouse Penthouse", sizeSqm: 96, maxGuests: 4, nightlyInr: 38000, bed: "1 King + Study", view: "360° Indiranagar sunset", perks: ["Plunge terrace", "Dedicated butler", "Priority dining", "Airport sedan"] },
];

const guest = {
  name: "Aarav Mehta",
  email: "aarav.mehta@example.com",
  phone: "+91 98450 11223",
  roomNumber: "402",
  folioId: "FOL-8841",
  suiteName: "Veranda Terrace Suite",
  checkIn: new Date(Date.now() - 86_400_000).toISOString().slice(0, 10),
  checkOut: new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10),
  dietary: ["vegetarian"],
};

const stays: Array<Record<string, unknown>> = [
  {
    id: "vh-stay-1",
    code: "VH-8841",
    suiteName: "Veranda Terrace Suite",
    guestName: guest.name,
    checkIn: guest.checkIn,
    checkOut: guest.checkOut,
    nights: 3,
    totalInr: 65490,
    status: "checked_in",
  },
];

const linkedDiningReservations: Array<Record<string, unknown>> = [];

const tickets: Array<Record<string, unknown>> = [
  {
    id: "vh-t-1",
    code: "FD-104",
    category: "EV Dinner Shuttle",
    notes: "Drop-off to Saffron & Ember (5 min walk) at 7:15 PM",
    status: "open",
  },
];

function sha256(s: string) {
  return crypto.createHash("sha256").update(s, "utf8").digest("hex");
}

function setCors(res: http.ServerResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-AgentMesh-Key");
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown) {
  setCors(res);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload, null, 2));
}

function readJson(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw) as Record<string, unknown>); } catch { reject(new Error("Invalid JSON")); }
    });
    req.on("error", reject);
  });
}

async function callRestaurantMcp(name: string, args: Record<string, unknown>) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const resp = await fetch(RESTAURANT_MCP_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method: "tools/call", params: { name, arguments: args } }),
      signal: controller.signal,
    });
    const rpc = (await resp.json().catch(() => ({}))) as { result?: { content?: Array<{ text?: string }> }; error?: { message?: string } };
    if (!resp.ok || rpc.error) throw new Error(rpc.error?.message ?? `HTTP ${resp.status}`);
    return JSON.parse(rpc.result?.content?.[0]?.text ?? "{}") as Record<string, unknown>;
  } finally {
    clearTimeout(timer);
  }
}

const resolvedNetwork = {
  max_steps: 14,
  max_iterations: 8,
  max_execution_seconds: 60,
  max_attempts: 2,
  metadata: {
    name: NETWORK_SLUG,
    title: "Palm Courtyard Hotel Concierge",
    description: "Standalone boutique hotel concierge coordinating directly with Saffron & Ember and DineBook via WWAW links.json.",
    version: NETWORK_VERSION,
    tags: ["hotel", "boutique", "concierge", "indiranagar"],
  },
  llm_config: { tier: "caller_default", temperature: 0.25, max_tokens: 1500 },
  tools: [
    {
      name: "front_desk",
      instructions:
        `You are the head concierge at ${PROPERTY.name} (${PROPERTY.address}). ` +
        `ALWAYS keep guest room number, email, phone, and folio ID strictly private (sly_data). ` +
        `Route suite queries to suite_guide and ALWAYS delegate food/restaurant/table queries to peer:saffron_dining (DineBook / Saffron & Ember, 5 min walk).`,
      command: "Welcome warmly, explain suites/amenities, and delegate dining to DineBook safely.",
      function: { description: "Front desk concierge", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } },
      tools: ["suite_guide", "mcp:tablepass", "peer:saffron_dining"],
    },
    {
      name: "suite_guide",
      instructions: SUITES.map((s) => `- ${s.name}: ₹${s.nightlyInr}/night, ${s.sizeSqm} sqm, ${s.bed}`).join("\n"),
      command: "Share suite specs and complimentary EV shuttle details.",
      function: { description: "Suites and hotel amenities", parameters: { type: "object", properties: { task: { type: "string" } }, required: ["task"] } },
      tools: [],
    },
  ],
};
const resolvedJson = JSON.stringify(resolvedNetwork, null, 2);
const checksum = sha256(resolvedJson);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? `127.0.0.1:${PORT}`}`);
  const method = (req.method ?? "GET").toUpperCase();
  if (method === "OPTIONS") { setCors(res); res.statusCode = 204; res.end(); return; }

  try {
    if (method === "GET" && url.pathname === "/.well-known/agent-manifest.json") {
      return sendJson(res, 200, {
        spec_profile: WWAW_SPEC_PROFILE,
        site: { name: PROPERTY.name, origin: PUBLIC_ORIGIN, description: PROPERTY.tagline },
        generated_at: new Date().toISOString(),
        policies: { caller_controls_router: true, cross_origin_requires_consent: true, private_context_stripped: true },
        allowed_peers: [RESTAURANT_MANIFEST_URL],
        networks: [{
          name: NETWORK_SLUG,
          slug: NETWORK_SLUG,
          version: NETWORK_VERSION,
          front_agent: "front_desk",
          description: resolvedNetwork.metadata.description,
          network_url: `${PUBLIC_ORIGIN}/networks/${NETWORK_SLUG}/${NETWORK_VERSION}/network.json`,
          links_url: `${PUBLIC_ORIGIN}/networks/${NETWORK_SLUG}/${NETWORK_VERSION}/links.json`,
          capabilities: ["front_desk", "suite_guide", "peer:saffron_dining"],
          execution_modes: ["browser_local"],
          tags: resolvedNetwork.metadata.tags,
          checksum_sha256: checksum,
        }],
      });
    }

    if (method === "GET" && url.pathname === `/networks/${NETWORK_SLUG}/${NETWORK_VERSION}/network.json`) {
      setCors(res); res.statusCode = 200; res.setHeader("Content-Type", "application/json; charset=utf-8"); res.end(resolvedJson); return;
    }

    if (method === "GET" && url.pathname === `/networks/${NETWORK_SLUG}/${NETWORK_VERSION}/links.json`) {
      return sendJson(res, 200, {
        spec_profile: WWAW_SPEC_PROFILE,
        network: NETWORK_SLUG,
        peers: {
          saffron_dining: {
            manifest_url: RESTAURANT_MANIFEST_URL,
            network_name: "saffron-concierge",
            description: "Saffron & Ember chain & DineBook Bengaluru dining registry (5 min walk).",
            requires_consent: true,
          },
        },
        mcp_servers: {
          tablepass: {
            url: RESTAURANT_MCP_URL,
            description: "Live DineBook restaurant list, menus, availability, and reviews.",
            allowed_tools: ["search_restaurants", "search_menu", "check_table_availability", "get_review_summary"],
            allow_writes: false,
          },
        },
      });
    }

    if (method === "GET" && url.pathname === "/mcp") {
      return sendJson(res, 200, {
        service: "veranda-house-mcp",
        protocol: "mcp-jsonrpc-2.0",
        endpoint: `${PUBLIC_ORIGIN}/mcp`,
        note: "MCP JSON-RPC expects POST /mcp with method='tools/list' or method='tools/call'.",
        example: { jsonrpc: "2.0", id: 1, method: "tools/list" },
        tools: [{ name: "list_suites", isWriteOperation: false, description: "List Veranda House suites and INR rates." }],
      });
    }

    if (method === "POST" && url.pathname === "/mcp") {
      const body = await readJson(req);
      const id = body.id ?? 1;
      if (body.method === "tools/list") {
        return sendJson(res, 200, { jsonrpc: "2.0", id, result: { tools: [{ name: "list_suites", isWriteOperation: false, description: "List Veranda House suites and INR rates." }] } });
      }
      if (body.method === "tools/call") {
        return sendJson(res, 200, { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify({ suites: SUITES }) }] } });
      }
    }

    if (method === "GET" && url.pathname === "/api/health") {
      return sendJson(res, 200, {
        service: "veranda-house-standalone",
        status: "ok",
        wwawProfile: WWAW_SPEC_PROFILE,
        manifestUrl: `${PUBLIC_ORIGIN}/.well-known/agent-manifest.json`,
        partnerManifestUrl: RESTAURANT_MANIFEST_URL,
        agentmeshConfigured: Boolean(process.env.AGENTMESH_API_KEY?.trim()),
      });
    }

    if (method === "GET" && url.pathname === "/api/overview") {
      return sendJson(res, 200, {
        property: PROPERTY,
        suites: SUITES,
        guest,
        stays,
        tickets,
        linkedDiningReservations,
        wwaw: {
          manifestUrl: `${PUBLIC_ORIGIN}/.well-known/agent-manifest.json`,
          linksUrl: `${PUBLIC_ORIGIN}/networks/${NETWORK_SLUG}/${NETWORK_VERSION}/links.json`,
          partnerManifestUrl: RESTAURANT_MANIFEST_URL,
        },
      });
    }

    if (method === "POST" && url.pathname === "/api/stays") {
      const body = await readJson(req);
      const suite = SUITES.find((s) => s.id === String(body.suiteId ?? "")) ?? SUITES[0]!;
      const nights = Math.max(1, Number(body.nights ?? 2));
      const subtotal = suite.nightlyInr * nights;
      const totalInr = subtotal + Math.round(subtotal * 0.18);
      const created = {
        id: crypto.randomUUID(),
        code: `VH-${Math.floor(1000 + Math.random() * 8999)}`,
        suiteName: suite.name,
        guestName: String(body.guestName ?? guest.name).trim() || guest.name,
        checkIn: String(body.checkIn ?? new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)),
        checkOut: String(body.checkOut ?? new Date(Date.now() + (nights + 1) * 86_400_000).toISOString().slice(0, 10)),
        nights,
        totalInr,
        status: "confirmed",
      };
      stays.unshift(created);
      return sendJson(res, 201, { stay: created });
    }

    if (method === "POST" && url.pathname === "/api/tickets") {
      const body = await readJson(req);
      const created = {
        id: crypto.randomUUID(),
        code: `FD-${Math.floor(110 + Math.random() * 880)}`,
        category: String(body.category ?? "EV Dinner Shuttle"),
        notes: String(body.notes ?? "").trim(),
        status: "open",
      };
      tickets.unshift(created);
      return sendJson(res, 201, { ticket: created });
    }

    if (method === "GET" && url.pathname === "/api/dining/partners") {
      try {
        const resList = await callRestaurantMcp("search_restaurants", { wwawOnly: true });
        return sendJson(res, 200, { online: true, restaurants: resList.restaurants ?? [] });
      } catch (err) {
        return sendJson(res, 200, { online: false, error: err instanceof Error ? err.message : "DineBook offline", restaurants: [] });
      }
    }

    if (method === "POST" && url.pathname === "/api/dining/book") {
      const body = await readJson(req);
      if (body.writeConfirmed !== true) return sendJson(res, 422, { error: "writeConfirmed=true is required." });
      const idempotencyKey = typeof body.idempotencyKey === "string" && body.idempotencyKey ? body.idempotencyKey : crypto.randomUUID();
      const mcp = await callRestaurantMcp("create_reservation", {
        restaurantSlug: String(body.restaurantSlug ?? "saffron-ember"),
        guestName: String(body.guestName ?? guest.name),
        partySize: Number(body.partySize ?? 2),
        date: String(body.date ?? new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)),
        timeSlot: String(body.timeSlot ?? "19:30"),
        zone: String(body.zone ?? "patio"),
        dietaryNotes: String(body.dietaryNotes ?? guest.dietary.join(", ")),
        occasion: "Palm Courtyard Hotel Guest",
        source: "hotel_concierge_mcp",
        writeConfirmed: true,
        idempotencyKey,
      });
      const reservation = mcp.reservation as Record<string, unknown>;
      if (!mcp.duplicate && reservation) linkedDiningReservations.unshift(reservation);
      return sendJson(res, 201, { ok: true, reservation, duplicate: Boolean(mcp.duplicate), strippedFields: ["roomNumber", "email", "phone", "folioId"] });
    }

    if (method === "GET" && url.pathname === "/api/concierge/status") {
      let partnerOnline = false;
      try {
        const r = await fetch(RESTAURANT_MANIFEST_URL);
        partnerOnline = r.ok;
      } catch { partnerOnline = false; }
      return sendJson(res, 200, {
        agentmeshConfigured: Boolean(process.env.AGENTMESH_API_KEY?.trim()),
        runtimeUrl: AGENTMESH_RUNTIME_URL,
        networkSlug: AGENTMESH_NETWORK_SLUG,
        partnerOnline,
      });
    }

    if (method === "POST" && url.pathname === "/api/concierge/chat") {
      const body = await readJson(req);
      const message = String(body.message ?? "").trim();
      const apiKey = (typeof req.headers["x-agentmesh-key"] === "string" ? req.headers["x-agentmesh-key"].trim() : "") || process.env.AGENTMESH_API_KEY?.trim() || "";
      if (!apiKey) {
        return sendJson(res, 503, {
          mode: "unavailable",
          error: "AGENTMESH_API_KEY is not configured on Palm Courtyard Hotel server.",
          hint: "Add AGENTMESH_API_KEY to apps/veranda-hotel/.env, or run the live DineBook Bridge (no LLM).",
          canUseLocalBridge: true,
        });
      }
      const started = Date.now();
      try {
        const resp = await fetch(`${AGENTMESH_RUNTIME_URL}/v1/execute`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({
            networkSlug: AGENTMESH_NETWORK_SLUG,
            input: `THE VERANDA HOUSE SUITES:\n${SUITES.map((s) => `- ${s.name}: ₹${s.nightlyInr}/night`).join("\n")}\nUSER QUESTION: ${message}`,
            modelTier: "primary",
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
        if (!resp.ok) {
          return sendJson(res, 503, {
            mode: "unavailable",
            error: String(data.message ?? data.error ?? `HTTP ${resp.status}`),
            hint: `Ensure "${AGENTMESH_NETWORK_SLUG}" is published in AgentMesh.`,
            canUseLocalBridge: true,
          });
        }
        return sendJson(res, 200, {
          mode: "agentmesh",
          reply: String(data.output ?? data.result ?? ""),
          latencyMs: Date.now() - started,
        });
      } catch (err) {
        return sendJson(res, 503, {
          mode: "unavailable",
          error: err instanceof Error ? err.message : "AgentMesh unreachable.",
          canUseLocalBridge: true,
        });
      }
    }

    if (method === "POST" && url.pathname === "/api/concierge/bridge") {
      const body = await readJson(req);
      const q = String(body.message ?? "").toLowerCase();
      const dietary = q.includes("vegan") ? "vegan" : q.includes("gluten") ? "gluten_free" : q.includes("veg") ? "vegetarian" : "all";
      const restRes = (await callRestaurantMcp("search_restaurants", {
        ...(dietary !== "all" ? { dietary } : {}),
        wwawOnly: true,
      })) as { restaurants?: Array<Record<string, unknown>> };
      const restaurants = (restRes.restaurants ?? []).slice(0, 4);
      return sendJson(res, 200, {
        mode: "local_bridge",
        reply: `Palm Courtyard Hotel stripped room ${guest.roomNumber} & folio ${guest.folioId}, queried DineBook over WWAW/MCP, and found ${restaurants.length} partner restaurant(s) within minutes of the hotel.`,
        restaurants,
        strippedFields: ["roomNumber", "email", "phone", "folioId"],
      });
    }

    return sendJson(res, 404, { error: "NOT_FOUND" });
  } catch (err) {
    return sendJson(res, 400, { error: err instanceof Error ? err.message : "Bad request" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Palm Courtyard Hotel (Standalone) API listening on http://${HOST}:${PORT}`);
  console.log(`  WWAW Manifest: ${PUBLIC_ORIGIN}/.well-known/agent-manifest.json`);
  console.log(`  Partner DineBook: ${RESTAURANT_MANIFEST_URL}`);
});
