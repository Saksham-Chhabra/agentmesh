# AgentMesh Architecture

AgentMesh is an open agent marketplace and hosting infrastructure platform built on the **Worldwide Agentic Web (WWAW) MVP specification**, **Neuro SAN** declarative HOCON agent networks, **nsDeploy** browser runtime principles, and the **Model Context Protocol (MCP)**.

It is explicitly **not** a closed chatbot app. Public agent networks are pure declarative data artifacts served over standard HTTPS with CORS headers, runnable client-side in a visitor's browser with caller-controlled model routing and consent. Private and monetized networks run on an isolated, authenticated hosted execution service with atomic credit metering.

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client["Visitor / Developer Browser"]
        UI["apps/web (React + Vite Dark UI)"]
        BR["packages/browser-runtime (nsDeploy-compatible)"]
        BYOK["BYOK Inference Key (Memory / Opt-in Local Storage)"]
    end

    subgraph Edge["Public HTTPS Artifact Hosting (CORS: *)"]
        MANIFEST["/.well-known/agent-manifest.json"]
        LINKS["/networks/{slug}/links.json"]
        NETJSON["/networks/{slug}/{v}.network.json"]
    end

    subgraph ControlPlane["services/api (Control Plane — Fastify 5)"]
        AUTH["Auth, Sessions & RBAC"]
        STUDIO["Studio / HOCON Compiler (Ph 2)"]
        PUB["Publishing Pipeline (Ph 3)"]
        MKT["Marketplace & Reviews (Ph 6)"]
        BILL["Credits Ledger & Billing (Ph 7)"]
        AUDIT["Audit Trail & Analytics (Ph 9)"]
    end

    subgraph Hosted["services/hosted-runtime (Isolated Service — Ph 5)"]
        EXEC["Authenticated Execution Engine"]
        MCP["MCP Tool Gateway & Validator"]
        METER["Token & Budget Meter"]
    end

    subgraph Inference["packages/model-router (Provider-Independent)"]
        DS["Primary: DeepSeek Flash V4 (deepseek-flash)"]
        OSS["Premium: OpenAI OSS 120B (gpt-oss-120b)"]
        EXT["Caller BYOK OpenAI-Compatible Endpoint"]
    end

    subgraph Data["Storage Layer (packages/db)"]
        DB["SQLite (local dev) / PostgreSQL (prod)"]
        OBJ["Artifact Store (Local FS / S3-compatible)"]
    end

    UI -->|"HttpOnly Cookie / Bearer"| ControlPlane
    UI --> BR
    BR -->|"GET + CORS"| Edge
    BR -->|"Cross-Origin w/ Consent"| PEER["External Peer Agent Sites"]
    BR -->|"Direct Caller-Selected Router"| EXT
    BR -->|"Opt-in Proxy"| ControlPlane

    ControlPlane --> Data
    PUB -->|"Public artifacts only"| OBJ
    OBJ --> Edge

    UI -->|"Authenticated JWT/Session (Ph 5)"| Hosted
    Hosted -->|"Verify & Reserve Credits"| BILL
    Hosted --> MCP
    Hosted --> Inference
    ControlPlane --> Inference
    METER -->|"Receipts / Refunds"| BILL
```

### Architectural Separation Principles

1. **Public Artifacts vs. Private Execution:** Public networks publish immutable, versioned `<name>.network.json` + `agent-manifest.json` + `links.json` served with `Access-Control-Allow-Origin: *`. Private network definitions are **never** written to public artifact buckets or returned from public endpoints.
2. **Browser Runtime vs. Hosted Runtime:** `packages/browser-runtime` runs strictly client-side with zero access to platform secrets. `services/hosted-runtime` runs as a separate process with its own credentials, execution budgets, and MCP tool validation layer.
3. **Caller-Controlled Routing:** Agent definitions never hardcode provider API keys or endpoints. When composing external peer networks, the **active caller's** inference router and security policies always win.
4. **Backend Financial Truth:** All credit reservations, deductions, refunds, platform commissions, and creator payouts occur atomically on the backend inside database transactions. Never trust client-reported usage.
5. **No Silent Fakes:** If a model provider or payment gateway is missing credentials/endpoints, the API explicitly reports `status: "unavailable"` with reason codes. It never simulates successful inference or payments.

---

## 2. Monorepo Directory Structure

```text
agentic-web/
├── package.json                  # npm workspaces root
├── tsconfig.base.json            # Shared strict TypeScript config
├── .env.example                  # Server-side env var template (no secrets)
├── docs/
│   ├── ARCHITECTURE.md           # This document
│   ├── NSDEPLOY_REUSE.md         # Reference spec research & reuse matrix
│   └── IMPLEMENTATION_PLAN.md    # 9-phase roadmap & status
├── packages/
│   ├── shared/                   # Domain types, Zod schemas (WWAW, Neuro SAN, Auth), RBAC
│   ├── db/                       # Migrations (SQLite + PostgreSQL DDL) & repositories
│   ├── model-router/             # Provider-independent inference abstraction & status registry
│   └── browser-runtime/          # nsDeploy-compatible client runtime adapter (Ph 4/8)
├── apps/
│   ├── api/                      # Control Plane REST API (Auth, Marketplace, Studio, Billing)
│   ├── hosted-runtime/           # Isolated authenticated execution & MCP service
│   └── web/                      # Dark-first React + Vite + Tailwind CSS developer console
└── sample-sites/                 # Reserved for independent test WWAW peer websites
```

---

## 3. Verified Model Infrastructure

Agent definitions remain model-agnostic (referencing abstract tier hints like `primary` / `premium` or caller preference, never embedded API keys). Actual identifiers are environment-configured:

| Tier | Model | Verified API Identifier | Default Base URL | Env Keys |
|------|-------|------------------------|------------------|----------|
| **Primary (Platform)** | DeepSeek Flash V4 | `deepseek-flash` *(V4.1-Flash alias; legacy `deepseek-v4-flash`)* | `https://api.deepseek.com` | `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`, `DEEPSEEK_MODEL_ID` |
| **Premium (Platform)** | OpenAI OSS 120B | `openai/gpt-oss-120b` *(OpenRouter/Groq)* or `gpt-oss-120b` *(HF)* / `openai.gpt-oss-120b-1:0` *(Bedrock)* | Configurable via env (e.g. `https://openrouter.ai/api/v1`, `https://api.groq.com/openai/v1`) | `OSS_120B_API_KEY`, `OSS_120B_BASE_URL`, `OSS_120B_MODEL_ID`, `OSS_120B_PROVIDER_LABEL` |
| **BYOK (External)** | Any OpenAI-compatible model | Caller-supplied | Caller-supplied (HTTPS enforced in prod) | Never stored in DB/logs; caller-scoped only |

Sources verified via official documentation searches: DeepSeek API docs (`api.deepseek.com`, `deepseek-flash`), OpenAI `gpt-oss-120b` open-weight release, OpenRouter/Groq OpenAI-compatible gateways.

---

## 4. Database Schema

Runtime Phase 1 uses Node 22's built-in `node:sqlite` (`WAL` mode, `PRAGMA foreign_keys = ON`) for zero-friction local execution and testing. Matching **PostgreSQL DDL** is maintained side-by-side at `packages/db/migrations/postgres/001_phase1_init.sql`.

### Core Entities (Phase 1 active)
- `users`: `id`, `email` (UNIQUE NOCASE), `display_name`, `role` (`consumer` | `developer` | `admin`), `password_hash` (`scrypt$N$r$p$salt$hash`), `is_active`, `created_at`, `updated_at`.
- `sessions`: `id`, `user_id` (FK), `token_hash` (SHA-256 hex, UNIQUE), `user_agent`, `ip_address`, `expires_at`, `revoked_at`, `created_at`.
- `credit_wallets`: `user_id` (PK/FK), `balance_microcredits` (>= 0), `reserved_microcredits` (>= 0), `currency`, `updated_at`. *(Initialized to `0` on registration; 1 Credit = 1,000,000 microcredits to avoid floating-point rounding.)*
- `audit_logs`: `id`, `actor_user_id`, `action`, `resource_type`, `resource_id`, `status`, `ip_address`, `user_agent`, `metadata_json` (strictly sanitized — no credentials/tokens/prompts), `created_at`.

### Forward-Compatible Entities (Phases 2–9 ready, migrated in `001_phase1_init.sql`)
- `networks`: owner, slug, title, category, visibility (`public` | `discoverable` | `private`), front_agent, pricing_mode (`free_local` | `per_execution` | `subscription`), price_microcredits, status.
- `network_versions`: immutable `version` semver, `hocon_source` (private to owner/control plane — never exposed publicly!), `resolved_network_json`, `manifest_entry_json`, `links_json`, `checksum_sha256`, `published_at`.
- `credit_transactions`: double-entry ledger (`topup`, `reserve`, `capture`, `refund`, `creator_earning`, `platform_fee`), idempotency key, integer microcredits.
- `credit_reservations`: atomic hold during hosted executions (`pending` | `captured` | `released` | `expired`).
- `execution_logs`: telemetry without raw private prompts/credentials (network, version, runtime_mode, model_id, token counts, latency_ms, status, error_code, cost_microcredits).
- `reviews`: consumer ratings (1–5) & comments for marketplace discovery.
- `user_api_keys`: metadata for developer-issued AgentMesh API keys (SHA-256 hash + prefix only, never plaintext).

---

## 5. API Contracts

### Phase 1 (Implemented)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/health` | Public | Liveness & DB readiness check |
| `GET` | `/.well-known/agent-manifest.json` | Public (CORS `*`) | WWAW MVP 0.3 discovery manifest |
| `GET` | `/api/v1/system/models` | Public | Model tier availability (`available` / `unavailable`, zero secrets) |
| `POST` | `/api/v1/auth/register` | Public (rate-limited) | Create `consumer` or `developer` account + 0-balance wallet + session |
| `POST` | `/api/v1/auth/login` | Public (rate-limited) | Authenticate & issue opaque session cookie + token |
| `POST` | `/api/v1/auth/logout` | Session | Revoke current session |
| `POST` | `/api/v1/auth/logout-all` | Session | Revoke all active sessions for user |
| `GET` | `/api/v1/auth/me` | Session | Sanitized profile, role, and wallet summary |
| `GET` | `/api/v1/auth/sessions` | Session | List active sessions (no token hashes) |
| `DELETE` | `/api/v1/auth/sessions/:sessionId` | Session | Revoke specific owned session |
| `GET` | `/api/v1/admin/users` | `admin` | Paginated user directory |
| `PATCH` | `/api/v1/admin/users/:userId/role` | `admin` | Change user role (audited) |
| `GET` | `/api/v1/admin/audit-logs` | `admin` | Filterable security audit log |

### Planned Contracts (Phases 2–9)
- **Ph 2 (Studio):** `POST/GET/PATCH/DELETE /api/v1/networks`, `POST /api/v1/networks/:id/compile-hocon`, `POST /api/v1/networks/:id/validate`
- **Ph 3 (Publish):** `POST /api/v1/networks/:id/publish`, `GET /networks/:slug/links.json` (CORS `*`), `GET /networks/:slug/:version.network.json` (CORS `*`, public only)
- **Ph 5 (Hosted Runtime):** `POST :4100/v1/execute`, `POST :4100/v1/execute/stream`, `GET :4100/v1/mcp/tools`
- **Ph 6 (Marketplace):** `GET /api/v1/marketplace`, `GET /api/v1/marketplace/:slug`, `POST /api/v1/marketplace/:slug/reviews`
- **Ph 7 (Billing):** `GET /api/v1/billing/wallet`, `GET /api/v1/billing/transactions`, `POST /api/v1/billing/checkout`, `POST /api/v1/webhooks/payments`
- **Ph 9 (Analytics):** `GET /api/v1/developer/analytics`, `GET /api/v1/developer/earnings`

---

## 6. Security Controls

| Control | Implementation |
|---------|----------------|
| Password hashing | Node `crypto.scrypt` (`N=16384, r=8, p=1`, 64-byte key, 16-byte random salt) + `timingSafeEqual` |
| Session tokens | 256-bit `crypto.randomBytes(32)` base64url; only SHA-256 hash stored in DB |
| Role escalation defense | `/register` strictly allows only `consumer` or `developer`; `admin` rejected at schema level |
| Cookie flags | `HttpOnly`, `SameSite=Lax`, `Secure` when `COOKIE_SECURE=true` or `NODE_ENV=production` |
| CORS isolation | Public WWAW discovery routes return `*`; authenticated API routes enforce `CORS_ALLOWED_ORIGINS` allowlist with `credentials: true` |
| Security headers | `@fastify/helmet` (CSP-friendly API headers, `X-Content-Type-Options: nosniff`, `Referrer-Policy`) |
| Rate limiting | Global + stricter auth-endpoint rate limits via `@fastify/rate-limit` |
| Input validation | Strict Zod schemas rejecting unknown fields / invalid URLs / forbidden secret keys in manifests |
| Credential isolation | API keys never returned in HTTP payloads, manifests, logs, or analytics |
| Audit trail | Structured `audit_logs` on register, login, failed login, logout, session revoke, role changes |
| Untrusted network guardrails (Ph 4/8) | Origin consent prompts, `sly_data` private-context stripping, caller router enforcement, delegation depth & token budgets |
