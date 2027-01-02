# AgentMesh

Open multi-agent marketplace and hosting infrastructure aligned with the **Worldwide Agentic Web (WWAW) MVP 0.3** specification, **Neuro SAN** HOCON/JSON agent networks, **nsDeploy** browser-runtime principles, and **MCP**.

Host and publish multi-agent networks that run **free in the browser (BYOK)**, **privately for your team (ACL-gated)**, or **monetized on the Hosted Runtime** with dynamic cost-plus-margin Mesh Credits billing, subscriptions, creator payouts, and cross-site **`peer:<alias>`** agent-to-agent delegation.

---

## Live Hosted Websites

| Site | Role | URL |
| --- | --- | --- |
| **AgentMesh** | Main Web App & Control Plane API | https://agentmesh.arnavadvik2003.workers.dev |
| **Hosted Runtime** | Isolated Paid/Private Execution Service | https://agentmesh-runtime.arnavadvik2003.workers.dev |
| **DineBook** | Restaurant Registry Demo (*Saffron & Ember*) | https://agentmesh-dinebook.arnavadvik2003.workers.dev |
| **StayFinder** | Hotel Registry Demo | https://agentmesh-stayfinder.arnavadvik2003.workers.dev |
| **Palm Courtyard Hotel** | Standalone Boutique Hotel Demo | https://agentmesh-palm-courtyard.arnavadvik2003.workers.dev |

See [deploy/cloudflare/README.md](deploy/cloudflare/README.md) for deployment configs and secrets setup.

---

## Requirements

- **Node.js `>= 22.0.0`** (uses built-in `node:sqlite` — no external DB server required for local dev/demos)
- **npm** workspaces

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy the environment template and fill in any keys you want to enable
cp .env.example .env

# 3. Build all packages, backend services, and the web app
npm run build

# 4. Run SQLite migrations (001–005)
npm run db:migrate

# 5. Start API (:4000) + Hosted Runtime (:4100) + Web (:5173) in ONE command
npm start
```

Open **http://localhost:5173** in your browser. Press **`Ctrl+C`** once to stop all three services cleanly.

---

## Starting in Different Environments

One `npm start` command launches **Control Plane API**, **Hosted Runtime**, and **Web UI** together via [scripts/run-mode.mjs](scripts/run-mode.mjs):

| Command | Env file | Behavior |
| --- | --- | --- |
| `npm start` | `.env` | Runs all 3 locally on `localhost` (`:4000`, `:4100`, `:5173`) |
| `npm start -- wifi` | `.env.wifi` | Auto-detects your current Wi-Fi IPv4, regenerates `.env.wifi` with your `.env` secrets, and binds all 3 services to `0.0.0.0` so other PCs on the same LAN can connect |
| `npm start -- wifi <IP>` | `.env.wifi` | Same as above using an explicit LAN IP (e.g. `npm start -- wifi 192.168.0.42`) |
| `npm start -- stage` | `.env.stage` | Runs all 3 in staging mode (scaffold first with `node scripts/make-env.mjs stage`) |
| `npm start -- prod` | `.env.prod` | Runs built `node dist/server.js` for API & Hosted Runtime + `vite preview` (scaffold first with `node scripts/make-env.mjs prod`) |

### LAN / Wi-Fi Checklist
- Make sure both PCs are on the **same Wi-Fi / LAN**, then open `http://<YOUR_LAN_IP>:5173` on the second PC.
- On Windows, allow inbound TCP ports **`5173`**, **`4000`**, and **`4100`** in Windows Defender Firewall (Private network) if the second PC times out.
- `.env`, `.env.wifi`, `.env.stage`, and `.env.prod` are all ignored by `.gitignore` — never commit real secrets.

---

## Other `package.json` Scripts

| Command | Description |
| --- | --- |
| `npm run build` | Builds all packages, backend services, and `@agentmesh/web` |
| `npm run build:packages` | Builds only shared workspace packages & hosted runtime |
| `npm run typecheck` | Builds packages and runs `tsc --noEmit` on API & Web |
| `npm test` | Runs unit & integration tests across `shared`, `model-router`, `browser-runtime`, `hosted-runtime`, and `api` |
| `npm run db:migrate` | Applies database migrations `001`–`005` to `DATABASE_PATH` |

---

## Environment Variables (`.env`)

Copy `.env.example` to `.env`. Never put secrets in `VITE_*` variables.

### Core Services
- `NODE_ENV` (`development` | `production`)
- `API_HOST` / `API_PORT` (default `127.0.0.1:4000`)
- `HOSTED_RUNTIME_HOST` / `HOSTED_RUNTIME_PORT` (default `127.0.0.1:4100`)
- `HOSTED_RUNTIME_URL` (used by `/api/v1/playground/execute` proxy; default `http://127.0.0.1:4100`)
- `PUBLIC_SITE_URL`, `WEB_APP_URL`, `CORS_ALLOWED_ORIGINS`
- `DATABASE_PATH` (default `./data/agentmesh.sqlite`; PostgreSQL DDL is also in `apps/backend/db/migrations/postgres/`)
- `VITE_API_BASE_URL`, `VITE_HOSTED_RUNTIME_URL`

### LLM Providers (Server-Side Only)
- `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL` (`https://api.deepseek.com`), `DEEPSEEK_MODEL_ID` (`deepseek-flash`) — **primary** hosted tier
- `OSS_120B_API_KEY`, `OSS_120B_BASE_URL`, `OSS_120B_MODEL_ID` (`openai/gpt-oss-120b`) — **premium** hosted tier
- If a provider key is omitted, it explicitly reports `status: "unavailable"` (`503`) rather than mocking output.

### Payments & Email
- `PAYMENT_MODE=simulated` — **non-production only** hackathon checkout (credits wallets instantly without real cards; hard-disabled when `NODE_ENV=production`)
- `PAYMENT_MODE=stripe` — real Stripe Checkout + raw-body HMAC webhook verification (requires a **secret** key `sk_test_...` / `sk_live_...`, never a `pk_...` publishable key, plus `STRIPE_WEBHOOK_SECRET`)
  ```powershell
  # Optional local Stripe webhook forwarding
  stripe listen --events checkout.session.completed,checkout.session.expired --forward-to http://127.0.0.1:4000/api/v1/webhooks/payments
  ```
- `RESEND_API_KEY` — optional email delivery; defaults to non-production `dev_outbox` in dev (`disabled` in production without Resend)
- `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` — optional explicit admin seed on startup

---

## How to Use AgentMesh

### 1. Roles
- **Consumer:** Browse **Discover**, **Public Agents**, and **Paid Agents**; chat in **Playground** (`/playground/<threadId>` synced to your account); buy **Mesh Credits** or subscribe to monthly plans in **Usage & Billing**.
- **Developer:** All consumer features plus **Studio** (visual drag-on-canvas graph, HOCON compiler, Input/Output **Schema Builder**, peer links), **My Agents** (immutable publishing, **Version History**, single **Pricing Plan**, **ACL** invites, reusable agent library), **Integrations** (MCP discovery & tool approval), **Developer Dashboard** (tokens, latency, revenue split), and **Creator Payouts**.
- **Admin:** Manage user roles, inspect audit logs, suspend networks, adjust platform commission, and approve/pay/reject creator payout requests.

### 2. Visibility & Pricing Rules
Every agent has a **Visibility** setting that strictly governs which pricing modes are allowed:

| Visibility | Marketplace Listing | Raw `network.json` | Allowed Pricing | Who Pays What |
| --- | --- | --- | --- | --- |
| **`public`** | Public & Discover | Open (`200`) | **Free & Open only** (`free_local`) | `0 MESH` in Browser Local (caller's key, no LLM provided) |
| **`discoverable`** | Discover / Paid / Public (if free) | Protected (`403`) when paid | **Free**, **Pay Per Run**, or **Monthly Subscription** | On paid agents: dynamic **compute + margin** + **developer fee** (creator paid **even on Hosted BYOK**) |
| **`private`** | Hidden | Hidden (`404`) | **Private Hosted (Compute Only)** | Owner & **ACL-invited** users pay compute/routing only (no creator fee) |

- **Single active pricing plan per agent:** Updating the price on a published agent in **My Agents → Pricing Plan** (or **Publish**) automatically bumps its patch version (e.g. `v1.0.0` → `v1.0.1`) and freezes the old price inside the previous version's immutable snapshot. Direct price edits on published versions via `PATCH /api/v1/networks/:id` return `409 PRICE_LOCKED_FOR_VERSION`.
- **Dynamic cost-plus-margin protection:** Hosted compute fees (`primary`, `premium`, or `byok` routing overhead) are calculated separately from the developer's creator fee using live token counts, task complexity multiplier, and a hard profit margin floor (`1.45×` default), with **reserve-max → capture-actual → refund-unused** holds. Even if a developer prices an agent at `0` or `1` microcredit, the platform never runs at a loss.
- **Units:** `1 MESH = 1,000,000 microcredits`.

### 3. Playground (`/playground`)
Three separate panels:
- **History** — Account-synced conversations persisted in the backend DB (zero `localStorage` history). Opening any chat updates the URL to `/playground/<threadId>` so refreshes and Back/Forward work cleanly.
- **Chat** — Markdown replies with `Copy`, credit cost tooltip, collapsed **Execution trace** (showing internal sub-agents & `peer:<alias>` hops), and a **`Message` / `Input form`** toggle whenever the agent defines an Input JSON Schema.
- **Chat Settings** — Single **Runtime** switch (`Browser` vs. `Hosted`), **Agent** picker, **Model / BYOK** fields (API keys stay strictly in React memory), and collapsed **Advanced settings**. Signed-in users run Hosted agents automatically via `/api/v1/playground/execute` without pasting an API key.

### 4. Multi-Agent & Peer-to-Peer Delegation (`peer:<alias>`)
Developers wire internal sub-agents (`delegatesTo`) and external peer networks (`peers` → `links.json`) inside **Studio**. Both **Browser Local** and **Hosted** runtimes expose allowed connections as OpenAI-style function-calling tools (`agent__<name>` / `peer__<alias>`), so the primary agent decides autonomously when to delegate:
- **Browser Local:** Prompts for explicit user **origin consent** before contacting any cross-origin site; strips `sly_data` and never forwards API keys.
- **Hosted Runtime:** Enforces cycle detection (`PEER_CYCLE`), private ACL checks (`PEER_FORBIDDEN`), SSRF guards on external URLs, `maxSteps` / `maxDelegationDepth` / `maxTokens` budgets, and atomic **multi-creator settlement** (when Agent A calls Paid Agent B, **both** Creator A and Creator B get paid).

### 5. ACL (Access Control Lists)
For **`private`** agents, open **My Agents → ACL** to invite specific teammates/clients by email with `read`, `execute`, or `manage` permissions. Revoking access takes effect immediately.

---

## Documentation

- [Getting Started Guide (plain English)](docs/GETTING_STARTED.md)
- [Architecture & Interactive Archify Diagrams](docs/ARCHITECTURE.md) (`docs/archify/*.html`)
- [Dynamic Mesh Credits Pricing Plan](docs/DYNAMIC_PRICING_PLAN.md)
- [Hackathon Demo Sample Websites & Real Datasets](docs/DEMO_SAMPLE_WEBSITES.md)
- [Integration Guide](docs/INTEGRATION_GUIDE.md)
- [Reference Spec Research & nsDeploy Reuse Matrix](docs/NSDEPLOY_REUSE.md)
- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md)

---

## Security & Privacy Highlights

- Passwords hashed with `crypto.scrypt` (random 16-byte salt) + constant-time `timingSafeEqual`.
- 256-bit opaque session tokens stored SHA-256 hashed (`HttpOnly`, `SameSite=Lax`, `Secure` in production); API keys (`am_live_...`) are shown once and stored hashed.
- Zero `localStorage`/`sessionStorage` secrets and zero `dangerouslySetInnerHTML` in React; strict API CSP (`default-src 'none'; frame-ancestors 'none'`), `no-referrer`, and production HSTS.
- Stripe webhooks verify HMAC-SHA256 against raw request bytes.
- SSRF blocking on link-local metadata endpoints (`169.254.*`, `metadata.*`) and private/loopback IPs in production.
- Non-production helpers (`PAYMENT_MODE=simulated`, `dev_outbox`, `ALLOW_DEV_SEED`) are hard-disabled when `NODE_ENV=production`.
- Authenticated data portability endpoint: `GET /api/v1/auth/export-data`.

---

## Troubleshooting

- **`Could not reach hosted runtime at http://127.0.0.1:4100`:** Start everything with `npm start` (or `npm start -- wifi`) instead of running only the web server.
- **`DEEPSEEK_API_KEY is not configured`:** Ensure `DEEPSEEK_API_KEY` is set in `.env` (or `.env.wifi`) and restart `npm start`.
- **`Stripe is not configured...`:** Either set `PAYMENT_MODE=simulated` for local/hackathon demos or supply a Stripe **secret** key (`sk_test_...` / `sk_live_...`), not a publishable key (`pk_...`).
- **Second PC on Wi-Fi can't connect:** Run `npm start -- wifi` so `.env.wifi` refreshes to your current LAN IP and allow inbound TCP ports `5173`, `4000`, and `4100` through your firewall.
