# AgentMesh Video — Verified Facts Sheet (`video/facts.md`)

Every string, number, route, port, and API name shown on screen MUST trace back to a repository file listed below. No invented metrics, user counts, or fake benchmarks.

| On-screen fact / claim | Source file |
| --- | --- |
| Project name: `AgentMesh` | `README.md` line 1 |
| Tagline: `Open multi-agent marketplace and hosting infrastructure` | `README.md` line 3 |
| Hero headline: `Publish multi-agent networks once. Run them anywhere.` | `docs/LANDING_PAGE_SPEC.md` line 90 |
| Spec alignment: `WWAW MVP 0.3`, `Neuro SAN`, `nsDeploy`, `MCP` | `README.md` line 3 |
| Quick start command: `npm start` (starts API `:4000`, Hosted Runtime `:4100`, Web `:5173`) | `README.md` line 31–33 |
| Manifest endpoint: `/.well-known/agent-manifest.json` (`200 OK · CORS *`) | `README.md` line 92, `docs/DEMO_SAMPLE_WEBSITES.md` line 206–215 |
| Peer link format: `peer:<alias>` via `links.json` | `README.md` line 5, 118 |
| Three visibility modes: `public`, `discoverable`, `private` | `README.md` line 98–103 |
| Free local pricing: `0 MESH` in Browser Local (BYOK, key in memory only) | `README.md` line 101, 115 |
| Patch version bump on price change: `v1.0.0` → `v1.0.1` (`409 PRICE_LOCKED_FOR_VERSION`) | `README.md` line 105 |
| Credit unit: `1 MESH = 1,000,000 microcredits` (`$1.00 = 10 MESH`, `$0.10 / MESH`) | `README.md` line 107, `docs/DYNAMIC_PRICING_PLAN.md` line 9 |
| Profit margin floor: `1.45×` default markup (hard floor `1.05×`) | `README.md` line 106, `docs/DYNAMIC_PRICING_PLAN.md` line 44–50 |
| Creator commission default: `15%` platform commission (`85%` net to creator) | `docs/DYNAMIC_PRICING_PLAN.md` line 59–61 |
| Atomic billing cycle: `Reserve-Max → Capture-Actual → Refund-Unused` | `README.md` line 106, `docs/DYNAMIC_PRICING_PLAN.md` line 68 |
| Multi-creator settlement: when Agent A calls Paid Agent B, both Creator A and Creator B get paid | `README.md` line 120 |
| Playground URL pattern: `/playground/<threadId>` (History, Chat, Chat Settings panels) | `README.md` line 111–115 |
| Runtime toggle: `Browser` vs `Hosted` | `README.md` line 115 |
| Security guards: `PEER_CYCLE`, `PEER_FORBIDDEN`, SSRF guard, `sly_data` stripping, origin consent | `README.md` line 119–120 |
| Model tiers: `primary` (`deepseek-flash`), `premium` (`openai/gpt-oss-120b`), `byok` | `docs/DYNAMIC_PRICING_PLAN.md` line 18–22 |
| Demo Site 1 name: `DineBook` (`apps/restaurant`, frontend `:5181`, backend `:6101`) | `apps/restaurant/backend/data.ts` line 125, `apps/restaurant/scripts/dev.mjs` line 11–12 |
| Demo Site 1 flagship venue: `Saffron & Ember` (`4.7★`, `₹2,600 for two`, Indiranagar, `peerAlias: saffron_ember`) | `apps/restaurant/backend/data.ts` line 133–164 |
| Demo Site 1 venues: 8 Bengaluru restaurants (`Saffron & Ember`, `Toit`, `Truffles`, `The Fatty Bao`, `Glen's Bakehouse`, `Burma Burma`, `Chianti`, `Vidyarthi Bhavan`) | `docs/superpowers/specs/2026-12-30-multi-page-demo-registries-design.md` line 102–110 |
| Demo Site 2 name: `Palm Courtyard Hotel` (`apps/veranda-hotel`, frontend `:5183`, backend `:6103`) | `apps/veranda-hotel/backend/server.ts` line 37, line 24 |
| Demo Site 2 demo guest: `Aarav Mehta`, `Veranda Terrace Suite`, `roomNumber: 402`, `folioId: FOL-8841` | `apps/veranda-hotel/backend/server.ts` line 54–62 |
| Stripped private fields (`sly_data`): `roomNumber`, `email`, `phone`, `folioId`, `paymentMethod` | `docs/superpowers/specs/2026-12-30-multi-page-demo-registries-design.md` line 77 |
| Shareable preferences: `dietary`, `budget`, `partySize`, `preferredNeighborhood` | `docs/superpowers/specs/2026-12-30-multi-page-demo-registries-design.md` line 78 |
| Cross-origin MCP booking tool: `create_reservation` (`writeConfirmed: true`, `idempotencyKey`) | `docs/superpowers/specs/2026-12-30-multi-page-demo-registries-design.md` line 36 |
| Hosted execute endpoint: `POST /v1/execute` | `apps/web/src/components/LandingPage.tsx` line 46–55 |
