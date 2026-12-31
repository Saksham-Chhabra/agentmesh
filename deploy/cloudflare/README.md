# Cloudflare Deployment (Workers Static Assets + Containers)

Each app is packaged as a single Cloudflare Worker using `durable_object` scheduling (`instance: "lite"`, `max 1` instance via `getByName("primary")`, `10m` inactivity sleep to stay close to the `$5/mo` Workers Paid base fee):

| Target | Worker Name | URL | Static Assets | Container Port |
| --- | --- | --- | --- | --- |
| `api` | `agentmesh` | `https://agentmesh.arnavadvik2003.workers.dev` | `apps/web/dist` | `4000` (`/health`) |
| `runtime` | `agentmesh-runtime` | `https://agentmesh-runtime.arnavadvik2003.workers.dev` | — | `4100` (`/health`) |
| `restaurant` | `agentmesh-dinebook` | `https://agentmesh-dinebook.arnavadvik2003.workers.dev` | `apps/restaurant/frontend/dist` | `6101` (`/api/health`) |
| `hotel` | `agentmesh-stayfinder` | `https://agentmesh-stayfinder.arnavadvik2003.workers.dev` | `apps/hotel/frontend/dist` | `6102` (`/api/health`) |
| `veranda-hotel` | `agentmesh-palm-courtyard` | `https://agentmesh-palm-courtyard.arnavadvik2003.workers.dev` | `apps/veranda-hotel/frontend/dist` | `6103` (`/api/health`) |

## Prerequisites

1. **Docker Desktop running** (Wrangler builds & pushes the Dockerfiles to Cloudflare Registry).
2. **External MongoDB replica set** (e.g. free MongoDB Atlas M0) for `agentmesh` & `agentmesh-runtime`. The 3 demo apps fall back to in-memory chat storage if `MONGODB_URI` is not set.

## Deploy

```powershell
# Deploy all 5 Workers + Containers (reads cloudflare_tokens_/ automatically without printing secrets)
.\deploy\cloudflare\deploy-all.ps1

# Or deploy a single target without rebuilding
.\deploy\cloudflare\deploy-all.ps1 -Targets restaurant -SkipBuild
```

## Required & Optional Worker Secrets

Set secrets without committing them:

```powershell
# Required for AgentMesh API & Hosted Runtime
npx wrangler secret put MONGODB_URI --name agentmesh
npx wrangler secret put MONGODB_URI --name agentmesh-runtime

# Optional LLM providers (Hosted Runtime & API status)
npx wrangler secret put DEEPSEEK_API_KEY --name agentmesh-runtime
npx wrangler secret put DEEPSEEK_API_KEY --name agentmesh

# Optional email / Stripe
npx wrangler secret put RESEND_API_KEY --name agentmesh
npx wrangler secret put STRIPE_SECRET_KEY --name agentmesh
npx wrangler secret put STRIPE_WEBHOOK_SECRET --name agentmesh

# Optional AgentMesh API key for demo sites' AI Concierge button
npx wrangler secret put AGENTMESH_API_KEY --name agentmesh-dinebook
npx wrangler secret put AGENTMESH_API_KEY --name agentmesh-stayfinder
npx wrangler secret put AGENTMESH_API_KEY --name agentmesh-palm-courtyard
```

> **Note:** On the `agentmesh` Worker, `NODE_ENV` defaults to `production` (`COOKIE_SECURE=true`, simulated payments & dev seed hard-disabled). Set `NODE_ENV=development` + `PAYMENT_MODE=simulated` + `ALLOW_DEV_SEED=true` only if you want hackathon demo mode on the public URL.

## Branching & Deployment Workflow

- **`dev`** — Default integration branch on GitHub (`Settings → General → Default branch → dev`).
- **`main`** — Production branch used for Cloudflare deployments (`deploy-all.ps1` or Workers Builds connected to `main`).
- **Personal / feature branches** (e.g. `feat/<name>`, `fix/<name>`) — Branch from `dev`, open PRs into `dev`, and merge `dev → main` when ready to release.
- **Secrets & env vars** — Store directly in Cloudflare (`npx wrangler secret put ...` or Dashboard → Worker → Settings → Variables and Secrets); never commit `.env*` or `cloudflare_tokens_*`.
