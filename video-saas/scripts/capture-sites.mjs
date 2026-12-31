import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, "../public/captures");
const BASE_AGENTMESH = process.env.AGENTMESH_WEB_URL || "http://localhost:5173";
const BASE_DINEBOOK = process.env.DINEBOOK_URL || "http://localhost:5181";
const BASE_HOTEL = process.env.HOTEL_URL || "http://localhost:5183";

const VIEWPORT = { width: 1440, height: 900 };

function findExecutablePath() {
  const localApp = process.env.LOCALAPPDATA || "";
  const candidates = [
    path.join(localApp, "ms-playwright", "chromium-1255", "chrome-win64", "chrome.exe"),
    path.join(localApp, "ms-playwright", "chromium-1255", "chrome-win", "chrome.exe"),
    path.join(localApp, "ms-playwright", "chromium_headless_shell-1255", "chrome-win64", "headless_shell.exe"),
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return undefined;
}

async function waitForUrl(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

async function waitQuiet(page, ms = 900) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(ms);
}

async function snap(page, filename, opts = {}) {
  const out = path.join(OUT_DIR, filename);
  await page.screenshot({ path: out, fullPage: Boolean(opts.fullPage), animations: "allow" });
  const sizeKb = Math.round(fs.statSync(out).size / 1024);
  console.log(`  ✓ ${filename} (${sizeKb} KB)`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const executablePath = findExecutablePath();
  console.log("Chromium executable:", executablePath || "(playwright default)");

  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-gpu-sandbox"],
  });

  try {
    // ---- 1. AgentMesh (:5173) ----
    if (await waitForUrl(BASE_AGENTMESH, 15000)) {
      console.log(`\n[AgentMesh] ${BASE_AGENTMESH}`);
      const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2 });
      const page = await ctx.newPage();

      // Landing Hero (Graph tab)
      await page.goto(BASE_AGENTMESH, { waitUntil: "domcontentloaded" });
      await waitQuiet(page, 1800);
      await snap(page, "agentmesh-hero-graph.png");

      // Switch hero artifact to Manifest tab if button exists
      const manifestTab = page.getByRole("button", { name: /^manifest$/i }).first();
      if (await manifestTab.isVisible().catch(() => false)) {
        await manifestTab.click();
        await page.waitForTimeout(550);
        await snap(page, "agentmesh-hero-manifest.png");
      }

      // Switch hero artifact to Trace / Run tab
      const traceTab = page.getByRole("button", { name: /^(trace|run)$/i }).first();
      if (await traceTab.isVisible().catch(() => false)) {
        await traceTab.click();
        await page.waitForTimeout(550);
        await snap(page, "agentmesh-hero-trace.png");
      }

      // Full-page scroll capture for parallax pan
      await page.evaluate(() => window.scrollTo(0, 720));
      await page.waitForTimeout(900);
      await snap(page, "agentmesh-landing-mid.png");

      await page.evaluate(() => window.scrollTo(0, 1500));
      await page.waitForTimeout(900);
      await snap(page, "agentmesh-landing-lower.png");

      // Discover / Marketplace
      await page.goto(`${BASE_AGENTMESH}/discover`, { waitUntil: "domcontentloaded" });
      await waitQuiet(page, 1000);
      await snap(page, "agentmesh-discover.png");

      // Playground
      await page.goto(`${BASE_AGENTMESH}/playground`, { waitUntil: "domcontentloaded" });
      await waitQuiet(page, 1000);
      await snap(page, "agentmesh-playground.png");

      // Studio
      await page.goto(`${BASE_AGENTMESH}/studio`, { waitUntil: "domcontentloaded" });
      await waitQuiet(page, 1000);
      await snap(page, "agentmesh-studio.png");

      // Billing
      await page.goto(`${BASE_AGENTMESH}/billing`, { waitUntil: "domcontentloaded" });
      await waitQuiet(page, 1000);
      await snap(page, "agentmesh-billing.png");

      await ctx.close();
    } else {
      console.warn(`[AgentMesh] Skipped — ${BASE_AGENTMESH} not reachable`);
    }

    // ---- 2. DineBook (:5181) ----
    if (await waitForUrl(BASE_DINEBOOK, 15000)) {
      console.log(`\n[DineBook] ${BASE_DINEBOOK}`);
      const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2 });
      const page = await ctx.newPage();

      await page.goto(BASE_DINEBOOK, { waitUntil: "domcontentloaded" });
      await waitQuiet(page, 1400);
      await snap(page, "dinebook-home.png");

      await page.goto(`${BASE_DINEBOOK}/restaurants`, { waitUntil: "domcontentloaded" });
      await waitQuiet(page, 1200);
      await snap(page, "dinebook-directory.png");

      await page.goto(`${BASE_DINEBOOK}/restaurants/saffron-ember`, { waitUntil: "domcontentloaded" });
      await waitQuiet(page, 1200);
      await snap(page, "dinebook-saffron.png");

      await page.goto(`${BASE_DINEBOOK}/concierge`, { waitUntil: "domcontentloaded" });
      await waitQuiet(page, 1200);
      await snap(page, "dinebook-concierge.png");

      await ctx.close();
    } else {
      console.warn(`[DineBook] Skipped — ${BASE_DINEBOOK} not reachable`);
    }

    // ---- 3. Palm Courtyard Hotel (:5183) ----
    if (await waitForUrl(BASE_HOTEL, 15000)) {
      console.log(`\n[Palm Courtyard Hotel] ${BASE_HOTEL}`);
      const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2 });
      const page = await ctx.newPage();

      await page.goto(BASE_HOTEL, { waitUntil: "domcontentloaded" });
      await waitQuiet(page, 1400);
      await snap(page, "hotel-home.png");

      await page.goto(`${BASE_HOTEL}/rooms`, { waitUntil: "domcontentloaded" }).catch(() => {});
      await waitQuiet(page, 1000);
      await snap(page, "hotel-rooms.png");

      await page.goto(`${BASE_HOTEL}/dining`, { waitUntil: "domcontentloaded" }).catch(() => {});
      await waitQuiet(page, 1200);
      await snap(page, "hotel-dining.png");

      await page.goto(`${BASE_HOTEL}/concierge`, { waitUntil: "domcontentloaded" }).catch(() => {});
      await waitQuiet(page, 1200);
      await snap(page, "hotel-concierge.png");

      await page.goto(`${BASE_HOTEL}/profile`, { waitUntil: "domcontentloaded" }).catch(() => {});
      await waitQuiet(page, 1000);
      await snap(page, "hotel-profile.png");

      await ctx.close();
    } else {
      console.warn(`[Palm Courtyard Hotel] Skipped — ${BASE_HOTEL} not reachable`);
    }
  } finally {
    await browser.close();
  }
  console.log(`\nDone! Captures saved to ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

