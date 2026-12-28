# AgentMesh — Design Decisions & Plain-English Concept Guide

This document explains *why* AgentMesh is designed the way it is, and answers every technical question that comes up when using Studio, Integrations, Accounts, and Admin Governance.

---

## Part 1: Architectural Decision Records (ADRs)

### ADR-001: Separate Control Plane (`api`) from Hosted Executor (`hosted-runtime`)
- **Decision:** Run `apps/backend/api` (`:4000`) and `apps/backend/hosted-runtime` (`:4100`) as two separate Fastify processes.
- **Why:** If a long-running LLM call or malicious/slow prompt ties up the executor, account logins, marketplace browsing, and billing webhooks remain snappy and responsive. It also isolates model API keys inside the executor.

### ADR-002: Portable Neuro SAN Representation (HOCON Authoring → JSON Publishing)
- **Decision:** Store editable drafts as structured JSON + Neuro SAN-compatible HOCON, and publish immutable resolved `network.json` artifacts.
- **Why:** Anyone can inspect, version, export, or host a published network outside AgentMesh without proprietary lock-in.

### ADR-003: Dynamic `/.well-known/agent-manifest.json` Instead of a Static File
- **Decision:** Generate `/.well-known/agent-manifest.json` dynamically from published DB records on every `GET` request (see [publish.ts](../apps/backend/api/src/routes/publish.ts)).
- **Why:** As soon as a developer publishes or unpublishes a public network, the manifest immediately reflects it — no stale static file rebuilds, and private networks are guaranteed never to leak into it.
- **Where are the actual JSON files?**
  - The manifest itself is an **HTTP endpoint**: `http://localhost:4000/.well-known/agent-manifest.json` (proxied via Vite at `http://localhost:5173/.well-known/agent-manifest.json`).
  - Published per-network JSON artifacts *are* written to disk locally at `data/artifacts/<slug>/<version>/network.json` (and `links.json` if the network links to peer sites).

### ADR-004: Integer Microcredits Ledger (`1 MESH = 1,000,000`)
- **Decision:** Never store balances or prices as floating-point dollars/decimals.
- **Why:** `0.1 + 0.2 !== 0.3` in IEEE-754 floats causes penny drift in billing ledgers. Integer microcredits make atomic reservations, 15% commission splits, and refunds 100% exact.

### ADR-005: Explicit Dev/Hackathon vs. Production Boundaries
- **Decision:** Support `PAYMENT_MODE=simulated`, `MAIL_PROVIDER=dev_outbox`, and `ALLOW_DEV_SEED=true` strictly when `NODE_ENV !== "production"`.
- **Why:** Hackathons and local demos need zero-friction end-to-end testing without blocking on real bank cards or SMTP servers, **while guaranteeing** production deployments can never accidentally simulate payments or expose dev outbox emails.

### ADR-006: Hub-and-Spoke Tool Delegation
- **Decision:** Expose sub-agents to their parent as JSON-Schema tools rather than hardcoding a fixed pipeline chain.
- **Why:** The `front_man` agent adapts dynamically — answering simple questions immediately, calling one specialist for focused tasks, or calling Specialist A then feeding A's answer into Specialist B for complex workflows.

### ADR-007: Role-Aware UI Navigation
- **Decision:** Tailor sidebar tabs to the signed-in user's role.
- **Why:** Consumers discovering and running agents don't need authoring clutter (`Studio`, `My Agents`, `Integrations`, `Developer Dashboard`); they get `Public Agents` and `Paid Agents` right up front. Developers get the full authoring toolkit; Admins add `Admin Governance`.

---

## Part 2: Plain-English Glossary & Concept FAQ

### 1. What is the use of adding an API key in Account & Sessions?
Browser login uses an `HttpOnly` session cookie (great for clicking around the website). **API keys (`am_live_...`)** are for calling the **Hosted Execution Runtime (`POST http://127.0.0.1:4100/v1/execute`) from outside the browser** — for example from your own backend server, Python script, CLI, CI pipeline, or mobile app — without needing a cookie jar.
- Shown **once** at creation; stored only as a SHA-256 hash.
- Revoking a key cuts off that script immediately without logging out your browser.

### 2. What is `Private Context (sly_data) Policy`?
`sly_data` (from Neuro SAN) is **out-of-band private context** that sits *beside* the chat prompt — things like `user_id`, `tenant_id`, internal record IDs, or private user preferences that you **don't want blindly dumped into the LLM prompt or leaked to external websites**.
- **`deny_by_default (strict)`:** Strips **all** `sly_data` before calling an agent or tool. Safest default!
- **`allowlist`:** Lets **only** the exact keys you list pass through inside the same network.
- **Extra safety rule:** When calling a **cross-origin peer website**, `packages/browser-runtime` **always strips `sly_data` completely**, even if a peer claims to allow it.

### 3. What is `Allowed sly_data Keys (comma-separated)`?
Only active when policy is set to `allowlist`. Example:
```text
tenant_id, user_locale, currency
```
If the caller supplies `{ tenant_id: "acme", secret_token: "xyz", user_locale: "en-IN" }`, only `tenant_id` and `user_locale` are allowed through — `secret_token` is dropped.

### 4. What is `Activation Command`?
It's the **kickoff instruction / trigger message** attached to an agent node in Neuro SAN's network spec — telling the agent *what to do right when it starts running*.
Example:
> `"Begin orchestration and produce a structured final answer."`
Think of **System Instructions** as *"who you are & your rules"*, and **Activation Command** as *"your opening objective when invoked."*

### 5. What are `MCP Tool Refs (comma-separated)`?
**MCP (Model Context Protocol)** lets agents call external tools (like GitHub search, Jira lookup, database readers, or internal APIs) registered in your **Integrations** tab.
Format: `<server-slug>:<tool-name>` (comma-separated), e.g.:
```text
github-mcp:list_issues, docs-mcp:search_docs
```
Only approved tools listed here are exposed to that agent. You can also click the quick-attach pills right below the input in Studio once you've registered and approved tools in **Integrations**.

### 6. What are `Cross-origin peer links (links.json)`?
This is the core of the **Worldwide Agentic Web (WWAW)**. Instead of copying someone else's agents into your network, you can link to an agent network **hosted on a completely different website**:
- **`alias`:** Short local name (e.g. `weather`). Your agents can reference it as `peer:weather`.
- **`networkName`:** Exact network slug published on that external website.
- **`manifestUrl`:** That external website's `agent-manifest.json` URL (e.g. `https://weather.example/.well-known/agent-manifest.json`).
When published, AgentMesh compiles those links into `links.json`. At runtime, your browser asks the user for **origin consent** before contacting the external site, fetches its network JSON, and executes it using **your** LLM router (never sending your API key or `sly_data` to the peer site!).

### 7. Does a user's question go through every sub-agent sequentially, or does A's output go to B?
Neither is forced blindly! It is **orchestrated hub-and-spoke delegation** (see [delegation-flow.svg](./diagrams/delegation-flow.svg)):
- The question enters **`front_man`**.
- `front_man` decides which sub-agents (tools) to call.
- Every sub-agent returns its answer **back to `front_man`**.
- If the task needs two steps (e.g. *research* then *write*), `front_man` calls `researcher` first, receives the findings, and then calls `writer` passing those findings inside the prompt/args!
- If the task is simple, `front_man` can answer immediately without wasting tokens on unneeded sub-agents.

### 8. What is the `Networks` tab in the Admin account?
It is the **platform-wide moderation console** for every network created by *any* user on AgentMesh:
- Inspect every network's slug, visibility (`public` / `discoverable` / `private`), latest published version, and status.
- Change any network's status — e.g. set a malicious, broken, or policy-violating network to **`suspended`** to immediately hide it from the Marketplace and block Hosted Runtime execution without deleting the audit record.
