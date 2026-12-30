# Verified On-Screen Facts (`video/facts.md`)

Every command, endpoint, port, price rule, and feature that may appear on screen in the 2-minute AgentMesh SaaS video, grounded strictly in this repository.

## Products & Live Stack
- **AgentMesh** — Open multi-agent marketplace and hosting infrastructure aligned with WWAW MVP 0.3, Neuro SAN HOCON/JSON, nsDeploy browser-runtime principles, and MCP. (`README.md:1-5`)
- **Single startup command:** `npm start` launches Control Plane API (`:4000`), Hosted Runtime (`:4100`), and Web UI (`:5173`). (`README.md:29-31`)
- **Repository:** `https://github.com/Saksham-Chhabra/agentmesh` (`git remote -v`)
- **Database:** MongoDB (`agentmesh` DB — collections include `networks`, `network_versions`, `demo_concierge_messages`). (`apps/backend/db/`, `apps/hotel/backend/chat-store.ts`)
- **Primary LLM tier:** DeepSeek (`DEEPSEEK_API_KEY` server-side only; `POST /v1/execute` on `:4100`). (`README.md:72`, `apps/backend/hosted-runtime/src/app.ts`)

## Demo Websites Shown
- **DineBook** (`apps/restaurant`, `:5181` UI / `:6101` API & MCP) — Bengaluru restaurant registry with 8 venues (*Saffron & Ember*, *Toit*, *Truffles*, *The Fatty Bao*, *Glen’s Bakehouse*, *Burma Burma*, *Chianti*, *Vidyarthi Bhavan*), INR (`₹`) pricing, local photography, menus, bookings, reviews, MongoDB chat history. (`apps/restaurant/backend/data.ts`, `apps/restaurant/README.md`)
- **StayFinder** (`apps/hotel`, `:5182` UI / `:6102` API & MCP) — Bengaluru boutique & luxury hotel registry with 7 properties (*Palm Courtyard Hotel*, *The Oberoi*, *The Leela Palace*, *Conrad Bengaluru*, *The Paul*, *The Park*, *The Pentouz*), INR (`₹`) rates, MongoDB chat history, and cross-origin restaurant delegation + MCP booking. (`apps/hotel/backend/data.ts`, `apps/hotel/README.md`)

## Live MCP & Peer-to-Peer Endpoints
- DineBook MCP: `http://localhost:6101/mcp` (`GET` lists tools; `POST` JSON-RPC 2.0 `tools/list` & `tools/call`) — read tools: `search_restaurants`, `search_menu`, `check_table_availability`, `get_review_summary`; write tool: `create_reservation` (requires `writeConfirmed: true` + `idempotencyKey`). (`apps/restaurant/backend/server.ts`)
- StayFinder MCP: `http://localhost:6102/mcp` — read tools: `search_hotels`, `list_rooms`; write tool: `create_guest_request`. (`apps/hotel/backend/server.ts`)
- WWAW Discovery: `/.well-known/agent-manifest.json` + `/networks/<slug>/<version>/links.json` (`peers` + `mcp_servers`). (`packages/shared/src/wwaw.ts`)
- Studio UI: Visual **Live MCP servers (`mcp:<alias>`)** form with **Discover tools** button (`POST /api/v1/mcp-integrations/preview-discover`) + **Cross-origin peer links (`links.json`)**. (`apps/web/src/components/StudioView.tsx`)
- Real live agent slugs tested in this repo: `research-mesh` (`v1.0.4`, StayFinder hotel agent) delegating to `peer:rest` (`rest`, `v1.0.1`, DineBook restaurant agent). (`MongoDB agentmesh`)

## Security, Privacy & Monetization
- **Privacy boundary (`sly_data`):** Hard PII (`roomNumber`, `email`, `phone`, `folioId`, `paymentMethod`) is permanently stripped across origins. (`apps/hotel/backend/server.ts`, `apps/backend/hosted-runtime/src/orchestrator.ts`)
- **MCP guardrails:** `allow_writes: false` by default, `allowed_tools` allowlist, zero API keys or `sly_data` forwarded, production SSRF blocking, `MAX_MCP_RESULT_CHARS = 6000`. (`apps/backend/hosted-runtime/src/orchestrator.ts`)
- **Visibility & Pricing:**
  - `public` → free & open (`free_local`, runs in browser with caller's BYOK key, `0 MESH`)
  - `discoverable` → free, pay-per-execution, or monthly subscription (raw `network.json` returns `403` when paid)
  - `private` → hidden (`404`), ACL-invited teammates only, compute only (`README.md:107-116`, `apps/backend/api/src/routes/publish.ts`)
- **Billing & Revenue Split:** Integer microcredits (`1 MESH = 1,000,000 microcredits`). Cost-plus-margin compute floor (`1.45×` default) + reserve-max → capture-actual → refund-unused. Platform commission defaults to `15%` (`platform_commission_bps = 1500` in DB) and credits creator net share on nested peer calls via `settleDelegatedPeerFee`. (`README.md:116`, `apps/backend/hosted-runtime/src/app.ts`)
- **Payments:** Stripe Checkout with HMAC-SHA256 webhook verification (or `PAYMENT_MODE=simulated` in non-production demos). (`README.md:79-86`)

## Explicitly Excluded (Not Verified / Do Not Claim)
- No invented user counts, latency benchmarks, uptime SLAs, dollar revenue figures, or star counts.
- Any real latency/credit number shown on screen must come from an actual captured run or be labeled `demo run`.
