/**
 * Capture REAL logged-in AgentMesh developer pages at TRUE 3840x2160
 * using a disposable local developer session via the standard Sign up UI.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT = "D:\\agentmesh-video\\captures";
fs.mkdirSync(OUT, { recursive: true });

async function ready(page, ms = 1400) {
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(ms);
}

async function main() {
  const email = `film-demo-${Date.now()}@agentmesh.dev`;
  const password = `FilmDemo!${crypto.randomBytes(8).toString("hex")}`;

  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu-sandbox", "--disable-dev-shm-usage"],
  });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);

  // Register via the real documented UI/API endpoint
  await page.goto("http://localhost:5173/");
  await ready(page, 1200);
  const regOk = await page.evaluate(
    async ({ email, password }) => {
      const resp = await fetch("http://localhost:4000/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password, displayName: "Demo Studio", role: "developer" }),
      });
      return { ok: resp.ok, status: resp.status };
    },
    { email, password }
  );
  console.log("Registered disposable capture account:", regOk);
  if (!regOk.ok) throw new Error(`Register failed: ${regOk.status}`);

  const boxes = {};

  // Studio (Full Studio + Live MCP Discover tools + Peer links)
  await page.goto("http://localhost:5173/studio");
  await ready(page, 1600);
  await page.screenshot({ path: path.join(OUT, "agentmesh_studio.png") });
  console.log("  agentmesh_studio.png");

  // Open Full Studio tab if wizard is active
  const fullStudioBtn = page.locator("button:has-text('Full studio'), button:has-text('Full Studio'), button:has-text('Advanced')").first();
  if ((await fullStudioBtn.count()) > 0) {
    await fullStudioBtn.click().catch(() => {});
    await page.waitForTimeout(800);
  }

  // Try clicking Discover tools inside Live MCP section
  const mcpHeader = page.locator("text=Live MCP servers").first();
  if ((await mcpHeader.count()) > 0) {
    await mcpHeader.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    // Look for add/alias/url inputs near MCP section
    const addBtn = page.locator("button:has-text('Add MCP'), button:has-text('Add server')").first();
    if ((await addBtn.count()) > 0) {
      await addBtn.click().catch(() => {});
      await page.waitForTimeout(400);
    }
    const urlInput = page.locator("input[placeholder*='6101'], input[placeholder*='/mcp']").first();
    if ((await urlInput.count()) > 0) {
      await urlInput.fill("http://localhost:6101/mcp");
      await page.waitForTimeout(300);
    }
    const discBtn = page.locator("button:has-text('Discover tools')").first();
    if ((await discBtn.count()) > 0) {
      await discBtn.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      await discBtn.click().catch(() => {});
      await page.waitForTimeout(1600);
      const b = await discBtn.boundingBox();
      if (b) boxes.discover_tools = { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
    }
    await page.screenshot({ path: path.join(OUT, "agentmesh_studio_mcp.png") });
    console.log("  agentmesh_studio_mcp.png");
  }

  // Peer links section
  const peerHeader = page.locator("text=Cross-origin peer links, text=links.json").first();
  if ((await peerHeader.count()) > 0) {
    await peerHeader.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT, "agentmesh_studio_links.png") });
    console.log("  agentmesh_studio_links.png");
  }

  // My Agents, Billing, Developer Dashboard, signed-in Playground
  for (const [route, file] of [
    ["/my-agents", "agentmesh_my_agents.png"],
    ["/billing", "agentmesh_billing.png"],
    ["/dashboard", "agentmesh_dashboard.png"],
    ["/playground", "agentmesh_playground_auth.png"],
  ]) {
    await page.goto(`http://localhost:5173${route}`);
    await ready(page, 1400);
    await page.screenshot({ path: path.join(OUT, file) });
    console.log(`  ${file}`);
  }

  // Logout cleanly
  await page.evaluate(() =>
    fetch("http://localhost:4000/api/v1/auth/logout", { method: "POST", credentials: "include" }).catch(() => {})
  );
  fs.writeFileSync(path.join(OUT, "elements-auth.json"), JSON.stringify({ disposableEmail: email, boxes }, null, 2));
  await ctx.close();
  await browser.close();
  console.log("Logged-in 4K captures complete! Disposable account:", email);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
