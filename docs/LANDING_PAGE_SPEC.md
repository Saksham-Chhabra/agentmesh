# AgentMesh — Landing Page Design Specification

A high-detail, implementation-ready design blueprint for the **AgentMesh** public landing page.

**Design Goal:** Stop visitors in the **first 2 seconds** with real substance — **matte black canvas, crisp hairline geometry, restrained semantic colored blocks, and live interactive product surfaces** right above the fold. No empty buzzword hero, no glowing purple AI blobs, no generic SaaS filler.

**Aesthetic Benchmark:** Combines the dark-surface discipline of **Linear**, the monospace precision of **Vercel**, and the crisp bento interactivity of **Raycast**, mapped directly onto AgentMesh's existing anodized graphite tokens (`apps/web/src/index.css`).

---

## 1. Visual Identity & Color Tokens

Never use pure flat `#000000` with screaming neon accents. Build depth through **4 stepped matte-black surfaces** + **3 restrained semantic block tints** (each color *means* something real in AgentMesh).

### Base Surfaces (85% of the page)
| Token | Hex / Value | Usage |
| --- | --- | --- |
| `--bg-canvas` | `#08090b` | Page root background (deeper than app console `#0b0c0e` for dramatic first impression) |
| `--bg-recessed` | `#0c0e11` | Terminal panes, code strips, footer band |
| `--bg-surface` | `#121418` | Standard bento cards, modals, floating HUD panels |
| `--bg-elevated` | `#171a20` | Hover state, active tab pills, secondary button fill |
| `--border-hairline` | `rgba(255, 255, 255, 0.08)` | Default 1px card borders (brightens to `0.18` on hover) |
| `--border-strong` | `rgba(255, 255, 255, 0.16)` | Primary interactive hero artifact border |
| `--text-primary` | `#f1f3f5` | Headlines, primary button surface (bone white, never harsh `#fff`) |
| `--text-secondary` | `#b4bac4` | Subheadings, table labels, active descriptions |
| `--text-muted` | `#8b93a1` | Metadata, hints, captions (minimum AA contrast `≥ 4.5:1`) |

### Restrained Colored Blocks (15% of the page — Semantic Only!)
Rather than painting bright rainbow gradients, use **deeply desaturated translucent surface washes** (`6–9%` opacity) paired with a crisp **tinted hairline border** (`22–28%` opacity) and a **1px top inner highlight**. Each color represents a real product primitive:

| Primitive | Tint Background | Border Hairline | Accent Ink | Where Used |
| --- | --- | --- | --- | --- |
| **Sage — Live & Browser-Local** | `rgba(92, 214, 141, 0.07)` | `rgba(92, 214, 141, 0.24)` | `#5cd68d` | Public networks, BYOK `$0` runs, live uptime dots, verified badges |
| **Steel — Protocol & Cross-Origin** | `rgba(141, 179, 209, 0.07)` | `rgba(141, 179, 209, 0.24)` | `#8db3d1` | `agent-manifest.json`, `links.json`, peer consent, WWAW spec |
| **Amber — Hosted & Monetized** | `rgba(216, 167, 92, 0.07)` | `rgba(216, 167, 92, 0.26)` | `#d8a75c` | Mesh Credits, Stripe Checkout, subscriptions, creator payouts |
| **Crimson — Blocked / Policy** | `rgba(226, 125, 125, 0.06)` | `rgba(226, 125, 125, 0.22)` | `#e27d7d` | Stripped `sly_data`, blocked cycles, unconfirmed write protection |

### Texture & Lighting (Restraint Rule)
- **Dot grid backdrop:** `24px × 24px` pattern, `rgba(255,255,255,0.045)` behind hero and bento section only.
- **Single soft radial wash:** One cool slate spotlight centered behind the hero artifact (`radial-gradient(60% 45% at 50% 0%, rgba(141,179,209,0.10), transparent 70%)`).
- **Noise grain overlay:** Fixed `pointer-events: none` SVG turbulence grain at `opacity: 0.025` for subtle anodized-aluminum texture.
- **Strictly forbidden:** Purple/pink/cyan neon glows, rainbow text gradients, stock robot illustrations, floating cartoon brains.

---

## 2. Typography System

- **Display / Headings:** `Inter` or `Geist` (`font-weight: 600`, tight tracking `-0.03em` on H1, `-0.02em` on H2).
- **Body / UI:** `Inter` / system sans (`14px–16px`, `line-height: 1.55–1.6`, max measure `60ch`).
- **Code / Metrics / Manifests:** `JetBrains Mono` / `ui-monospace` with **`font-variant-numeric: tabular-nums`**.

| Element | Desktop (`1440px`) | Mobile (`390px`) | Weight / Tracking |
| --- | --- | --- | --- |
| Hero H1 | `56px` / `1.04` | `36px` / `1.08` | `600` / `-0.035em` |
| Section H2 | `34px` / `1.12` | `26px` / `1.16` | `600` / `-0.025em` |
| Bento Card Title | `18px` / `1.25` | `17px` / `1.25` | `600` / `-0.015em` |
| Hero Lead | `17px` / `1.55` | `15px` / `1.55` | `400` / `normal` |
| Body / Card Copy | `14px` / `1.55` | `14px` / `1.55` | `400` / `normal` |
| Badges / Mono URLs | `12px` / `1.4` | `12px` / `1.4` | `500` / `tabular-nums` |

---

## 3. Above-the-Fold Composition (The "One-Look" Hook)

**Critical rule:** At `1440 × 900`, the visitor MUST immediately understand *what AgentMesh is* AND see *real visual proof* without scrolling a single pixel.

### Layout Grid (Asymmetric 5 / 7 Split inside `max-w-[1200px]`)
```text
┌────────────────────────────────────────────────────────────────────────────┐
│ [◉ AgentMesh]        Discover   Runtime   Pricing   Docs       [Sign in] [Launch Studio] │
├────────────────────────────────────────────────────────────────────────────┤
│                                                                            │
│  ● WWAW MVP 0.3 · Open Agent Infrastructure      ┌──────────────────────┐  │
│                                                  │  LIVE NETWORK GRAPH  │  │
│  Publish multi-agent                             │   [coordinator]      │  │
│  networks once.                                  │    ↙         ↘       │  │
│  Run them anywhere.                              │ [research]  [writer] │  │
│                                                  │      ↘ (consent)     │  │
│  Compose portable Neuro SAN agent teams,         │  [peer:weather]      │  │
│  serve them over CORS with one manifest,         ├──────────────────────┤  │
│  and monetize private runs with atomic           │ GET /.well-known/    │  │
│  Mesh Credits.                                   │   agent-manifest.json│  │
│                                                  │ 200 OK · CORS *      │  │
│  [Launch Studio →]   [Explore Marketplace]       └──────────────────────┘  │
│                                                                            │
│  ✓ Browser BYOK ($0)  ✓ Hosted Paid  ✓ MCP Ready  ✓ Zero Key Leaks        │
└────────────────────────────────────────────────────────────────────────────┘
│  3 Colored-Tint Anchor Tiles (visible peeking above the fold at 900px!):  │
│  ┌─ SAGE ──────────────┐ ┌─ STEEL ─────────────┐ ┌─ AMBER ─────────────┐  │
│  │ Public · Run Free   │ │ Cross-Site WWAW     │ │ Hosted · Earn 85%   │  │
│  │ Visitor's own key   │ │ Link any peer site  │ │ Atomic Mesh Credits │  │
│  └─────────────────────┘ └─────────────────────┘ └─────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────┘
```

### Exact Hero Copy
- **Eyebrow Pill** (`12px` mono, steel border): `WWAW MVP 0.3 · Neuro SAN Compatible`
- **H1:** `Publish multi-agent networks once. Run them anywhere.`
- **Subhead:** `Compose specialist AI teams visually or in HOCON, publish portable JSON manifests, execute free in the browser with BYOK, or monetize private hosted runs with atomic Mesh Credits.`
- **Primary CTA** (bone-white `#f1f3f5`, dark text `#08090b`): `Launch Studio`
- **Secondary CTA** (surface `#121418`, hairline border): `Explore Marketplace`
- **Hero Artifact (Right Side):** A **live interactive mini-widget** with 3 clickable tabs inside the card:
  1. **Graph** — Live SVG preview of `coordinator → researcher → writer` + dotted `peer:weather` link with pulsing sage status dot.
  2. **Manifest** — Syntax-highlighted `/.well-known/agent-manifest.json` with a real **Copy URL** button.
  3. **Run** — Sample streamed delegation trace (`front_man` calling `researcher`, returning structured Markdown).
- **Bottom-of-fold 3 Colored Blocks:** Peeking into view at `900px` height to pull the eye downward and give an instant 3-pillar summary (**Sage: Browser-Local**, **Steel: Cross-Origin**, **Amber: Monetized Hosted**).

---

## 4. Full Section-by-Section Blueprint

### Section 1 — Sticky Glass Navbar (`h-16`)
- Left: 3-node monochrome SVG `MeshMark` + `AgentMesh` wordmark.
- Center: `Marketplace`, `How it Works`, `Architecture`, `Pricing`, `Docs`.
- Right: `Sign in` (ghost text button) + `Launch Studio` (bone-white pill, `min-h-[34px]`).
- Surface: `rgba(8, 9, 11, 0.78)` with `backdrop-filter: blur(14px)` and `1px` bottom hairline only after scroll `> 20px`.

### Section 2 — Hero + 3 Semantic Color Anchor Blocks
Described in Section 3 above.

### Section 3 — Proof / Specs Strip (`h-auto`, single hairline bar)
Monospace telemetry strip (zero fake customer logos!):
- `100% Portable` — `HOCON → Resolved JSON`
- `1,000,000` — `Microcredits per MESH (zero float drift)`
- `85% / 15%` — `Creator revenue / platform fee`
- `0 Key Leaks` — `Caller router always wins`

### Section 4 — Feature Bento Grid (Strict 3-Column Layout, 2 Card Sizes)
One **2×1 hero card** + **4 focused 1×1 cards**, using restrained colored washes strictly to reinforce meaning:

1. **Visual Studio + Safe HOCON (`2×1`, Neutral Graphite)**
   - Mini interactive preview: drag nodes on SVG canvas, toggle **Fields / JSON** schema builder, compile directly to Neuro SAN HOCON.
   - Caption: *"Author visually, export cleanly. Every draft validates cycles, delegation depth, and leaked secrets before publishing."*
2. **Browser-Local BYOK Runtime (`1×1`, Sage Tint)**
   - Tiny chip: `$0 platform cost`. Shows `api.deepseek.com` called straight from browser memory.
   - Caption: *"Public networks execute client-side. Visitors bring their own key — you never foot their token bill."*
3. **Cross-Origin Peer Composition (`1×1`, Steel Tint)**
   - Mini origin-consent prompt mockup: `Allow weather.example? [Deny] [Allow]`.
   - Caption: *"Delegate across completely independent websites via `links.json` with explicit per-origin consent."*
4. **Atomic Mesh Credits & Payouts (`1×1`, Amber Tint)**
   - Mini receipt readout: `reserve 0.2000 → capture 0.1400 → creator +0.1190 MESH`.
   - Caption: *"Subscriptions, pay-per-run, usage-based billing, and automatic hold release on failed runs."*
5. **Untrusted-First Security (`1×1`, Crimson Tint)**
   - Tiny shield checklist: `sly_data stripped cross-origin`, `MCP write confirmation`, `SSRF guard`.
   - Caption: *"Peer prompts never hijack your model router, read your API keys, or fire unapproved writes."*

### Section 5 — Dual-Mode Execution Comparison (`Browser Local` vs. `Hosted Paid`)
Two crisp side-by-side panels with a subtle vertical divider (`1px rgba(255,255,255,0.08)`):
- **Left Panel (Sage top hairline):** `Browser Local · Public Networks`
  - Code snippet: `loadWwawNetwork()` + `executeNetwork()`
  - 4 checkmarks: Zero backend cost, inspectable JSON, BYOK in memory, cross-site peer consent.
- **Right Panel (Amber top hairline):** `Hosted Runtime · Paid & Private`
  - Code snippet: `curl POST /v1/execute -H "Authorization: Bearer am_live_..."`
  - 4 checkmarks: Hidden system prompts, DeepSeek Flash / OSS 120B, monthly subscription allowance, Stripe-backed earnings.

### Section 6 — 3-Step Developer Workflow (Horizontal Timeline)
Clean numbered monospace steps connected by a subtle dashed line:
- **`01` Author** — Build multi-agent team in Studio with visual graph, schemas & MCP tools.
- **`02` Publish** — Freeze an immutable semver version (`v1.0.0`); auto-serves `agent-manifest.json` + CORS.
- **`03` Embed or Monetize** — Drop the manifest URL into your own site or sell hosted runs with `am_live_` keys.

### Section 7 — Pricing & Economics Transparency
3 aligned hairline columns (never gimmicky "BEST VALUE!" ribbons):
- **Open Public (`Free`)** — `$0` / unlimited browser runs via BYOK.
- **Hosted Credits (`Pay as you go`)** — `1 MESH = $1.00` (configurable), atomic reserve/capture, unused holds refunded on failure.
- **Creator Revenue (`85% Keep`)** — `15%` platform fee, withdrawable via Admin-reviewed payouts.

### Section 8 — Live Code Integration Tabs
Single recessed terminal card (`#0c0e11`) with tab switchers:
- `Browser JS (WWAW)`
- `Hosted REST (cURL)`
- `Node / Server Proxy`
Each includes a real **Copy** button and syntax-highlighted monospace lines.

### Section 9 — Final CTA Band
Restrained matte panel with subtle top steel-to-transparent hairline sheen:
- Headline: `Build networks that outlive your app.`
- Actions: `Create Developer Account` (bone-white) + `Read Architecture Docs` (secondary).

### Section 10 — Minimal Footer
4 compact columns (`Product`, `Developers`, `Protocol`, `Legal/Status`) + bottom bar with live status indicator dot (`● All systems operational`) and `Built on WWAW MVP 0.3`.

---

## 5. Motion & Interaction Choreography

All animations respect `@media (prefers-reduced-motion: reduce)` and use crisp GPU-only properties (`transform`, `opacity`).

- **Easing curve:** `cubic-bezier(0.22, 1, 0.36, 1)` (snappy settle, zero rubbery bounce).
- **Hero mount:** Staggered fade + `translateY(10px → 0)` over `420ms` (`0ms` eyebrow, `60ms` H1, `120ms` CTA, `160ms` interactive graph card).
- **Bento card spotlight (optional enhancement):** Subtle `radial-gradient(280px circle at var(--mx) var(--my), rgba(255,255,255,0.05), transparent 70%)` following pointer hover on desktop only (`@media (hover: hover) and (pointer: fine)`).
- **Hero Graph pulse:** Quiet 1-second dashed edge travel along `coordinator → researcher` indicating live orchestration (pauses on hover).
- **Border brighten:** Card hairline smoothly transitions `0.08 → 0.18` over `150ms`.

---

## 6. Responsive Collapse Strategy

| Breakpoint | Layout Rules |
| --- | --- |
| **Desktop (`≥ 1024px`)** | Asymmetric 5/7 hero split; 3-column bento grid; 2-column Browser vs. Hosted split; horizontal 3-step timeline. |
| **Tablet (`768px–1023px`)** | Stacked hero (copy centered/left, interactive card full width below); 2-column bento grid (`2×1` spans full width). |
| **Mobile (`390px`)** | Single column; Hero H1 `36px`; 3 semantic colored anchor tiles stack cleanly with full padding; sticky navbar collapses links into drawer; code blocks scroll horizontally *inside* their container with zero page overflow. |

---

## 7. Implementation Checklist & Anti-Slop Audit

- [ ] No pure `#000000` flat void — use `#08090b` → `#0c0e11` → `#121418` layering.
- [ ] Every colored block maps to a real semantic meaning (Sage = Browser/Free, Steel = WWAW/Cross-Origin, Amber = Hosted/Paid, Crimson = Security/Blocked).
- [ ] Maximum 3 accent colors visible side-by-side; saturation stays muted (`≤ 45%`).
- [ ] Hero contains real, inspectable UI content (live graph, manifest URL, sample trace) above the fold at `1440×900`.
- [ ] Zero fake testimonials, zero invented user counts, zero decorative purple blobs.
- [ ] Minimum font size `12px` across every badge, pill, and code snippet; `tabular-nums` on every metric.
- [ ] Keyboard focus rings (`:focus-visible`) on every button, tab, and copy control.
- [ ] Full `prefers-reduced-motion` support.
