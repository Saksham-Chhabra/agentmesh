# Getting Started with AgentMesh (Plain-English Guide)

Welcome to **AgentMesh**! If this is your first time here and words like *WWAW*, *HOCON*, *MCP*, or *runtime* sound intimidating—don't worry. This guide explains everything in everyday language, step by step.

---

## 1. What Is AgentMesh?

Think of **AgentMesh** as three things rolled into one:

1. **A Workshop (`Studio`)** — where builders design *teams* of AI helpers (called **agent networks**). One lead helper takes your question and hands subtasks off to specialists (like a Researcher, a Writer, or a Fact-Checker).
2. **A Storefront (`Discover` / Marketplace)** — where anyone can browse published AI teams, see what they do, check pricing and reviews, and test them.
3. **A Safe Runner (`Playground`)** — where you actually run those AI teams, either **free inside your own browser** or **on AgentMesh's servers** when a network is paid or private.

**How is this different from a regular chatbot app?**
A regular chatbot locks your assistant inside one website. On AgentMesh, a public agent network is saved as a simple, portable file (like a recipe card). Other websites can read that recipe card, run the exact same AI team, and even connect two different websites' AI teams together—with your permission.

---

## 2. The Two Ways an Agent Runs

Whenever you click **Run**, AgentMesh uses one of two modes:

| Mode | Where it runs | Who pays for the AI? | Best for |
| --- | --- | --- | --- |
| **Browser Local** | Right inside your browser tab | **You** bring your own AI API key (**BYOK**). AgentMesh charges **0 credits**. | Free, public agents you want to inspect and try privately. |
| **Hosted Paid** | On AgentMesh's backend servers | You use **Mesh Credits** or a monthly subscription (no personal AI key needed for platform models). | Paid agents, private team agents, or calling agents from your own app/script. |

> **Your personal key is safe:** In Browser Local mode, your AI key stays strictly in your browser tab's memory. Closing or refreshing the tab clears it. It is never saved to your chat history or shared with other websites.

---

## 3. Which Account Should You Pick?

When you sign up, your sidebar menu automatically adapts to your role:

- **Consumer** — You just want to find, test, subscribe to, and use AI agents.
  - Tabs you see: `Discover`, `Public Agents`, `Paid Agents`, `Playground`, `Usage & Billing`, `Account & Sessions`.
- **Developer (Creator)** — You want to build, publish, connect tools to, and earn money from AI agents.
  - You get everything above, **plus**: `Studio`, `My Agents`, `Integrations`, `Developer Dashboard`.
- **Admin** — Only for platform operators who manage users, review payouts, adjust platform fees, and moderate listings.

*(Tip: Even logged out, you can explore the landing page, browse `Discover`, `Public Agents`, and `Paid Agents`, and test public agents in `Playground`.)*

---

## 4. Workflow A: Using Agents (First-Time Consumer)

Follow these 4 steps if you want to **try and use** existing agents.

### Step 1: Browse the Catalog
1. Click **Explore Marketplace** on the landing page (or open **`Discover`** in the sidebar).
2. Want only free agents you can run with your own key? Click **`Public Agents`**.
3. Want paid or subscription agents hosted for you? Click **`Paid Agents`**.
   - *Note:* An agent labeled **`Hybrid`** has a public definition **and** offers paid hosted execution—so it intentionally shows up in **both** tabs.
4. Use the search bar and category dropdown to filter results.
5. **Shortcut:** Right-click any agent row to jump straight to details, run it, copy its links, or open the creator's profile.

### Step 2: Inspect an Agent Before Running It
Click **`Details`** on any listing to see:
- What the agent team does and its version number.
- Whether it uses external tools (marked **External tools**).
- Pricing plans (Free, Pay-per-run, Usage-based, or Monthly Subscription).
- Reviews from other users (sign in to leave your own star rating).
- A **Subscribe** button on subscription plans (if you're signed in).

### Step 3: Try a Free Public Agent (`Browser Local`)
1. Click **`Run`** on a public agent. It opens **`Playground`** with that agent's name pre-filled.
2. Make sure the toggle at the top right is set to **`Browser Local`**.
3. Under **1. Network source**, click **`Fetch & validate`**. AgentMesh downloads the agent's blueprint and checks that it's valid.
4. Under **2. Caller router (BYOK)**:
   - Pick a quick preset (`DeepSeek Flash` or `OSS 120B`) or enter any OpenAI-compatible Base URL and Model ID.
   - Paste your own API key (remember: it stays only in memory).
5. Type a task in **Prompt for front agent** and click **`Run locally`**.
6. Watch the reply stream live in nicely formatted Markdown (headings, tables, and copyable code blocks).
7. Open **Delegation trace** below the chat to watch how the lead agent handed work to specialists.
8. Click **`History`** in the top bar anytime to reopen or search past chats. *(Chats are saved locally in your browser; API keys are never saved.)*

### Step 4: Run a Paid or Private Agent (`Hosted Paid`)
1. Open **`Usage & Billing`** and buy **Mesh Credits** (`1 MESH = 1,000,000` tiny microcredits, so tiny per-call charges stay exact).
   - *If you see a banner saying "Hackathon Simulated Payment Mode",* checkouts credit your wallet right away for testing without charging a real card.
   - *If live Stripe is enabled,* you'll check out on Stripe's secure page and credits arrive once payment is confirmed.
2. Open **`Account & Sessions`** → **API keys**.
   - Type a label (like `My Playground Key`) and click **`Create key`**.
   - **Copy the `am_live_...` key immediately**—for security, AgentMesh only saves a one-way scrambled hash and can never show it again.
3. Go to **`Playground`** and switch the toggle to **`Hosted Paid`**.
4. Enter the agent's **Network slug**, choose a **Model tier**, paste your `am_live_...` key into **Bearer API key / session token**, write your prompt, and click **`Execute hosted`**.
5. When it finishes, you'll see the Markdown reply **plus** the exact Mesh Credits charged (or `(subscription)` if your monthly plan covered it).
   - **Fair billing:** Before starting, credits are temporarily placed on hold. If the AI provider fails or times out, the hold is released automatically and you pay **0**.

---

## 5. Workflow B: Building & Selling Agents (First-Time Creator)

Follow these 6 steps if you want to **create and publish** your own AI team.

### Step 1: Set Up Your Creator Profile
1. Sign up as a **Developer**.
2. Go to **`Account & Sessions`** → **Public creator profile**.
3. Pick a short handle (e.g. `maya-labs`), add a short bio and optional website URL, and click **`Save creator profile`**. This appears on all your marketplace listings.

### Step 2: Build Your Agent Team in `Studio`
1. Open **`Studio`** from the sidebar.
2. Give your network a **Title**, a URL-friendly **Slug** (e.g. `research-helper`), a **Description**, and a **Category**.
3. Choose **Visibility**:
   - **Public** — Anyone can view, load, and run it for free (or inspect it if you also attach paid hosting).
   - **Discoverable** — Listed in the marketplace; paid definitions stay locked behind authenticated hosted execution.
   - **Private** — Hidden from the marketplace; only you and people you explicitly invite via **ACL** can access it.
4. Build your team of agents:
   - Your **front agent** (`front_man`) is the "team manager" that talks to the user first.
   - Add specialist agents (like `researcher` or `writer`) and write plain-English **System instructions** telling each one what to do.
   - **Drag on the visual canvas** to connect agents: drag from one agent's output dot and drop onto another agent to let them delegate tasks. Click an arrow to remove it.
   - Use the **Visual Schema Builder** if you want structured input/output fields instead of free text.
   - Hover over any **`?`** icon to read a short help card right beside that setting.
5. Click **`Save`**. AgentMesh checks your graph for mistakes (like circular loops or missing connections) and generates standard **Neuro SAN HOCON** behind the scenes.

### Step 3: Publish a Version in `My Agents`
1. Open **`My Agents`**. You'll see cards for every network you saved.
2. **Shortcut:** Right-click any card for a quick menu (`Open in Studio`, `Run in Playground`, `Publish`, `Pricing Plans`, `Version History`, `Copy manifest URL`, `Unpublish`, `Delete`).
3. Click **`Publish`**, confirm a version number (like `1.0.0`), add optional docs, and click **`Publish immutable version`**.
   - Every published version is locked like a snapshot so users always get predictable behavior. Edit in Studio and publish `1.0.1` whenever you ship updates!
4. For **Private** or **Discoverable** networks, click **`ACL`** to invite specific users by email (`read`, `execute`, or `manage`).

### Step 4: Choose How (or If) to Charge
1. On your network card in **`My Agents`**, click **`Pricing`**.
2. Pick a billing mode:
   - **Free** — zero cost, great for open public networks.
   - **Per invocation** — flat fee per run.
   - **Usage-based** — base fee plus per-1,000 input/output tokens.
   - **Monthly subscription** — recurring access with an optional monthly run allowance.
3. Click **`Add pricing plan`**. You can edit, deactivate, or reactivate plans anytime.

### Step 5: Connect External Tools (Optional)
Want your agents to fetch live data or interact with another app?
1. Open **`Integrations`** → **`Register MCP server`**.
2. Enter the server's HTTPS URL. If it needs a secret token, enter **only the server environment variable name** (e.g. `GITHUB_MCP_TOKEN`), never the raw secret itself.
3. Click **`Discover & Test`** to fetch the server's available tools, approve the specific tools you trust, and test one safely.
   - Write actions (tools that modify data) always require explicit confirmation before running.
4. At the bottom of `Integrations`, you can also view and copy your **Live WWAW Manifest** URL (`/.well-known/agent-manifest.json`).

### Step 6: Monitor Usage & Cash Out Earnings
1. Open **`Developer Dashboard`** to track total runs, token usage, average response time, failure rate, and revenue across your networks.
2. Open **`Usage & Billing`** → **Creator Earnings & Payouts** to see:
   - Gross revenue, platform commission (default `15%`), and your net earnings.
   - Submit a payout request (admin approves and marks paid; if rejected, credits automatically return to your wallet).

---

## 6. Using an Agent on Your Own Website

If you want your own website or app to talk to a published AgentMesh network:
- **For free public networks:** Copy the manifest URL from `Integrations` (or the agent's `Details` modal) and load it directly in JavaScript with `@agentmesh/browser-runtime`.
- **For paid or private networks:** Call the Hosted Runtime endpoint (`POST /v1/execute`) from your server using your `am_live_...` API key in the `Authorization: Bearer` header.

See [INTEGRATION_GUIDE.md](./INTEGRATION_GUIDE.md) for copy-paste code snippets.

---

## 7. Quick Jargon Buster (Plain English)

| Term | What it actually means |
| --- | --- |
| **Agent Network** | A team of 1 or more AI helpers connected together so a lead helper can pass work to specialists. |
| **Front Agent (`front_man`)** | The single "front desk" helper that receives the user's message and coordinates the rest of the team. |
| **WWAW** | *Worldwide Agentic Web* — an open standard that lets websites publish and share AI agents over normal HTTPS links. |
| **Manifest** | A public JSON directory file (`/.well-known/agent-manifest.json`) listing which agents a site shares and where to download them. |
| **HOCON** | A clean, readable configuration format (similar to JSON) used inside `Studio` to define agent teams. |
| **BYOK** | *Bring Your Own Key* — running free public agents in your own browser using your own OpenAI-compatible AI key. |
| **Mesh Credits (`MESH`)** | AgentMesh's prepaid balance for paid hosted runs (`1 MESH = 1,000,000` tiny microcredits). |
| **MCP** | *Model Context Protocol* — a standard way for agents to use external tools (like GitHub, docs search, or databases). |
| **Origin Consent** | A popup asking your permission before your browser contacts a different third-party website's agents. |
| **`sly_data`** | Private hidden context data. AgentMesh strips it by default and **never** sends it across different websites. |
| **Hybrid badge** | An agent that is publicly viewable **and** also offers paid/subscription hosted execution. |

---

## 8. Everyday Shortcuts & Helpful Features

- **`?` Help Cards:** Hover (or click on touchscreens) any little question-mark icon across Studio, Playground, Billing, Integrations, and Account to see an inline explanation right next to your cursor.
- **Right-Click Context Menus:** Right-click network cards in `My Agents` or listing rows in `Discover` / `Public Agents` / `Paid Agents` for fast actions.
- **`⌘K` / `Ctrl+K` Quick Jump:** Opens a command palette to jump to any page instantly from your keyboard.
- **Hover Tooltips:** Icon buttons show short tooltips after a brief pause—and slide smoothly to neighboring buttons while you scan.
- **Motion Pause Control:** On the landing page header, click the pause button anytime if you prefer reduced motion (AgentMesh also respects your OS's reduced-motion setting automatically).
- **Playground History:** Saves your past Browser Local and Hosted Paid chats per account in your browser so you don't lose useful outputs.

---

## 9. Quick Troubleshooting FAQ

- **Why does `Browser Local` ask for my own API key?**
  Because Browser Local runs straight from your browser to your AI provider—AgentMesh isn't in the middle and doesn't pay for or see those calls.
- **I published an agent—why didn't it show up right away?**
  Check two things: (1) Visibility must be **Public** or **Discoverable** (Private agents are intentionally hidden). (2) Make sure you clicked **Publish** in `My Agents`, not just **Save** in `Studio`.
- **Why does a button say "Sign in" or "Developer role required"?**
  Viewing and testing public agents works logged out, but buying credits, saving chats under your account, and building/publishing agents require signing in with the matching role.
- **Why does `Stripe gateway unavailable` or `Model provider unavailable` appear?**
  AgentMesh never fakes payments or AI answers. If a server owner hasn't configured real Stripe or AI keys in `.env`, the app clearly tells you it's unavailable.
- **Where are the deeper technical docs?**
  - Interactive diagrams & full architecture: [archify/agentmesh-documentation.html](./archify/agentmesh-documentation.html)
  - Human-readable architecture guide: [ARCHITECTURE.md](./ARCHITECTURE.md)
  - Design decisions & deep FAQ: [DESIGN_DECISIONS.md](./DESIGN_DECISIONS.md)
  - Running locally & developer setup: [HELP.md](./HELP.md)
  - Embedding agents on another site: [INTEGRATION_GUIDE.md](./INTEGRATION_GUIDE.md)
