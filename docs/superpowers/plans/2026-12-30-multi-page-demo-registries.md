# Multi-Page Consumer Demo Ecosystem Implementation Plan

> **For agentic workers:** Implementing natively in this session per user's explicit request to build the approved spec (`Yes now make @[...]`). Use `charles-polish` rules on every UI component and verify visually at `1440px` and `390px`.

**Goal:** Build 3 distinct, consumer-grade, multi-page demo web apps — **TablePass** (restaurant registry), **Veranda Stays** (hotel registry), and **The Veranda House** (standalone flagship hotel) — powered by AgentMesh `POST /v1/execute` (DeepSeek), real Bengaluru-grounded data, INR (`₹`) pricing, bespoke local photography, and real cross-origin WWAW/MCP reservation booking.

**Architecture:** Three standalone workspaces (`apps/restaurant`, `apps/hotel`, `apps/veranda-hotel`), each bundling a Node HTTP backend (`:6101`, `:6102`, `:6103`) exposing REST + WWAW MVP 0.3 + MCP JSON-RPC + server-side AgentMesh proxy (`/api/concierge/chat` & `/api/concierge/bridge`) and a Vite + React 19 + Tailwind v4 frontend (`:5181`, `:5182`, `:5183`) with a lightweight History API `useRouter` hook. A helper script (`scripts/seed-demo-agents.mjs`) publishes the 3 AgentMesh networks via the Control Plane API so users only need to fill `.env` keys.

**Tech Stack:** React 19, Vite 6, Tailwind CSS v4, TypeScript, Lucide React, Node HTTP, AgentMesh `POST /v1/execute`, WWAW MVP 0.3, JSON-RPC MCP.

**Spec:** `docs/superpowers/specs/2026-12-30-multi-page-demo-registries-design.md`

## Global Constraints
- Primary currency: **INR (`₹`)** across all Bengaluru venues (with approximate USD note on booking totals).
- Keep `AGENTMESH_API_KEY` strictly server-side (read from `.env` in each demo backend); never bundle or store it in browser `localStorage`.
- Hard PII (`roomNumber`, `email`, `phone`, `folioId`, `paymentMethod`) is permanently locked in `sly_data` (never leaves hotel origin); only non-PII preferences (`dietary`, `budget`, `partySize`, `preferredNeighborhood`) are user-toggleable.
- Zero broken external image URLs — all images served from local `public/images/*.png`.
- Preserve WWAW MVP 0.3 schema compatibility (`AgentManifestSchema` & `LinksManifestSchema` in `packages/shared/src/wwaw.ts`).
- Do NOT commit or push git changes unless explicitly asked.
- Distinct visual themes:
  - **TablePass (`:5181`):** Dark espresso charcoal (`#110e0c`), saffron amber (`#e5a952`), terracotta (`#c8633e`), cream (`#f5efe6`), `Cormorant Garamond` + `Inter`.
  - **Veranda Stays (`:5182`):** Deep slate-navy (`#0e1319`), champagne sand (`#d6b77f`), sage (`#82b3a4`), ivory (`#f4f1ea`), `Playfair Display` + `Inter`.
  - **The Veranda House (`:5183`):** Warm stone-ivory light editorial (`#f6f3ed`), white cards (`#ffffff`), forest-charcoal ink (`#1c2623`), antique brass (`#8b6f47`), botanical green (`#3e6b5c`), `Playfair Display` + `Inter`.

## Review Focus
1. **Unconfigured AgentMesh key / runtime offline:** `POST /api/concierge/chat` must return HTTP `503` with `{ mode: "unavailable", error, hint }` (never silent fake AI output), and UI must clearly offer the labeled **Local Cross-Origin Bridge (No LLM)** fallback.
2. **Cross-origin booking idempotency & privacy:** Calling `create_reservation` twice with the same `idempotencyKey` from either hotel app to `:6101/mcp` must return the exact same reservation without duplicating, and `roomNumber`/`email`/`folioId` must never appear in outbound payloads.
3. **Invalid / unknown venue slug or booking date edge cases:** `/restaurants/missing`, `/hotels/missing`, or check-out <= check-in must show friendly error states (never white-screen crash or negative stay total).
4. **SPA refresh & deep links:** Refreshing `/restaurants/toit`, `/book/saffron-ember`, `/profile`, or `/concierge` must serve `index.html` cleanly in Vite.
5. **Responsive & keyboard parity:** All 3 apps must be clean at `1440px` and `390px` with ≥4.5:1 text contrast, visible focus rings, `tabular-nums` prices/ratings, and `prefers-reduced-motion` support.

---

### Task 1: Generate Local Editorial Photography Assets
- Save crisp photorealistic PNGs into:
  - `apps/restaurant/frontend/public/images/` (8 venues)
  - `apps/hotel/frontend/public/images/` (7 hotels)
  - `apps/veranda-hotel/frontend/public/images/` (reuse `veranda-house.png` + 3 suite/pool/dining photos)

### Task 2: Upgrade `TablePass` (`apps/restaurant`, `:5181` / `:6101`)
- Expand `backend/data.ts` to 8 real Bengaluru venues (INR `₹` menus, tables, reviews, personas *Aarav Mehta* & *Riya Nair*, saved favorites, reservations).
- Upgrade `backend/server.ts` with full REST CRUD, user profile & favorites API, per-venue WWAW manifests (`/.well-known/venues/:slug/agent-manifest.json`), `links.json` peers, idempotent MCP `create_reservation`, `GET /api/concierge/status`, `POST /api/concierge/chat` (AgentMesh `POST /v1/execute` proxy with catalog snapshot + last 6 turns + entity card matching), and `POST /api/concierge/bridge`.
- Add `apps/restaurant/.env.example`.
- Build 6-page frontend (`useRouter.ts`, `api.ts`, `components/`, `App.tsx`): Home, Directory, Detail, Booking (confirmation ticket), Profile (personas, bookings, favorites, reviews, privacy toggles), AI Concierge + floating drawer + discreet *Powered by AgentMesh* modal.

### Task 3: Upgrade `Veranda Stays` (`apps/hotel`, `:5182` / `:6102`)
- Expand `backend/data.ts` to 7 real Bengaluru hotels (INR `₹` rooms, amenities, reviews, personas *Aarav Mehta* & *Riya Nair*, bookings, concierge tickets, favorites).
- Upgrade `backend/server.ts` with full REST CRUD, user profile & favorites API, live TablePass discovery, **real confirmed cross-origin MCP reservation booking (`POST /api/partners/dining/book` → `POST :6101/mcp create_reservation`)**, `GET /api/concierge/status`, `POST /api/concierge/chat`, and `POST /api/concierge/bridge`.
- Add `apps/hotel/.env.example`.
- Build 6-page frontend matching the slate-navy/champagne/sage aesthetic with Home, Directory, Detail, Booking (dynamic nights × rate + add-ons), Profile, AI Concierge + floating drawer + confirmed partner dining booking modal.

### Task 4: Create Standalone Flagship Hotel `The Veranda House` (`apps/veranda-hotel`, `:5183` / `:6103`)
- Register `"apps/veranda-hotel"` in root `package.json`.
- Create `package.json`, `scripts/dev.mjs`, `.env.example`, `backend/{tsconfig.json,data.ts,server.ts}` exposing WWAW `veranda-concierge`, MCP tools, stays/tickets/guest portal API, live *Saffron & Ember* / **TablePass** cross-origin discovery + confirmed MCP booking, and AgentMesh proxy.
- Create warm stone-ivory light editorial frontend with Home, Rooms & Suites, Partner Dining (*Saffron & Ember* chain & live TablePass picks), Book a Stay, Guest Portal (`/profile`), In-Stay AI Concierge (`/concierge` + floating drawer).

### Task 5: AgentMesh Seed Script & Root Workspace Hygiene
- Add `scripts/seed-demo-agents.mjs` (publishes `saffron-concierge`, `veranda-stays-concierge`, and `veranda-concierge` via AgentMesh Control Plane API using user-supplied credentials/env) and update docs/READMEs.

### Task 6: Verification & `charles-polish` Visual Audit
- Run `npm install`, `typecheck`, and `vite build` for all 3 apps.
- Run comprehensive live multi-origin smoke test spawning all 3 backends (`:6101`, `:6102`, `:6103`) + mocked AgentMesh `/v1/execute` server to verify schemas, filters, booking idempotency, PII stripping, real cross-origin MCP table reservation appearing on TablePass, and `503` unconfigured behavior.
- Inspect live rendered pages at `1440px` and `390px` (via Chrome / browser check) and polish any visual/state defect found.
