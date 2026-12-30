/**
 * v3 Capture: ZERO video-frame lag!
 * Captures FULL-PAGE 2x Retina PNGs (for silky mathematically locked 60fps sub-pixel
 * scrolling inside Remotion) + clean un-cropped AgentMesh interactive tab captures!
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT = path.resolve("public/captures-v3");
fs.mkdirSync(OUT, { recursive: true });

async function ready(page, ms = 1300) {
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(ms);
}

async function main() {
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu-sandbox", "--disable-dev-shm-usage"],
  });

  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);

  console.log("Capturing AgentMesh (:5173) — full-page + interactive tabs...");
  await page.goto("http://localhost:5173/");
  await ready(page, 1800);
  await page.screenshot({ path: path.join(OUT, "am-landing-graph.png") });
  await page.screenshot({ path: path.join(OUT, "am-landing-full.png"), fullPage: true });
  console.log("  am-landing-graph.png + am-landing-full.png");

  // Click real interactive Manifest & Live Trace tabs!
  const manifestBtn = page.getByRole("button", { name: /^Manifest$/i });
  if (await manifestBtn.count()) {
    await manifestBtn.first().click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, "am-landing-manifest.png") });
    console.log("  am-landing-manifest.png");
  }
  const traceBtn = page.getByRole("button", { name: /Live Trace/i });
  if (await traceBtn.count()) {
    await traceBtn.first().click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, "am-landing-trace.png") });
    console.log("  am-landing-trace.png");
  }

  // Clean un-cropped AgentMesh app views (1600x1000)
  for (const [route, file] of [
    ["/discover", "am-discover.png"],
    ["/paid-agents", "am-paid.png"],
    ["/public-agents", "am-public.png"],
    ["/playground", "am-playground.png"],
  ]) {
    await page.goto(`http://localhost:5173${route}`);
    await ready(page, 1300);
    await page.screenshot({ path: path.join(OUT, file) });
    console.log(`  ${file}`);
  }

  // Tight clean crop of Discover's Inference Routing section (no cropped text!)
  await page.goto("http://localhost:5173/discover");
  await ready(page, 1200);
  await page.screenshot({
    path: path.join(OUT, "am-routing-crop.png"),
    clip: { x: 265, y: 390, width: 1300, height: 320 },
  });
  console.log("  am-routing-crop.png");

  // Tight clean crop of Paid Agents cards
  await page.goto("http://localhost:5173/paid-agents");
  await ready(page, 1100);
  await page.screenshot({
    path: path.join(OUT, "am-paid-crop.png"),
    clip: { x: 265, y: 170, width: 1290, height: 380 },
  });
  console.log("  am-paid-crop.png");

  // Full-page 2x Retina StayFinder & DineBook PNGs for silky 60fps scroll (ZERO lag!)
  console.log("Capturing DineBook (:5181) full-page...");
  await page.goto("http://localhost:5181/");
  await ready(page, 1500);
  await page.screenshot({ path: path.join(OUT, "db-home-viewport.png") });
  await page.screenshot({ path: path.join(OUT, "db-home-full.png"), fullPage: true });
  console.log("  db-home-viewport.png + db-home-full.png");

  console.log("Capturing StayFinder (:5182) full-page...");
  await page.goto("http://localhost:5182/");
  await ready(page, 1500);
  await page.screenshot({ path: path.join(OUT, "sf-home-viewport.png") });
  await page.screenshot({ path: path.join(OUT, "sf-home-full.png"), fullPage: true });
  console.log("  sf-home-viewport.png + sf-home-full.png");

  await page.goto("http://localhost:5182/concierge");
  await ready(page, 1500);
  await page.screenshot({ path: path.join(OUT, "sf-concierge.png") });
  console.log("  sf-concierge.png");

  await ctx.close();
  await browser.close();
  console.log("v3 captures complete!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
