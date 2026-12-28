# Agent Networks & Running Them on Your Own Website

This guide answers three practical questions for creators and website owners:
1. **What is an "agent network"?**
2. **If I build and host an agent on AgentMesh, how do I run it on my own website?**
3. **Which payment model do I need?**

*(For how AgentMesh works internally, see [ARCHITECTURE.md](./ARCHITECTURE.md). For `sly_data`, `links.json`, API keys, and delegation mechanics, see [DESIGN_DECISIONS.md](./DESIGN_DECISIONS.md).)*

---

## 1. What Is an "Agent Network"?

Instead of building **one giant AI prompt** that tries to do everything, an **agent network** is a **small team of focused AI agents** working together under one coordinator (`front_man`).

**Simple analogy:** Think of a restaurant:
- **`coordinator` (`front_man`)** — The manager who greets the customer and takes the order.
- **`researcher`** — Looks up facts or ingredients.
- **`writer` / `critic`** — Polishes the final response.
- **MCP tools** — External equipment (a POS system, database lookup, search API).
- **Peer network (`links.json`)** — Calling a bakery across the street for desserts instead of baking them yourself.

On AgentMesh, that entire "team blueprint" is stored as **one portable JSON file** (`network.json`, authored as Neuro SAN-compatible HOCON). It contains **no secret API keys** and **no hidden server code** — just the team roster, instructions, schemas, and who is allowed to call whom.

---

## 2. How to Host on AgentMesh & Run on Your Own Website

First, build and publish your network in **AgentMesh**:
1. Sign up as a **Developer**.
2. Go to **Studio** → design your agents and connections → click **Save & Validate**.
3. Go to **My Agents** → click **Publish** (e.g. version `1.0.0`).

From there, how you embed it on **your website** depends on whether your network is **Public (free)** or **Private / Paid**:

### Option A: Public Free Agent (Runs in Your Visitor's Browser)
Best for free, open tools where you don't want to pay for your visitors' LLM bills.

1. Set your network visibility to **`public`** and pricing mode to **`free_local`**.
2. Publish it. AgentMesh automatically serves two CORS-enabled URLs:
   - Manifest: `https://<agentmesh-host>/networks/<your-slug>/agent-manifest.json`
   - Blueprint: `https://<agentmesh-host>/networks/<your-slug>/1.0.0/network.json`
3. In **your own website's frontend**, load and run it with `@agentmesh/browser-runtime`:

```ts
import { loadWwawNetwork, executeNetwork } from "@agentmesh/browser-runtime";

// 1. Load your published network blueprint from AgentMesh
const bundle = await loadWwawNetwork({
  manifestUrlOrOrigin: "https://your-agentmesh-host/networks/my-researcher/agent-manifest.json",
  networkName: "my-researcher",
  onOriginConsent: async ({ origin }) =>
    window.confirm(`Allow loading agent network from ${origin}?`),
});

// 2. Run it directly in the visitor's browser using THEIR (or your proxy's) LLM router
const result = await executeNetwork(bundle, {
  input: userMessage,
  router: {
    baseUrl: "https://api.deepseek.com", // or OpenAI-compatible proxy URL
    modelId: "deepseek-flash",
    apiKey: userSuppliedApiKey,          // stays in browser memory only!
  },
});

console.log(result.output);
```

- **Who pays the LLM bill?** The user (via BYOK) — or your own backend proxy if you want to give visitors free usage.
- **Does it cost Mesh Credits?** **No ($0).**

---

### Option B: Private or Paid Agent (Runs on AgentMesh Hosted Runtime)
Best when you want to **hide your system prompts**, **charge money/credits**, or **attach server-side MCP tools**.

1. Set your network visibility to **`private`** or **`discoverable`**, and choose **`per_execution`** or **`subscription`** pricing.
2. Publish it in **My Agents**.
3. Go to **Account & Sessions → API Keys** and create an **`am_live_...`** API key.
4. **Add a tiny backend route on YOUR website** (never put `am_live_...` inside frontend browser JavaScript, or anyone can steal it!):

```text
Your Website Frontend ──▶ Your Website Backend ──(Bearer am_live_...)──▶ AgentMesh Hosted Runtime (:4100)
```

Example call from **your website's backend**:

```ts
// POST /api/ask-agent on YOUR website's server
const response = await fetch("https://hosted-runtime.your-agentmesh-host/v1/execute", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${process.env.AGENTMESH_API_KEY}`, // am_live_... (server env ONLY!)
  },
  body: JSON.stringify({
    networkSlug: "my-paid-agent",
    input: userQuestion,
    modelTier: "primary", // "primary" (DeepSeek Flash) | "premium" (OSS 120B) | "byok"
  }),
});

const data = await response.json();
// data.output -> final answer from front_man
// data.billing -> { coveredBySubscription, chargedMicrocredits, platformFeeMicrocredits, creatorNetMicrocredits }
```

- **Alternative (Zero-backend integration):** Send your users straight to the AgentMesh **Marketplace / Playground** link so they sign in and pay with their own Mesh Credits wallet.
- **Bonus:** You can also use your `am_live_` API key with **cURL**, Python, Node, or CI scripts — same endpoint!

---

## 3. Which Payment Model Is Required?

| Scenario | Visibility | Pricing Mode | Payment Setup Needed | Who Pays? |
| --- | --- | --- | --- | --- |
| **Free open tool** on your site | `public` | `free_local` | **None** — no Stripe or Mesh Credits required | Visitor (BYOK) or your LLM proxy |
| **Private team agent** (you own it) | `private` | `free_local` | **None** (owners pay `0` credits on Hosted Runtime!) | Platform / your BYOK headers |
| **Sell per run** (marketplace or SaaS) | `discoverable` | `per_invocation` / `usage_based` | **Mesh Credits wallet** (topped up via Stripe in prod, or `PAYMENT_MODE=simulated` for hackathon) | Caller / your website's API-key wallet |
| **Sell monthly plans** (e.g. 100 runs/mo) | `discoverable` | `monthly_subscription` | **Mesh Credits** + plan created in **My Agents → Pricing** | Subscriber (credits debited monthly; allowance decremented per run) |
| **Hackathon / Local Demo** | Any | Any | Set `PAYMENT_MODE=simulated` in `.env` — instant credit top-ups with real DB ledger records (auto-disabled in prod) | Simulated (no real card charged) |
| **Production Real Money** | Any | Paid | Set `PAYMENT_PROVIDER=stripe`, real `STRIPE_SECRET_KEY` (`sk_live_...`), and `STRIPE_WEBHOOK_SECRET` (`whsec_...`) | Customer via Stripe Checkout |

### How Money Splits on Paid Agents
- All credits use integers: **`1 MESH = 1,000,000 microcredits`**.
- **Default split:** **85%** goes to the **creator's wallet**, **15%** goes to **platform commission** (configurable in **Admin → Settings**).
- If a run fails or times out on the Hosted Runtime, the credit hold is **automatically released** ($0 charged).
- Creators withdraw earnings from **Usage & Billing → Request Payout**; admins approve/mark paid (or reject with automatic wallet refund) in **Admin → Payouts**.
