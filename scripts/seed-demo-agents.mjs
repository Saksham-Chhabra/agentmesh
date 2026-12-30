#!/usr/bin/env node
/**
 * Publishes the 3 demo website WWAW networks into AgentMesh Control Plane
 * so their /api/concierge/chat endpoints can execute via POST /v1/execute (DeepSeek).
 *
 * Usage:
 *   AGENTMESH_API_URL=http://127.0.0.1:4000 \
 *   AGENTMESH_API_KEY=am_live_your_key \
 *   node scripts/seed-demo-agents.mjs
 */

const API_URL = (process.env.AGENTMESH_API_URL || "http://127.0.0.1:4000").replace(/\/+$/, "");
const API_KEY = (process.env.AGENTMESH_API_KEY || "").trim();

const DEMO_NETWORKS = [
  {
    name: "saffron-concierge",
    title: "TablePass · Saffron & Ember Concierge",
    manifestSource: process.env.TABLEPASS_ORIGIN || "http://localhost:6101",
    description: "Bengaluru dining registry & Saffron & Ember chain concierge coordinating menus, allergens, reviews, and peer restaurant overflow.",
  },
  {
    name: "veranda-stays-concierge",
    title: "Veranda Stays Registry Concierge",
    manifestSource: process.env.VERANDA_STAYS_ORIGIN || "http://localhost:6102",
    description: "Bengaluru boutique & luxury hotel registry concierge delegating dining discovery securely to TablePass.",
  },
  {
    name: "veranda-concierge",
    title: "The Veranda House Concierge",
    manifestSource: process.env.VERANDA_HOTEL_ORIGIN || "http://localhost:6103",
    description: "Standalone boutique hotel concierge coordinating directly with Saffron & Ember & TablePass over WWAW/MCP.",
  },
];

async function main() {
  if (!API_KEY) {
    console.log("Set AGENTMESH_API_KEY=am_live_... to publish demo networks into AgentMesh.");
    console.log("\nNetworks to import in AgentMesh Studio (or run with key):");
    for (const net of DEMO_NETWORKS) {
      console.log(`  - ${net.name}: ${net.manifestSource}/.well-known/agent-manifest.json`);
    }
    process.exit(0);
  }

  for (const net of DEMO_NETWORKS) {
    const manifestUrl = `${net.manifestSource.replace(/\/+$/, "")}/.well-known/agent-manifest.json`;
    console.log(`→ Fetching ${manifestUrl}`);
    const mRes = await fetch(manifestUrl);
    if (!mRes.ok) {
      console.warn(`  ! Skipped ${net.name}: manifest returned HTTP ${mRes.status}. Is the demo backend running?`);
      continue;
    }
    const manifest = await mRes.json();
    const netUrl = manifest?.networks?.[0]?.network_url;
    if (!netUrl) {
      console.warn(`  ! Skipped ${net.name}: no network_url in manifest.`);
      continue;
    }
    const nRes = await fetch(netUrl);
    const networkJson = await nRes.json();

    const createRes = await fetch(`${API_URL}/api/v1/studio/networks`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${API_KEY}` },
      body: JSON.stringify({
        slug: net.name,
        title: net.title,
        description: net.description,
        visibility: "discoverable",
        resolvedNetwork: networkJson,
      }),
    });
    const body = await createRes.json().catch(() => ({}));
    if (createRes.ok) {
      console.log(`  ✓ Seeded "${net.name}" (${createRes.status})`);
    } else {
      console.log(`  i "${net.name}" returned HTTP ${createRes.status}: ${body.message || body.error || "already exists"}`);
    }
  }
}

main().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});
