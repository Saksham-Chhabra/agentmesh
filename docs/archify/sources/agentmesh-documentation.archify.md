# How is AgentMesh architected, routed, and protected under load? {#agentmesh-docs}

AgentMesh runs as **two separate execution planes** backed by one control-plane API and ledger. Free public networks execute in the visitor's browser with zero platform credits. Private and paid networks execute on the authenticated Hosted Runtime with atomic credit holds and strict in-process rate limits.

- **Zero lock-in portability**: Studio authors Neuro SAN-compatible HOCON and publishes immutable JSON artifacts under `/.well-known/agent-manifest.json` with `Access-Control-Allow-Origin: *`.
- **Two backend Fastify 5 processes**: Control Plane API (`:4000`) handles auth, studio, publishing, billing, and MCP; Hosted Runtime (`:4100`) handles metered execution.
- **Backend-authoritative credits**: `1 MESH = 1,000,000` integer microcredits with atomic holds before LLM calls and automatic release on failure.
- **Known single-node limits**: Rate limits, concurrency caps (`16`), SQLite WAL, and local artifact disk storage live on one node today; Postgres DDL already exists for multi-node scaling.

@answer scope="Working tree · Node 22 · Fastify 5 · SQLite WAL · Vite React 19"
@meta locale=en style=product

## What parts make up AgentMesh? {#system-parts}

@architecture id=overview-map title="AgentMesh dual-plane topology"
| web | AgentMesh Web | frontend |
| browser_rt | Browser Runtime | frontend |
| api | Control Plane API | backend |
| hosted_rt | Hosted Runtime | backend |
| db | SQLite WAL Ledger | database |
| artifacts | Artifact Store | database |
| peer_sites | WWAW Peer Sites | external |
| llm | LLM Providers | cloud |
| mcp | MCP Servers | external |
| stripe | Stripe Payments | external |
| web > browser_rt | runs public JSON | default |
| web > api | REST + cookie | emphasis |
| web > hosted_rt | Bearer am_live_ | security |
| browser_rt > peer_sites | consent-gated GET | security |
| browser_rt > llm | direct BYOK SSE | dashed |
| api > db | SQLite writes | emphasis |
| api > artifacts | publish JSON | default |
| api > mcp | tools/list + call | security |
| api > stripe | Checkout session | emphasis |
| stripe > api | HMAC webhook | security |
| hosted_rt > db | reserve + settle | emphasis |
| hosted_rt > llm | completions | emphasis |

@steps id=overview-steps
| web | AgentMesh Web | React 19 SPA on `:5173`. Proxies `/api`, `/health`, `/.well-known`, and `/networks` to `:4000` in dev. | overview-map | web |
| browser_rt | Browser Runtime | Loads public manifests and runs delegation in-browser. Strips `sly_data` on cross-origin hops and holds BYOK keys in memory only. | overview-map | browser_rt |
| api | Control Plane API | Fastify 5 on `:4000`. Owns auth, RBAC, Studio CRUD, semver publishing, marketplace, Stripe webhooks, and MCP discovery. | overview-map | api |
| hosted_rt | Hosted Runtime | Fastify 5 on `:4100`. Authenticates `am_live_` keys or sessions, checks ACLs, reserves credits, and runs LLM completions. | overview-map | hosted_rt |
| db | SQLite WAL Ledger | `data/agentmesh.sqlite` via `node:sqlite` (`journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`). Postgres DDL mirrors all 4 migrations. | overview-map | db |
| artifacts | Artifact Store | `LocalPublicArtifactStore` writes immutable versioned JSON behind a swappable S3/R2 adapter interface. | overview-map | artifacts |

## What pages exist and who can use each? {#routes-roles}

The frontend adapts its sticky left sidebar dynamically based on the signed-in user's role (`consumer`, `developer`, or `admin`).

| Surface | Route | Access |
| --- | --- | --- |
| Landing Page | `/` | Everyone (public) |
| Discover & Marketplace | `/discover` | Everyone |
| Public Agents / Paid Agents | `/public-agents`, `/paid-agents` | Consumers |
| Agent Studio & My Agents | `/studio`, `/my-agents` | Developers and Admins {good:Creator} |
| Playground (Browser + Hosted) | `/playground` | Everyone (persistent local history) |
| Integrations (WWAW + MCP) | `/integrations` | Developers and Admins |
| Usage & Billing / Account | `/billing`, `/account` | Signed-in users |
| Developer Dashboard | `/dashboard` | Developers and Admins |
| Admin Governance | `/admin` | Admins only {caution:Restricted} |

## How do requests flow end to end? {#request-flows}

@sequence id=core-seq title="Browser-local vs. hosted paid request lifecycle"
| actor caller | Caller | external |
| actor web | Web + Browser RT | frontend |
| actor hosted | Hosted RT :4100 | backend |
| actor db | SQLite WAL | database |
| actor llm | LLM / Peer | cloud |
| phase | Browser-local WWAW run (0 Mesh Credits) |
| caller | web | Run public slug | emphasis |
| web | llm | Direct BYOK SSE (sly_data stripped) | security |
| llm | web | Streamed token deltas | return |
| phase | Hosted paid run (metered) |
| caller | hosted | POST /v1/execute (Bearer am_live_) | emphasis |
| hosted | db | Verify hash, ACL, hold credits | security |
| db | hosted | Hold confirmed | return |
| hosted | llm | POST /chat/completions (AbortSignal) | emphasis |
| llm | hosted | Output + tokens (or 5xx release) | return |
| hosted | db | Capture fee split + log run | emphasis |
| hosted | caller | 200 JSON + billing receipt | return |

@callout level=note title="Zero automatic write retries"
If a paid LLM call fails or times out, Hosted Runtime releases the pending credit reservation and returns HTTP `502` or `500`. Write-mode MCP tools also require explicit user confirmation and an `idempotencyKey`.

## How does AgentMesh handle load and prevent abuse? {#load-limits}

All rate limits, payload caps, concurrency gates, and execution budgets are enforced directly inside the Fastify services and browser runtime.

```mermaid title="Configured per-service limits and timeouts (code defaults)"
xychart-beta
  x-axis ["API req/min", "Auth req/min", "Hosted req/min", "MCP call (s)", "Hosted max (s)", "Browser max (s)"]
  y-axis "limit" 0 --> 130
  bar "Configured default" [120, 20, 60, 20, 60, 90]
```

*Values above reflect code defaults inspected from `config.ts`, `hosted-runtime/src/app.ts`, `mcp-client.ts`, and `packages/browser-runtime/src/types.ts`.*

| Guard | Default limit | Scope & behavior |
| --- | --- | --- |
| API body limit | `1 MB` | Fastify `bodyLimit` on `:4000` |
| Hosted body limit | `512 KB` | Fastify `bodyLimit` on `:4100` |
| API rate limit | `120 req/min` | `@fastify/rate-limit` (in-memory) |
| Auth rate limit | `20 req/min` | Login, register, verify, reset |
| Hosted rate limit | `60 req/min` | `@fastify/rate-limit` (in-memory) |
| Hosted concurrency | `16` active runs | Excess requests shed with HTTP `429` {caution:Per process} |
| SQLite lock wait | `5000 ms` | `PRAGMA busy_timeout = 5000` with `WAL` |
| Browser budget | `16 steps` / `depth 3` | `16,000` tokens, `90 s` max wall clock |
| MCP HTTP timeout | `12 s` / `20 s` | `tools/list` (`12 s`), `tools/call` (`20 s`) |

@callout level=warning title="Single-node bottlenecks to address before horizontal scaling"
Both `@fastify/rate-limit` counters and `activeExecutions` (`16`) live in per-process memory today. Running multiple replicas multiplies effective rate limits and concurrency until moved to Redis, and SQLite WAL assumes one host filesystem.

## How are payments, credits, and security enforced? {#security-billing}

@facts
| Credit unit | `1 MESH = 1,000,000` integer microcredits |
| Default platform fee | `1500 bps` (`15%` platform, `85%` creator net) |
| Webhook verification | `Stripe-Signature` HMAC-SHA256 on raw request bytes |
| Webhook deduplication | `idempotency_key = stripe:<eventId>` |
| Simulated mode guard | `PAYMENT_MODE=simulated` hard-disabled when `NODE_ENV=production` |
| Key storage | Sessions and `am_live_` API keys stored as SHA-256 hashes only |
| MCP SSRF guard | Blocks link-local metadata hosts (`169.254.*`) |
| Cross-origin privacy | `sly_data` stripped unconditionally across origins |

@callout level=note title="Stripe key sanity check"
`billing.ts` checks for publishable `pk_` prefixes mistakenly placed in `STRIPE_SECRET_KEY` and reports an explicit unavailable state instead of simulating paid success.

## Where are the full interactive diagrams? {#diagram-index}

Open each sibling HTML file in `docs/archify/` to pan, zoom, search nodes, inspect Focus cards, export SVG/WebM, and jump across related views.

| Diagram | Focus | File |
| --- | --- | --- |
| System Architecture | Services, trust boundaries, adapters, drilldowns | `agentmesh-architecture.html` |
| Request Flows | Browser WWAW, Hosted Paid, Stripe Webhook | `request-flow.html` |
| Load & Limits | Rate limits, `maxConcurrent=16`, WAL contention | `load-and-limits.html` |
| Billing Dataflow | Microcredit hold, fee split, payout auto-refund | `billing-dataflow.html` |
| Database Schema | 13 core tables & FK constraints (SQLite/Postgres) | `database-schema.html` |

## What should be checked before production rollout? {#prod-checklist}

- [ ] Replace `STRIPE_SECRET_KEY` with a real secret key (`sk_live_...` or `sk_test_...`) and unset `PAYMENT_MODE=simulated`.
- [ ] Set `NODE_ENV=production`, `COOKIE_SECURE=true`, and exact `CORS_ALLOWED_ORIGINS`.
- [ ] Switch database adapter to PostgreSQL using `apps/backend/db/migrations/postgres/001..004.sql`.
- [ ] Replace `LocalPublicArtifactStore` with an S3/R2 bucket behind CDN with public CORS headers for non-private artifacts.
- [ ] Back `@fastify/rate-limit` and concurrency tracking with Redis when scaling past one Hosted Runtime instance.
- [ ] Configure `RESEND_API_KEY` and `MAIL_FROM` so verification and password-reset emails deliver outside `dev_outbox`.
- [ ] Rotate and verify `DEEPSEEK_API_KEY` and optional `OSS_120B_API_KEY` / `OSS_120B_BASE_URL` on the Hosted Runtime.
