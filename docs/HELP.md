# AgentMesh Help Guide

This guide explains how **AgentMesh** works for **end-users (consumers)**, **developers (creators)**, **platform administrators**, and **our engineering team**.

---

## 1. What AgentMesh Is

AgentMesh is an open agent marketplace and hosting platform built on the **Worldwide Agentic Web (WWAW) MVP 0.3** specification, **Neuro SAN** HOCON/JSON agent networks, **nsDeploy**-compatible browser execution, and the **Model Context Protocol (MCP)**.

Unlike a closed chatbot app:
- **Public agent networks** are pure declarative JSON artifacts served over HTTPS with `Access-Control-Allow-Origin: *`.
- **Any visitor** can load and run them directly in their browser using their own inference key (**BYOK**), without exposing keys to the website or peer agents.
- **Cross-site agent networks** can delegate to networks hosted on completely independent websites after explicit user consent.
- **Private & paid networks** execute strictly behind authentication on an isolated **Hosted Runtime** (`apps/hosted-runtime`) with atomic **Mesh Credits** metering.

---

## 2. Repository Structure Explained

```text
agentic-web/
├── apps/                  # Runnable applications & deployed services
│   ├── web/               # React 19 + Vite + Tailwind CSS console (port 5173)
│   ├── api/               # Control Plane REST API — Fastify 5 (port 4000)
│   └── hosted-runtime/    # Isolated Hosted Execution & MCP service (port 4100)
├── packages/              # Shared reusable libraries imported by apps/ (not standalone servers)
│   ├── shared/            # Zod schemas (Auth, WWAW manifests, Neuro SAN HOCON compiler/validator), RBAC
│   ├── db/                # SQLite runtime + PostgreSQL DDL migrations & DB repositories
│   ├── model-router/      # Provider-independent LLM status & routing abstraction
│   └── browser-runtime/   # Pure Web-Standard WWAW loader, SSE streamer, delegation engine & consent gates
├── sample-sites/          # Empty folder reserved for independent test WWAW websites
├── docs/                  # Architecture, nsDeploy reuse analysis, roadmap & this guide
└── data/                  # Local SQLite database & public published artifacts (gitignored)
```

### What `packages/` Is
`packages/` holds **shared TypeScript libraries** rather than runnable apps. Each folder in `apps/` imports from `@agentmesh/*` packages so that validation rules, schemas, database access, and security invariants live in **one single source of truth** across the frontend, control plane API, and hosted runtime.

---

## 3. Running Locally (For Developers / Team)

Requires **Node.js ≥ 22.0.0** (uses built-in `node:sqlite`, so no external database server is needed for local dev or tests).

```powershell
# 1. Install workspace dependencies (only needed once or after moving folders)
npm install

# 2. Copy environment template (never commit real API keys!)
cp .env.example .env

# 3. Build all shared packages and apps
npm run build

# 4. Run database migrations (creates/updates data/agentmesh.sqlite)
npm run db:migrate

# 5. Run all automated tests
npm test

# 6. Start the apps in separate terminals:
npm run dev:api                                        # Control Plane API on http://127.0.0.1:4000
npm run dev:web                                        # Web Console on http://localhost:5173
npm --workspace=@agentmesh/hosted-runtime run dev      # Optional Hosted Runtime on http://127.0.0.1:4100
```

### Optional Admin Bootstrap
To create an administrator account automatically on API startup, add these to `.env`:
```env
SEED_ADMIN_EMAIL=admin@example.com
SEED_ADMIN_PASSWORD=ChangeMeStrong123
SEED_ADMIN_NAME=Platform Admin
```
Admin privileges can **never** be self-assigned through the registration screen.

### Configuring Inference Providers (Server-Side Only)
Leave these blank if you only want BYOK browser execution; the UI honestly reports `Unavailable` until configured:
```env
# Primary — DeepSeek Flash V4
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL_ID=deepseek-flash

# Premium — OpenAI OSS 120B (OpenRouter, Groq, or custom OpenAI-compatible URL)
OSS_120B_API_KEY=
OSS_120B_BASE_URL=https://openrouter.ai/api/v1
OSS_120B_MODEL_ID=openai/gpt-oss-120b
OSS_120B_PROVIDER_LABEL=OpenRouter
```

---

## 4. Guide for Consumers (End-Users)

1. **Discover**
   - Browse the **Overview / Discover** screen to check live API health, inference routing status, and the **Marketplace**.
   - Search by keyword, filter by **category**, or filter by **runtime mode**:
     - **Browser public** — Free, runnable locally in your browser with your own API key.
     - **Hosted paid** — Runs on AgentMesh's authenticated hosted runtime using Mesh Credits.
     - **Hybrid** — Both public definition and hosted option available.
   - Click **Details** on any listing to read docs, inspect manifest URLs, read reviews, or post a 1–5 star rating (requires sign-in).
2. **Playground (Browser Local — BYOK)**
   - Paste any WWAW manifest URL (or keep this site's `/.well-known/agent-manifest.json`).
   - Click **Fetch & validate**. If the manifest lives on an external origin, an **Origin Consent** dialog asks permission *before* any HTTP request is made.
   - Enter your OpenAI-compatible base URL, model ID, and API key (quick presets exist for **DeepSeek Flash** and **OSS 120B**). Your key stays **strictly in browser memory** and is never sent to AgentMesh or peer agent websites.
   - Set **Steps**, **Depth**, and **Tokens** budgets, write a prompt, and click **Run locally** to stream responses and inspect the live **Delegation trace**.
3. **Usage & Billing**
   - View your **Available** vs **Reserved** `MESH` balance and full transaction ledger.
   - Credit checkout explicitly reports **Unavailable** until a payment provider (`PAYMENT_PROVIDER`, `STRIPE_SECRET_KEY`) is configured on the backend — payments are never simulated.
4. **Account & Sessions**
   - Review all active browser/API sessions, revoke individual devices, or click **Revoke all** to sign out everywhere.

---

## 5. Guide for Developers (Agent Creators)

1. **Create a Developer Account**
   - Click **Sign in → Register** and choose the **Developer** role.
2. **Build in Agent Studio**
   - Configure network metadata (**Title**, **Slug**, **Category**, **Visibility**, **Pricing mode**, **Max delegation depth**, **Timeout**).
   - **Structured Editor:** Add specialized agents, write system instructions and activation commands, attach comma-separated MCP tool references, toggle internal **Delegates To** links, and pick the **front agent (`front_man`)**.
   - **Visual Network Graph:** Inspect the auto-laid-out DAG from `front_man` downward; click any node to edit it.
   - **HOCON & Resolved JSON:** Inspect or paste raw Neuro SAN HOCON (`//` and `#` comments, triple-quoted strings, `commondefs.replacement_strings` substitutions) and click **Compile & Validate**.
   - Validation catches: missing references, **delegation cycles**, **depth overflow**, **unreachable agents**, **recursive secret keys**, and **inline API key literals** (`sk-...`, `Bearer ...`).
   - Click **Create Draft / Save & Validate** to persist to the DB, and download `.hocon` or `.network.json` anytime.
3. **Publish from My Agents**
   - Open **My Agents** and click **Publish** on any valid network.
   - Choose an immutable semver version (e.g. `1.0.0` — publishing the same version twice returns `409 Conflict`).
   - Visibility behavior:
     - **Public:** Written to `data/artifacts/`, indexed in `/.well-known/agent-manifest.json` & Marketplace, served with `Access-Control-Allow-Origin: *`.
     - **Discoverable:** Indexed in Marketplace; open free networks allow inspection, paid definitions require authorization.
     - **Private:** **Never** written to public disk storage or listed in public manifests. Returns `404` to unauthorized callers; grant explicit access via `/api/v1/networks/:id/permissions`.
   - Click **Unpublish** (archive icon) to remove a network from the public manifest and delete its public disk artifacts immediately.
4. **Monitor in Developer Dashboard**
   - Track published vs draft networks, total executions, error rate, average latency, active callers, token usage, **Model Breakdown**, **Revenue Split** (`Gross / Fee / Net`), and recent sanitized execution logs.

---

## 6. Guide for Platform Administrators

Sign in with an `admin` account to reveal **Admin Governance** in the sidebar:
- **Platform Overview:** Total users, networks, suspended count, and executions.
- **Users & RBAC:** Inspect accounts and change roles (`consumer`, `developer`, `admin`).
- **Audit Logs:** Review register, login, failed login, denied authorization, session revocation, network publish/suspend, and settings change events (metadata is strictly redacted of passwords/tokens).
- **Network Moderation & Economic Settings (API):**
  - `GET /api/v1/admin/networks` & `PATCH /api/v1/admin/networks/:networkId/status` (e.g. set `suspended` to immediately hide a malicious listing).
  - `GET/PATCH /api/v1/admin/settings` (`platformCommissionBps`, `microcreditsPerUsd`).

---

## 7. Core Security Rules (For Our Team)

1. **Secrets stay server-side:** Never put API keys, DB passwords, or webhook secrets in `VITE_*` variables, HOCON files, resolved `.network.json`, manifests, logs, or analytics.
2. **Caller router always wins:** When composing external peer networks, the visitor's active inference router overrides peer `llm_config` / `model_preference`.
3. **Private context deny-by-default:** `sly_data` is never sent across origins even if allowlisted.
4. **No fake success states:** Missing LLM keys or payment credentials must return explicit `503` / `Unavailable` responses.
5. **Atomic ledger truth:** All Mesh Credit reservations, captures, refunds, commissions, and creator payouts execute inside `BEGIN IMMEDIATE` SQL transactions with integer microcredits (`1 MESH = 1,000,000 microcredits`).
6. **Untrusted tool calls:** The hosted runtime validates every model-generated tool call against JSON Schema, allowlists, write confirmation flags, and `idempotencyKey` before execution.

---

## 8. Key Endpoints Reference

| Service | Endpoint | Purpose |
|---------|----------|---------|
| Control Plane (`:4000`) | `GET /health` | API & DB readiness |
| Control Plane (`:4000`) | `GET /.well-known/agent-manifest.json` | Live public WWAW catalog (CORS `*`) |
| Control Plane (`:4000`) | `GET /networks/:slug/:ver/network.json` | Resolved immutable network JSON (CORS `*`) |
| Control Plane (`:4000`) | `GET /networks/:slug/:ver/links.json` | Peer links manifest (CORS `*`) |
| Control Plane (`:4000`) | `GET /networks/:slug/:ver/bundle` | Standalone static WWAW bundle |
| Control Plane (`:4000`) | `GET /api/v1/marketplace` | Search & filter marketplace |
| Control Plane (`:4000`) | `POST /api/v1/studio/compile-hocon` | Safe HOCON compiler & validator |
| Control Plane (`:4000`) | `GET /api/v1/billing/wallet` | Wallet & payment gateway status |
| Control Plane (`:4000`) | `POST /api/v1/webhooks/payments` | HMAC-SHA256 verified idempotent top-up |
| Control Plane (`:4000`) | `GET /api/v1/developer/analytics` | Creator execution & earnings metrics |
| Hosted Runtime (`:4100`) | `GET /health` | Concurrency & provider status |
| Hosted Runtime (`:4100`) | `POST /v1/execute` | Authenticated metered execution |
| Hosted Runtime (`:4100`) | `POST /v1/mcp/validate-tool-call` | Runtime MCP schema & write gate |

---

## 9. Troubleshooting

- **`API offline` badge in header:** Ensure `npm run dev:api` is running on `127.0.0.1:4000` (check if another process is holding port `4000`).
- **Browser Playground CORS error calling DeepSeek / OpenRouter:** Some LLM providers block direct browser `fetch()` requests from `localhost`. Use a CORS-enabled endpoint, a local OpenAI-compatible proxy (e.g., Ollama with `OLLAMA_ORIGINS=*`), or route through `apps/hosted-runtime` with `X-Byok-*` headers.
- **`503 MODEL_PROVIDER_UNAVAILABLE` on Hosted Runtime:** Set `DEEPSEEK_API_KEY` (or `OSS_120B_API_KEY` + `OSS_120B_BASE_URL`) in `.env` and restart `apps/hosted-runtime`.
- **`503 PAYMENT_PROVIDER_UNAVAILABLE` on checkout:** Expected until real `PAYMENT_PROVIDER`, `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET` credentials are configured.
- **Database out of sync:** Run `npm run db:migrate`.
