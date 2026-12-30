# Design Doc: Multi-Page Consumer Demo Ecosystem (`TablePass`, `Veranda Stays` & `The Veranda House`)

**Date:** 2026-12-30  
**Status:** Draft — updated after builder review, awaiting approval  
**Approach:** A — Full multi-page consumer apps powered by AgentMesh Hosted API (`POST /v1/execute`), real Bengaluru-grounded datasets, real cross-origin MCP reservation booking, and local generated photography.

---

## 1. Intent & Why

For the hackathon demo, judges should see believable, consumer-grade websites powered behind the scenes by **AgentMesh's hosted DeepSeek API (`POST /v1/execute`)** and WWAW MVP 0.3 cross-origin agent federation:

1. **`TablePass` (`apps/restaurant`, `:5181` / `:6101`)** — Full **restaurant registry & booking website** featuring 8 real Bengaluru venues (including the *Saffron & Ember* flagship restaurant chain with multiple Indiranagar/Lavelle/Koramangala spots plus *Toit*, *Truffles*, *The Fatty Bao*, *Glen's Bakehouse*, *Burma Burma*, *Chianti*, and *Vidyarthi Bhavan*).
2. **`Veranda Stays` (`apps/hotel`, `:5182` / `:6102`)** — Full **hotel registry & booking website** featuring 7 real Bengaluru boutique and luxury hotels (*The Veranda House*, *The Oberoi MG Road*, *The Leela Palace*, *Conrad Bengaluru*, *The Paul Bangalore*, *The Park Bangalore*, and *The Pentouz Lavelle Road*).
3. **`The Veranda House` (`apps/veranda-hotel`, `:5183` / `:6103`)** — **Standalone flagship hotel website** for a single boutique property whose guest concierge coordinates directly with the *Saffron & Ember* restaurant chain and **TablePass** registry across origins (menu/allergen lookup, reviews, `sly_data` privacy stripping, and real confirmed table bookings via MCP!).

### Why a Mixture of AI Agents Matters (The Hackathon Pitch)
- **Within one restaurant (*intra-site specialists*):** `menu_guide` (allergens/pairings) + `reservation_desk` (zones/slots) + `review_analyst` (noise/vibe) coordinate behind a single chat box.
- **Across multiple restaurants (*peer overflow & comparison*):** If one restaurant is full or lacks dietary options, its agent queries connected peer restaurants on TablePass via `links.json` instead of losing the diner — and diners browsing TablePass compare multiple venues in one chat.
- **Across industries (*standalone hotel ↔ restaurant chain & registry*):** A guest at **The Veranda House** asks *"Where should I eat tonight?"* — the hotel keeps private guest data (`roomNumber`, `email`, `phone`, `folioId`, `paymentMethod`) strictly locked inside `sly_data`, discovers TablePass / *Saffron & Ember*, returns live options, and books the chosen table via MCP (`create_reservation`) after explicit guest confirmation.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **6 real URL-routed consumer pages** (History API `useRouter`, refresh & back/forward safe) on both registries (`TablePass` and `Veranda Stays`):
  1. `/` — Editorial Home (hero search bar, curated collections, trending cards, AI concierge CTA)
  2. `/restaurants` or `/hotels` — Filterable Registry Directory (search, neighborhood, cuisine/type, dietary/amenities, price band, rating, sort)
  3. `/restaurants/:slug` or `/hotels/:slug` — Venue Detail Page (photo gallery, story, menu or rooms, reviews + write-a-review form, sticky booking card, *"Ask AI about this place"*)
  4. `/book/:slug` — Dedicated Booking Flow & Confirmation Ticket (`TP-XXXX` / `VS-XXXX`)
  5. `/profile` — User Account & Preferences (2 demo personas: *Aarav Mehta* & *Riya Nair*, editable preferences, saved favorites, upcoming/past bookings with cancel, reviews, and AI Privacy Controls)
  6. `/concierge` (+ persistent floating AI drawer on every page) — Customer AI Concierge backed by AgentMesh `POST /v1/execute`
- **Dedicated multi-page standalone hotel website** (`The Veranda House`, `apps/veranda-hotel`): Home, Rooms & Suites, Dining Partner (*Saffron & Ember* chain & TablePass live picks), Book a Stay, Guest Portal (`/profile` with stay pass, concierge tickets, linked restaurant reservations & privacy boundary), and In-Stay AI Concierge (`/concierge` + floating drawer).
- **Real cross-origin confirmed booking:** From either *Veranda Stays* or *The Veranda House*, clicking **Confirm Reservation** on a recommended TablePass venue executes `POST :6101/mcp` (`create_reservation`) with `writeConfirmed: true` and an `idempotencyKey`, so the reservation immediately appears in **both** the hotel's Guest Portal and TablePass's `/profile`!
- **Server-side AgentMesh API integration:** Each demo backend reads `.env` keys (`AGENTMESH_RUNTIME_URL`, `AGENTMESH_API_KEY`, `AGENTMESH_NETWORK_SLUG`) safely server-side, proxies `POST /api/concierge/chat` → `POST ${AGENTMESH_RUNTIME_URL}/v1/execute` (`modelTier: "primary"`, DeepSeek), and provides a clearly labeled **Local Cross-Origin Bridge (No LLM)** button when AgentMesh isn't running or keys aren't filled yet.
- **Easy key setup & seeding:** Provide `.env.example` in all 3 demo apps + a helper script (`scripts/seed-demo-agents.mjs`) that publishes `saffron-concierge`, `veranda-concierge`, and `veranda-house-concierge` to AgentMesh via its API (no core MongoDB schema changes).
- **Primary currency: INR (`₹`)** across all Bengaluru venues (with approximate USD helper tooltip on stay/booking totals where useful).
- **Offline-safe bespoke photography:** Generate crisp local images via `image-generator` stored directly inside each app's `public/images/` folder (zero broken external URLs, watermarks, or CORS issues during the hackathon).
- **Preserve WWAW MVP 0.3 & MCP contracts** (`/.well-known/agent-manifest.json`, `network.json`, `links.json`, `/mcp`), tucked cleanly under a discreet *"Powered by AgentMesh"* drawer instead of cluttering consumer heroes.
- **Apply `charles-polish`** across hierarchy, states (empty/loading/error/success), contrast (≥4.5:1 text, ≥3:1 UI), `tabular-nums`, hit areas (≥40px desktop), `prefers-reduced-motion`, responsive layouts (`1440px` & `390px`), and frame-by-frame Chrome visual checks.

### Non-Goals
- Real Stripe/card payments inside the 3 demo apps (reservations are free simulated bookings).
- Modifying AgentMesh's core MongoDB schema or billing formulas.
- Production OAuth inside the demo sites (instant demo persona switcher keeps hackathon demos frictionless).

### Anti-Goals
- **No dev-harness clutter on consumer pages.** Manifest JSON, checksums, and `sly_data` traces stay inside secondary collapsible drawers.
- **No silent fake AI responses.** If `AGENTMESH_API_KEY` isn't filled or runtime is offline, return HTTP `503` with clear setup hint + explicit *"Local Bridge (No LLM)"* toggle.
- **No broken external image URLs.** All imagery is served locally from `/images/*.png`.

---

## 3. Architecture & Ports

| App | Role | Frontend | Backend / WWAW / MCP | Default Network Slug |
| --- | --- | --- | --- | --- |
| `apps/restaurant` | **TablePass** — Full restaurant registry + *Saffron & Ember* chain | `http://localhost:5181` | `http://localhost:6101` | `saffron-concierge` (+ per-venue manifests for peers) |
| `apps/hotel` | **Veranda Stays** — Full hotel registry | `http://localhost:5182` | `http://localhost:6102` | `veranda-stays-concierge` |
| `apps/veranda-hotel` | **The Veranda House** — Standalone flagship hotel | `http://localhost:5183` | `http://localhost:6103` | `veranda-concierge` |
| AgentMesh | Control Plane & Hosted Runtime (DeepSeek) | `:5173` | `:4000` / `:4100` | executes `POST /v1/execute` |

### AgentMesh Chat Contract (Resolved from Builder Check)
- **Live catalog injection:** Since `hosted-runtime` doesn't call external MCP URLs directly during LLM orchestration, each demo backend builds a concise live snapshot of venues, menu/room pricing (in `₹`), open slots, and review highlights and appends it to `input` alongside the user message.
- **Multi-turn history:** Flatten the last 6 conversation turns into the single `input` string (matching `ExecuteRequestSchema`'s `.strict()` schema).
- **Structured recommendation cards:** Match venue/dish/room names mentioned in DeepSeek's response against the live catalog to attach rich clickable venue cards and *Book* / *Ask* CTAs automatically (zero brittle JSON-parsing crashes).
- **Privacy Controls (`/profile`):**
  - **Locked private (`sly_data`, never sent cross-origin):** `roomNumber`, `email`, `phone`, `folioId`, `paymentMethod`.
  - **User-toggleable preferences:** `dietary`, `budget`, `partySize`, `preferredNeighborhood`.
- **Per-venue WWAW manifests on TablePass (`:6101`):** Expose both the flagship `/.well-known/agent-manifest.json` (`saffron-concierge`) and per-venue manifests under `/.well-known/venues/:slug/agent-manifest.json` for connected partner venues (*Saffron & Ember*, *Toit*, *The Fatty Bao*, *Burma Burma*) linked from `links.json`.

### Key Environment Variables (`.env.example` in all 3 apps)
```env
AGENTMESH_RUNTIME_URL=http://127.0.0.1:4100
AGENTMESH_API_KEY=am_live_your_key_here
AGENTMESH_NETWORK_SLUG=...
```
*(API keys stay strictly server-side; never exposed in browser bundles or `localStorage`.)*

---

## 4. Distinct Visual Identities
- **TablePass (`apps/restaurant`):** Espresso charcoal (`#110e0c`), walnut surface (`#1a1512`), saffron amber (`#e5a952`), terracotta (`#c8633e`), cream (`#f5efe6`). Fonts: `Cormorant Garamond` + `Inter` + `JetBrains Mono`.
- **Veranda Stays (`apps/hotel`):** Deep slate-navy (`#0e1319`), slate surface (`#151c25`), champagne sand (`#d6b77f`), sage (`#82b3a4`), ivory (`#f4f1ea`). Fonts: `Playfair Display` + `Inter` + `JetBrains Mono`.
- **The Veranda House (`apps/veranda-hotel`):** Warm stone-ivory light editorial hospitality look (`#f6f3ed` ground, `#ffffff` crisp cards, `#1c2623` deep forest-charcoal ink, `#8b6f47` antique brass accent, `#3e6b5c` botanical green) — gives the standalone boutique hotel an unmistakable luxury brand feel distinct from *both* dark-mode registries and from AgentMesh! Fonts: `Playfair Display` + `Inter` + `JetBrains Mono`.

---

## 5. Datasets & Local Images

### TablePass (`apps/restaurant`, 8 venues, INR `₹`)
1. *Saffron & Ember — 12th Main Indiranagar* (Flagship chain · Wood-Fired & Wine Bar · `wwawConnected`)
2. *Toit* (Indiranagar · Microbrewery & Pizza · 4.4★ · `₹2,200` for two · `wwawConnected`)
3. *Truffles* (Indiranagar · Burgers & Diner · 4.3★ · `₹950` for two)
4. *The Fatty Bao* (Indiranagar · Modern Pan-Asian & Sushi · 4.3★ · `₹1,800` for two · `wwawConnected`)
5. *Glen's Bakehouse* (Indiranagar · Bakery & Desserts · 4.4★ · `₹850` for two)
6. *Burma Burma* (Indiranagar · Vegetarian Burmese · 4.5★ · `₹1,700` for two · `wwawConnected`)
7. *Chianti* (Indiranagar · Regional Italian · 4.4★ · `₹1,900` for two)
8. *Vidyarthi Bhavan* (Basavanagudi · Heritage South Indian · 4.6★ · `₹350` for two)

### Veranda Stays (`apps/hotel`, 7 venues, INR `₹`)
1. *The Veranda House* (Indiranagar · Boutique Courtyard · `₹13,500/night` · `wwawConnected`)
2. *The Oberoi, Bengaluru* (MG Road · Garden Luxury · 4.8★ · `₹24,000/night`)
3. *The Leela Palace* (Old Airport Rd · Heritage Palace · 4.7★ · `₹28,500/night`)
4. *Conrad Bengaluru* (Ulsoor · Lakeview Contemporary · 4.6★ · `₹16,500/night`)
5. *The Paul Bangalore* (Domlur · All-Suite Boutique · 4.5★ · `₹12,800/night`)
6. *The Park, Bangalore* (Off MG Road · Design Boutique · 4.3★ · `₹11,200/night`)
7. *The Pentouz* (Lavelle Road · Penthouse Boutique · 4.5★ · `₹14,900/night`)

### Generated Photography (`image-generator`)
- `apps/restaurant/frontend/public/images/`: 8 restaurant hero images
- `apps/hotel/frontend/public/images/`: 7 hotel hero images
- `apps/veranda-hotel/frontend/public/images/`: reuses `veranda-house.png` + generates 3 bespoke suite/courtyard/dining photos so the standalone hotel feels deeply editorial.

---

## 6. Verification Plan
1. `typecheck` and `vite build` clean for `@agentmesh/restaurant`, `@agentmesh/hotel`, and `@agentmesh/veranda-hotel`.
2. Automated cross-origin smoke test spawning all 3 backends together:
   - Schema validation of all WWAW manifests and `links.json` against `@agentmesh/shared`
   - Directory filters, detail pages, user profile updates & favorites, review creation
   - Real cross-origin MCP reservation write from **The Veranda House (`:6103`)** → **TablePass (`:6101/mcp create_reservation`)** with `writeConfirmed: true` + idempotency key, confirming the booking appears in **both** systems and that PII (`roomNumber`, `email`, `folioId`) is stripped
   - `POST /api/concierge/chat` graceful `503` without key + forwarding test against mocked `POST /v1/execute` verifying `Authorization: Bearer` header & payload
3. Visual verification via Chrome / `/browser` (and `charles-polish` rules) at `1440px` and `390px` across all pages and key interactive flows, confirming zero console errors, crisp local images, strong contrast, and clean motion/states.

---

## 7. Calls Made (Check While Reading)
- Kept all 3 demo backends **in-memory** so they boot cleanly without requiring MongoDB for demo browsing.
- Used a lightweight custom `History API` router (`useRouter.ts`) instead of adding `react-router-dom`.
- Defaulted to **INR (`₹`) primary currency** across all 3 Bengaluru sites.
- Enabled **real confirmed cross-origin MCP booking** (`create_reservation`) from both hotel apps into TablePass.
- Styled **The Veranda House** (standalone hotel) in a **warm stone-ivory light palette** so all 3 consumer apps feel like completely separate brands during the hackathon demo.
- Kept hard PII (`roomNumber`, `email`, `phone`, `folioId`, `paymentMethod`) permanently locked inside `sly_data`; only non-PII preferences are toggleable.
