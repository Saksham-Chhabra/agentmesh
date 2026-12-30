# AgentMesh — 2:00 Vivid SaaS Launch Film & Explainer (v2 · Real UI + Flowing Motion)

**Format:** `1920×1080` · `30 fps` (or `60 fps` master) · **No AI voiceover baked in** — script cues included below so your 3 speakers can record real voiceovers later and drop them on exact beat markers.  
**Visual Benchmark:** Stripe × Linear × Raycast launch film — **never a slide deck**.  
**Color Direction:** Vivid, continuously flowing liquid mesh gradients / iridescent 3D light ribbons shifting organically with each chapter:
- **Hook / AgentMesh:** Electric Indigo `#5B5BFF` → Cyan `#00D4FF` → Deep Ink `#090B14`
- **DineBook Chapter:** Warm Coral `#FF5E3A` → Molten Amber `#FFB347` → Espresso `#120C09`
- **StayFinder Chapter:** Emerald Teal `#10B981` → Ice Aqua `#38BDF8` → Midnight Slate `#081318`
- **Finale:** Full-spectrum flowing ribbon (`#5B5BFF` → `#FF5E3A` → `#10B981`) converging into crisp white AgentMesh lockup.

---

## Core Direction Rules (Fixing Every Issue From v1)
1. **Zero hard cuts between "pages."** Every beat connects to the next via **one continuous 3D camera rig**: Z-axis zoom-through a button into the next app, shared-element card morph, angled 3D whip-pan with motion-blur streak, or a flowing liquid color sweep.
2. **Real product screens in every scene — never blank boxes.** Capture real HiDPI screenshots and sped-up `2×–3×` Playwright screen recordings from:
   - **AgentMesh** (`:5173`): `LandingPage`, `MarketplaceSection`, `StudioView` (MCP + `links.json`), `NetworkGraph`, `PlaygroundView`, `MyAgentsView`, `BillingView`, `DeveloperDashboardView`.
   - **DineBook** (`:5181`): Home Directory, Restaurant Detail & Booking, Concierge Chat, Profile.
   - **StayFinder** (`:5182`): Home Directory, Hotel Detail & Booking, Cross-Origin Concierge Chat, Profile.
3. **Multi-angle feature switching.** Even while explaining *one* feature (e.g., connecting `/mcp`), switch dynamically between **3 camera angles every 1.2–2.2 seconds**: wide angled browser sweep → macro zoom on the exact button/toggle with glowing callout pin → result state on the companion page.
4. **Clear on-screen explanation (muted-first).** Every shot carries:
   - A punchy **3–5 word headline** that tells the story, AND
   - A crisp **floating callout pill + pointer line** locked to the *actual* UI element (e.g., `Discover tools → auto-reads /mcp`, `allow_writes: false`, `Stripped before leaving StayFinder`).
5. **Vivid depth & parallax.** Foreground glass UI frames float above flowing iridescent color waves with subtle camera roll, soft colored rim shadows, animated cursor trails, and speed lines on transitions.

---

## Master Shot List & 3-Voice Recording Script (`0:00 – 2:00`)

> **How to use:** Record **V1** (AgentMesh Founder), **V2** (DineBook Owner), and **V3** (StayFinder Owner) reading only the spoken column into separate tracks. Timings include natural breath room around high-energy visual transitions.

---

### Act 1 · `0:00 – 0:16` — THE HOOK (Real Apps Colliding → Vivid Reveal)
*Color flow: Electric Indigo `#5B5BFF` ↔ Hot Coral `#FF5E3A` ↔ Cyan `#00D4FF`*

| Time | Camera / Transition | Real Screen Footage / 3D Visual | On-Screen Explainer Copy | Voiceover Cue (Record Later) |
| --- | --- | --- | --- | --- |
| `0:00–0:03` | Rapid 3-frame flash-in → fast dolly-out | **3D glass fan** of all 3 real homepages (`StayFinder :5182`, `DineBook :5181`, `AgentMesh :5173`) exploding outward across a vivid violet-cyan flowing backdrop | **`Your AI agents are trapped.`** | **V3:** "Your website’s AI is smart — until a user asks for something on another site." |
| `0:03–0:07` | Fast whip-pan left → right across a glowing vertical barrier | **Split live scroll (2× speed):** real `StayFinder` hotel cards on left; real `DineBook` restaurants on right. Animated request beams crash into a glass divider and bounce back red. | Left pin: **`Hotel data only`** · Right pin: **`Restaurant data only`** · Center badge: **`BLOCKED · SILOED`** | **V3:** "Our hotels know rooms. DineBook knows tables. Neither AI can talk to the other." |
| `0:07–0:11` | Diagonal wipe → 3 quick macro zooms (`1.2s` each) | Real `DineBook` pages switching fast: (1) venue directory scroll → (2) menu items & `₹` prices → (3) reviews & open tables | Flash tags locked onto real UI: **`Live menus`** → **`Open tables`** → **`Real reviews`** | **V2:** "We already have live menus, open tables, and real reviews — trapped behind one domain." |
| `0:11–0:16` | Z-axis rocket zoom *through* the divider → liquid aurora burst | Real `AgentMesh` **`LandingPage`** sweeps in tilted at `12°` over flowing indigo-cyan ribbons; cursor hovers `Explore Marketplace` | **`Meet AgentMesh.`** · Sub-pill: **`Connect any site’s AI to any other — securely.`** | **V1:** "AgentMesh turns isolated website chatbots into a connected network of AI agents." |

---

### Act 2 · `0:16 – 0:42` — DINEBOOK: TURN A REAL SITE INTO A LIVE AI PRODUCT
*Color flow: Warm Coral `#FF5E3A` → Saffron `#FFB347` → Deep Espresso `#120C09`*

| Time | Camera / Transition | Real Screen Footage / 3D Visual | On-Screen Explainer Copy | Voiceover Cue (Record Later) |
| --- | --- | --- | --- | --- |
| `0:16–0:21` | Match-cut morph from Landing hero → coral-tinted 3D window | Real `DineBook` homepage scrolling fast (`2.5×`) → **splits open** to reveal a sleek glass overlay of `http://localhost:6101/mcp` JSON tool list zooming past camera | **`Step 1 · Expose one /mcp endpoint`** · Callout: **`No manual prompt copying`** | **V2:** "On DineBook, we didn’t rewrite our site. We exposed one live `/mcp` endpoint." |
| `0:21–0:27` | 3-angle whip cut inside ONE feature (`2s` each) | (1) Real `AgentMesh` **`StudioView`** Wizard scrolling to *Live MCP servers* → (2) macro zoom on URL field + animated cursor clicking **`Discover tools`** → (3) 4 tool checkboxes snap green while `create_reservation` stays amber-locked | Callout 1: **`Paste /mcp URL`** · Callout 2: **`4 read tools auto-loaded`** · Lock badge: **`Writes blocked by default`** | **V2:** "Inside AgentMesh Studio, one click discovers our live menu, venue, table, and review tools — read-only by default." |
| `0:27–0:32` | Smooth orbit tilt into **interactive graph view** | Real `AgentMesh` **`NetworkGraph`** screen recording (`2×` speed) with glowing animated flow lines linking nodes (`coordinator → researcher → mcp:restaurants`) | **`Live agent graph`** · Floating chips: **`search_restaurants`** · **`search_menu`** · **`get_review_summary`** | **V2:** "Now every answer pulls real Bengaluru venues and INR prices straight from our database." |
| `0:32–0:37` | Slide-zoom into **`MyAgentsView`** card | Real `AgentMesh` **`MyAgentsView`** — macro highlight glides across `PRIVATE` → **`DISCOVERABLE`** + per-call MESH fee field + **`v1.0.1`** version badge | **`Step 2 · Publish as Discoverable`** · Callout: **`Set your fee · Lock version`** | **V2:** "We set DineBook’s agent to Discoverable, pick our price per call, and publish." |
| `0:37–0:42` | Quick snap-flip to red/amber shield overlay | Blurred real `network.json` card behind an angled **`403`** stamp + glowing shield pulse | **`Prompts stay private (403)`** · Sub-line: **`Others call your agent — nobody steals it.`** | **V2:** "Other apps can call our agent directly, while our system prompt stays locked behind a 403." |

---

### Act 3 · `0:42 – 1:06` — STAYFINDER: CROSS-ORIGIN CONNECTION + PRIVACY
*Color flow: Emerald Teal `#10B981` → Ice Aqua `#38BDF8` → Midnight Slate `#081318`*

| Time | Camera / Transition | Real Screen Footage / 3D Visual | On-Screen Explainer Copy | Voiceover Cue (Record Later) |
| --- | --- | --- | --- | --- |
| `0:42–0:47` | Cool emerald liquid wipe → 3D fanned card stack | Real `StayFinder` **`HomeAndDirectory`** scrolling fast (`2.5×`) + switching to *The Leela Palace* / *Palm Courtyard Hotel* **`DetailAndBooking`** photos | **`Step 3 · Hotels stay focused on rooms`** · Callout: **`Zero restaurant data duplicated`** | **V3:** "At StayFinder, we run hotels — we don’t want to maintain a giant restaurant database." |
| `0:47–0:54` | Zoom-through into **`StudioView`** → **`links.json`** panel | Real `AgentMesh` **`StudioView`** cross-origin peer links section zooming in; animated glowing **`peer:rest`** pill bridges StayFinder (`research-mesh`) → DineBook (`rest`) over a flowing aqua arc | **`Link once: peer:rest`** · Diagram pills: **`StayFinder Agent`** ⟶ **`DineBook Agent`** | **V3:** "So we linked one peer alias: `peer:rest`. Our concierge now taps DineBook live whenever a guest gets hungry." |
| `0:54–1:00` | Camera sweeps across a frosted **privacy glass wall** | Real `StayFinder` **`ProfilePage`** guest card (room `402`, email, phone, folio ID) sliding toward the bridge — **4 red-striped PII chips bounce off the frosted glass** while glowing `sly_data` label locks tight | **`sly_data privacy firewall`** · Blocked: **`roomNumber · folioId · email · phone`** | **V3:** "Personal guest details — room numbers, emails, folio IDs — never leave StayFinder. `sly_data` strips them automatically." |
| `1:00–1:06` | Smooth glide right through the glass wall | Only 2 luminous emerald chips (`dietary: vegetarian` · `partySize: 2`) zip across the glowing cyan tunnel into DineBook’s side | **`Only preferences cross the wire`** · Badge: **`Zero PII leak · SSRF-safe`** | **V3:** "Only dining preferences cross the wire. Safe, scoped, and audited." |

---

### Act 4 · `1:06 – 1:34` — THE PAYOFF: WATCH TWO WEBSITES WORK AS ONE
*Color flow: Dynamic dual-tone merge — Aqua `#38BDF8` + Saffron `#FFB347` over Indigo `#5B5BFF`*

| Time | Camera / Transition | Real Screen Footage / 3D Visual | On-Screen Explainer Copy | Voiceover Cue (Record Later) |
| --- | --- | --- | --- | --- |
| `1:06–1:12` | Macro zoom into real **`StayFinder`** chat input | Real **`StayFinder ConciergePanel`** screen recording — user types *"I’m staying at Palm Courtyard Hotel — suggest places to dine out nearby"* → cursor clicks **Send** | **`One real guest question`** · Callout arrow pointing at **`StayFinder :5182`** | **V3:** "Watch what happens when a guest asks our hotel concierge where to eat." |
| `1:12–1:20` | Fast tracking camera flying along a glowing 3D **4-stop pipeline** (with mini live screen thumbnails hovering above each node!) | Real-time sped-up replay: **`StayFinder :6102`** → **`Hosted Runtime :4100 (DeepSeek)`** → **`peer:rest (DineBook)`** → **`/mcp :6101 (Live DB)`** — bright energy packets race end-to-end | **`Live cross-origin chain`** · Micro labels on each node explaining its exact job | **V1:** "AgentMesh’s hosted runtime runs DeepSeek, securely delegates to DineBook’s `peer:rest`, and queries live `/mcp` tools in real time." |
| `1:20–1:27` | Snap Z-zoom right back into real **`StayFinder`** response | Real **`StayFinder ConciergePanel`** displaying the actual formatted **Markdown table** (`MarkdownText.tsx`: *Saffron & Ember*, *Burma Burma*, *Toit*, `₹` prices, ratings) — camera glides smoothly down the rows; quick cut to **chat history persisting after refresh** | **`Real formatted Markdown`** · Callout 1: **`Live INR prices`** · Callout 2: **`Saved in MongoDB`** | **V2:** "Back inside StayFinder, the guest gets crisp formatted tables, live prices, and full chat history saved in MongoDB." |
| `1:27–1:34` | Diagonal match-cut flip between `StayFinder` → `DineBook` | Real **`DineBook DetailAndBooking`** booking flow sped up (`3×`) snapping straight into the **Confirmed Reservation** card + table confirmation ID (`TP-4424`) | **`Chat → Confirmed table`** · Badge: **`One connected guest journey`** | **V2:** "One click turns a hotel chat into a confirmed restaurant booking." |

---

### Act 5 · `1:34 – 2:00` — PLATFORM POWER, MONETIZATION & FINALE
*Color flow: Vivid spectrum aurora converging into ultra-clean Indigo `#5B5BFF` → White `#FFFFFF`*

| Time | Camera / Transition | Real Screen Footage / 3D Visual | On-Screen Explainer Copy | Voiceover Cue (Record Later) |
| --- | --- | --- | --- | --- |
| `1:34–1:41` | Rapid 3-screen perspective carousel (`2.2s` each) | Real **`AgentMesh`** screens cycling with smooth kinetic depth: (1) **`PlaygroundView`** (live dynamic pricing badge) → (2) **`BillingView`** (MESH wallet & Stripe Checkout) → (3) **`DeveloperDashboardView`** (creator earnings & payouts) | Top ticker snaps with each card: **`TRY IT`** → **`PAY PER CALL`** → **`GET PAID`** | **V1:** "AgentMesh isn’t just orchestration — it’s a complete marketplace with live pricing, Stripe billing, and creator payouts." |
| `1:41–1:48` | Macro zoom into animated split bar + real dashboard numbers overlay | Flowing split bar expands across the bottom of the tilted `DeveloperDashboardView`: **`1.45×` compute margin floor** · **`15%` platform fee** · **`85%` creator net** (integer microcredits: `1 MESH = 1,000,000 μ`) | **`Cost-plus protection · Auto revenue splits`** · Sub-line: **`Reserve max → Capture actual → Refund unused`** | **V1:** "Every execution reserves max cost, captures actual usage, refunds the rest, and splits paid peer revenue automatically." |
| `1:48–1:54` | Smooth camera pull-back revealing **3 crisp floating glass tiers** | Real `MarketplaceSection` filtered badges orbiting softly behind 3 clear cards: **`PUBLIC`** (`Free · Browser BYOK · 0 MESH`) · **`DISCOVERABLE`** (`Paid / Sub · 403 protected`) · **`PRIVATE`** (`Teams only · ACL gated`) | **`Pick how every agent ships`** · Micro-line: **`Stripe HMAC webhooks · SSRF-safe MCP`** | **V1:** "Ship free in the browser, keep agents private for teams, or monetize globally — all from one control plane." |
| `1:54–2:00` | Vivid ribbons pull inward into a crisp glowing halo → smooth settle (**≥2.5s hold**) | Clean **AgentMesh** end lockup + giant **`npm start`** pill + real repo URL + subtle floating mini-thumbnails of all 3 apps orbiting out of focus behind | **`AgentMesh`** · **`npm start`** · **`github.com/Saksham-Chhabra/agentmesh`** | **V1:** "Build once. Link anywhere. Launch on AgentMesh." |

---

## Asset Capture Checklist (Real Project Recordings Needed Before Render)
1. **Boot the stack** (`npm start` for `:4000` / `:4100` / `:5173`, plus DineBook `:5181`/`:6101` and StayFinder `:5182`/`:6102`).
2. **Playwright 2× HiDPI Capture (`1920×1080` video + PNGs):**
   - `agentmesh-landing.png` + scroll clip
   - `agentmesh-marketplace.png`
   - `agentmesh-studio-mcp.webm` (URL entry + Discover tools + checkboxes!)
   - `agentmesh-studio-links.png` (`peer:rest` setup)
   - `agentmesh-network-graph.webm` (panning/hovering nodes)
   - `agentmesh-my-agents.png` (`DISCOVERABLE`, version, pricing)
   - `agentmesh-playground.webm` (typing + live price chip)
   - `agentmesh-billing.png` & `agentmesh-dev-dashboard.png`
   - `dinebook-home.webm` (smooth scroll), `dinebook-detail.png`, `dinebook-booking.webm`
   - `stayfinder-home.webm` (smooth scroll), `stayfinder-detail.png`, `stayfinder-profile.png`, `stayfinder-concierge.webm` (guest question → live Markdown table!)
3. **Optional Blender Headless 3D Passes:**
   - Flowing iridescent liquid-ribbon background loops (`indigo-cyan`, `coral-saffron`, `emerald-aqua`) + glass perspective sweep planes with real UI textures mapped onto them, composited with razor-sharp vector UI labels and callouts in Remotion.
