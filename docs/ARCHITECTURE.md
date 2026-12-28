# AgentMesh Architecture — A Human-Readable Guide

AgentMesh is an **open marketplace, studio, and hosting platform for multi-agent AI networks**.

Instead of trapping agents inside a closed chatbot app, AgentMesh follows the **Worldwide Agentic Web (WWAW)** idea: an agent network is a **portable JSON document** (authored as Neuro SAN-compatible HOCON) served over HTTPS with CORS headers. Public networks can run **right inside the user's browser** using their own LLM API key; private or paid networks run inside AgentMesh's **authenticated hosted runtime**.

> **Interactive Archify Documentation (Offline HTML):**
> - Start here: [agentmesh-documentation.html](./archify/agentmesh-documentation.html) — full one-page interactive explainer with embedded diagrams, limits chart, role/route matrix, and rollout checklist.
> - Standalone interactive canvases: [System Architecture](./archify/agentmesh-architecture.html) · [Request Flows](./archify/request-flow.html) · [Load & Limits](./archify/load-and-limits.html) · [Billing Dataflow](./archify/billing-dataflow.html) · [Database Schema (ERD)](./archify/database-schema.html)
>
> **Interactive Obsidian Canvas:** Open [AgentMesh-Architecture.canvas](./AgentMesh-Architecture.canvas) directly inside **Obsidian** to pan, zoom, rearrange, and annotate the architecture visually.
>
> **Deep-Dive Design Decisions & FAQ:** See [DESIGN_DECISIONS.md](./DESIGN_DECISIONS.md) for why we built things this way and plain-English answers to common questions (`sly_data`, `links.json`, API keys, delegation flow, manifests, admin tabs).

---

## 1. System Architecture

![AgentMesh System Architecture](./diagrams/system-architecture.svg)

AgentMesh has **three running services** and **two shared libraries**:

- **`apps/web` (`:5173`)** — React + Vite frontend with **role-aware navigation** (Consumer sees `Discover`, `Public Agents`, `Paid Agents`, `Playground`, `Usage & Billing`; Developers additionally get `Studio`, `My Agents`, `Integrations`, `Developer Dashboard`; Admins get `Admin Governance`).
- **`apps/backend/api` (`:4000`)** — Control Plane API handling auth, sessions, API keys, email verification/reset, Studio drafts, publishing immutable versions, dynamic `/.well-known/agent-manifest.json`, marketplace search, billing/subscriptions/payouts, and MCP tool discovery/calls.
- **`apps/backend/hosted-runtime` (`:4100`)** — Isolated execution service for paid and private networks. Checks subscription allowances, reserves/captures credits atomically, validates tool calls, and streams/returns results without exposing server credentials.
- **`packages/shared`** — Zod validation schemas, safe Neuro SAN HOCON parser/compiler, graph validator, and RBAC permission helpers.
- **`packages/browser-runtime`** — Pure Web-Standard runtime that loads public WWAW networks in the browser with origin consent, execution budgets, and strict private-context stripping.

---

## 2. How Multi-Agent Delegation Actually Works

![Multi-Agent Delegation Flow](./diagrams/delegation-flow.svg)

A question does **not** blindly march through every sub-agent in a fixed line. AgentMesh uses **hub-and-spoke tool delegation** centered on the `front_man` agent:

1. The user's message always goes to **`front_man`** first.
2. Each sub-agent connected to `front_man` is exposed as a **callable tool** with its description and input JSON Schema.
3. `front_man` decides *whether* to call a specialist, *which* specialist to call, and *what scoped subtask* to send it.
4. That specialist finishes and returns its result **back to the caller** (`front_man`).
5. `front_man` can then stop and answer the user **or** pass Specialist A's output inside a second tool call to Specialist B!
6. Execution is strictly bounded by `maxSteps`, `maxDelegationDepth`, `maxTokens`, and `maxExecutionMs`.

---

## 3. Credit Ledger, Billing & Payouts

![Billing and Payout Flow](./diagrams/billing-flow.svg)

All balances use **integer microcredits** (`1 MESH = 1,000,000 microcredits`) to eliminate floating-point rounding bugs:

- **Hackathon / Local Demo:** `PAYMENT_MODE=simulated` (hard-disabled in production) lets users test checkout immediately while keeping a real `payment_orders` row and ledger audit trail.
- **Production Stripe:** `PAYMENT_PROVIDER=stripe` with real `sk_live_...` / `whsec_...` keys creates hosted Stripe Checkout Sessions and verifies `Stripe-Signature` HMAC-SHA256 against the **raw request body**.
- **Subscriptions & Allowances:** `hosted-runtime` checks active monthly subscription allowance *first* and decrements it before placing any credit hold.
- **Creator Payouts:** Requesting a payout deducts from the creator's wallet immediately inside a SQL transaction (preventing double-withdrawals). Admins approve/mark paid or reject (which **atomically refunds** credits back to the wallet).

---

## 4. Repository Map

```text
agentic-web/
├── apps/
│   ├── web/                       # React 19 + Vite 6 + Tailwind v4 SPA (:5173)
│   └── backend/
│       ├── api/                   # Control Plane API (:4000)
│       ├── hosted-runtime/        # Isolated Paid/Private Execution Service (:4100)
│       ├── db/                    # SQLite (dev) + PostgreSQL DDL (prod) migrations 001–004
│       └── model-router/          # Provider-independent model availability & routing
├── packages/
│   ├── shared/                    # Schemas, Neuro SAN HOCON compiler, graph validator
│   └── browser-runtime/           # Client-side WWAW loader, consent gates, sly_data filter
├── docs/
│   ├── ARCHITECTURE.md            # This guide
│   ├── DESIGN_DECISIONS.md        # ADRs & plain-English FAQ for every concept
│   ├── AgentMesh-Architecture.canvas  # Native Obsidian Canvas diagram
│   └── diagrams/                  # Crisp standalone SVG diagrams
├── sample-sites/                  # Reserved for independent demo WWAW peer websites
└── data/                          # Local agentmesh.sqlite & published JSON artifacts (gitignored)
```

---

## 5. Dev vs. Production Safety Guarantees

| Feature | Development (`NODE_ENV=development`) | Production (`NODE_ENV=production`) |
| --- | --- | --- |
| **Email delivery** | Defaults to `dev_outbox` (inspect in Account tab) | Requires `MAIL_PROVIDER=resend` + `RESEND_API_KEY` |
| **Payments** | `PAYMENT_MODE=simulated` (hackathon demo) or Stripe test keys | **Simulated mode hard-disabled**; requires live Stripe keys |
| **Demo seed accounts** | Opt-in via `ALLOW_DEV_SEED=true` | **Hard-disabled** |
| **Dev bypass routes** | `/api/v1/dev/*` mounted only when opted in | **Not mounted (`404`)** |
| **Session cookies** | `HttpOnly; SameSite=Lax` | `HttpOnly; SameSite=Lax; Secure` |
