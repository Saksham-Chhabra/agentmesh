# Reference Specifications & nsDeploy Reuse Analysis

## Inspection Note

Direct `git clone` access to `github.com` encountered connection resets/DNS errors in this build environment. Architecture and schema contracts below are grounded strictly in verified public documentation from:
- `cognizant-ai-labs/agentic-web` (`docs/worldwide_agentic_web_mvp_spec.md`)
- `cognizant-ai-lab/nsdeploy` (`README.md`, `docs/actions.md`, `runtime-build/`, `steward.py`)
- `cognizant-ai-lab/neuro-san` (`docs/agent_hocon_reference.md`)
- `cognizant-ai-lab/neuro-san-studio` (`registries/`, `coded_tools/`, `mcp/`, `toolbox/`)

Whenever upstream `nsdeploy` source is cloned/vendored locally, `packages/browser-runtime` provides an explicit adapter boundary to mount or wrap the Vite-bundled `nsdeploy` runtime output without touching the Control Plane, DB, or UI.

---

## Key Verified Specification Concepts

### 1. Worldwide Agentic Web (WWAW) MVP Profile (`worldwide-agentic-web-mvp-0.3`)
- **`agent-manifest.json`** (published at `/.well-known/agent-manifest.json` or site root):
  - Declares `spec_profile`, `site`, `networks[]` (name, version, `front_agent` / `front_man`, `network_url`, `links_url`, capabilities, policies), `allowed_peers`, and visitor router policy.
- **Resolved Network Definition (`<name>.network.json`)**:
  - Pure declarative JSON data (no server code execution required).
  - Served over ordinary HTTPS with `Access-Control-Allow-Origin: *`.
- **Peer Links (`links.json`)**:
  - Maps named external agent references to canonical HTTPS URLs for cross-origin composition.
- **Keyless Browser Execution**:
  - Visitor runs networks in the browser using their selected inference router/BYOK credentials so public site hosts don't pay visitor inference bills.
  - Cross-origin network loading requires explicit visitor consent and respects CORS.

### 2. Neuro SAN Agent Network HOCON Format
Top-level keys supported by our authoring schema:
- `llm_config` (abstracted in AgentMesh so model credentials stay decoupled from agents)
- `tools` (array of agent/tool specs; **first agent in `tools` is the `front_man`**)
- `commondefs` (`replacement_strings`, `replacement_values`)
- `metadata` (`description`, `tags`)
- Execution guardrails: `max_steps`, `max_iterations`, `max_execution_seconds`, `max_attempts`
- `error_formatter`, `error_fragments`, `toolbox_info_file`, `sly_data_schema`, `verbose`

Individual agent specification keys:
- `name` (unique handle)
- `function` (`description`, `parameters` JSON Schema)
- `instructions` (system guidance)
- `command` (activation directive)
- `tools` (allowed downstream sub-agents, coded tools, or MCP tool references)
- `allow` (delegation/access constraints)

---

## `nsdeploy` Component Reuse Matrix

| `nsdeploy` Component | Role in Upstream Repo | AgentMesh Strategy | Rationale |
|----------------------|-----------------------|--------------------|-----------|
| **Browser Runtime (`runtime-build/` Vite bundle)** | Executes resolved `.network.json` graphs inside visitor's browser | **Reuse / Wrap** in `packages/browser-runtime` (Ph 4) | Proven zero-backend WWAW execution core; wrap with AgentMesh consent dialog, budget tracker, and model-router adapter |
| **HOCON -> `.network.json` Resolver (`pyhocon`)** | Compiles HOCON (`commondefs`, substitutions, includes) to pure JSON | **Adapt** in Control Plane publishing pipeline (Ph 2–3) | Support TypeScript/Node compiler (or isolated Python worker calling `pyhocon`) while validating output against strict Zod schemas and stripping forbidden keys |
| **`agent-manifest.json` & `links.json` Generator** | Emits WWAW discovery artifacts with canonical `--site-url` | **Extend** in Phase 3 | Generate per-version artifacts enforcing `public` / `discoverable` / `private` visibility rules |
| **Router Contract (`/v1` & `/byok/v1`)** | Separates local mock router from visitor BYOK OpenAI-compatible router | **Adapt** in `packages/model-router` | Add platform-hosted `deepseek-flash` & `gpt-oss-120b` tiers with caller-controlled precedence and zero secret leaks |
| **MCP Proxy (`/ext-mcp/`) & Action Bridges (`actions.js`)** | Exposes tools via MCP/WebMCP across origins | **Adapt** in `services/hosted-runtime` & `packages/browser-runtime` (Ph 5 & 8) | Add server-side JSON-schema validation, allowlist checks, rate limits, and credit metering before tool execution |
| **Private Steward (`steward.py`, `_private_steward.hocon`)** | Operator-side runtime loading public networks safely | **Conceptual Pattern Only** | Mirrors AgentMesh's authenticated `services/hosted-runtime` execution service for private/paid networks |
| **Static `index.html` Packager** | Generates single-site demo HTML | **Replace** with `apps/web` Marketplace & Studio | AgentMesh is a multi-tenant publishing platform, though Phase 3 can export standalone static WWAW bundles per network |

## Explicit Gaps Addressed by AgentMesh

`nsdeploy` intentionally focuses on deploying single static sites without accounts, monetization, or multi-tenant governance. AgentMesh adds:
1. Multi-role authentication & RBAC (`consumer`, `developer`, `admin`).
2. Multi-tenant versioned registry with visibility enforcement (`private` never leaked).
3. Atomic double-entry **Mesh Credits** ledger with reservation/capture/refund semantics.
4. Separate authenticated **Hosted Runtime** with server-side MCP validation and metering.
5. Marketplace discovery, reviews, developer analytics, and security audit trails.
