/**
 * Capture crisp 1920x1080 real UI screenshots + smooth scrolling recordings
 * from the live AgentMesh (:5173), DineBook (:5181), and StayFinder (:5182) apps.
 *
 * Uses installed Google Chrome via playwright-core (zero extra browser download).
 * Outputs:
 *   video/public/captures/*.png   (high-res real UI frames)
 *   video/public/captures/*.mp4   (smooth 60fps-ready webm->mp4 clips converted via ffmpeg)
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright-core";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT_DIR = path.resolve("public/captures");
const RAW_DIR = path.resolve("public/captures/_raw");
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(RAW_DIR, { recursive: true });

const W = 1440;
const H = 900;

async function waitForPageReady(page, extraMs = 1200) {
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(extraMs);
}

async function smoothScroll(page, targetY, steps = 40, stepMs = 45) {
  const startY = await page.evaluate(() => window.scrollY);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    // easeInOutCubic
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const y = Math.round(startY + (targetY - startY) * ease);
    await page.evaluate((pos) => window.scrollTo(0, pos), y);
    await page.waitForTimeout(stepMs);
  }
}

async function convertToMp4(webmPath, name) {
  const outMp4 = path.join(OUT_DIR, `${name}.mp4`);
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      webmPath,
      "-vf",
      "fps=60,scale=1440:900:flags=lanczos",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-an",
      outMp4,
    ],
    { stdio: "ignore" }
  );
  console.log(`  video -> public/captures/${name}.mp4`);
}

async function shot(page, name, fullPage = false) {
  const file = path.join(OUT_DIR, `${name}.png`);
  await page.screenshot({ path: file, fullPage });
  console.log(`  shot  -> public/captures/${name}.png`);
}

async function recordClip(browser, name, fn) {
  const ctx = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: 1,
    recordVideo: { dir: RAW_DIR, size: { width: W, height: H } },
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  try {
    await fn(page);
  } catch (err) {
    console.warn(`  [warn] ${name}:`, err.message);
  } finally {
    const vid = page.video();
    await ctx.close();
    if (vid) {
      const vidPath = await vid.path();
      await convertToMp4(vidPath, name);
    }
  }
}

async function main() {
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu-sandbox", "--disable-dev-shm-usage"],
  });

  console.log("1. Capturing AgentMesh (:5173)...");
  const amCtx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  const am = await amCtx.newPage();
  await am.goto("http://localhost:5173/");
  await waitForPageReady(am, 1800);
  await shot(am, "agentmesh-landing");

  await am.goto("http://localhost:5173/discover");
  await waitForPageReady(am, 1600);
  await shot(am, "agentmesh-discover");

  await am.goto("http://localhost:5173/public-agents");
  await waitForPageReady(am, 1400);
  await shot(am, "agentmesh-public");

  await am.goto("http://localhost:5173/paid-agents");
  await waitForPageReady(am, 1400);
  await shot(am, "agentmesh-paid");

  await am.goto("http://localhost:5173/studio");
  await waitForPageReady(am, 1400);
  await shot(am, "agentmesh-studio");

  await am.goto("http://localhost:5173/playground");
  await waitForPageReady(am, 1400);
  await shot(am, "agentmesh-playground");

  await am.goto("http://localhost:5173/billing");
  await waitForPageReady(am, 1200);
  await shot(am, "agentmesh-billing");

  await am.goto("http://localhost:5173/dashboard");
  await waitForPageReady(am, 1200);
  await shot(am, "agentmesh-dashboard");
  await amCtx.close();

  // Animated AgentMesh Landing + Marketplace scroll clip
  await recordClip(browser, "agentmesh-landing-scroll", async (page) => {
    await page.goto("http://localhost:5173/");
    await waitForPageReady(page, 1200);
    const maxY = await page.evaluate(() => Math.max(0, document.body.scrollHeight - window.innerHeight));
    await smoothScroll(page, Math.min(maxY, 1800), 48, 40);
    await page.waitForTimeout(500);
    await page.goto("http://localhost:5173/paid-agents");
    await waitForPageReady(page, 900);
    await smoothScroll(page, 520, 28, 35);
    await page.waitForTimeout(500);
  });

  console.log("2. Capturing DineBook (:5181)...");
  const dbCtx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  const db = await dbCtx.newPage();
  await db.goto("http://localhost:5181/");
  await waitForPageReady(db, 1600);
  await shot(db, "dinebook-home");

  await db.goto("http://localhost:5181/restaurants");
  await waitForPageReady(db, 1400);
  await shot(db, "dinebook-directory");

  await db.goto("http://localhost:5181/restaurants/saffron-ember");
  await waitForPageReady(db, 1400);
  await shot(db, "dinebook-detail");

  await db.goto("http://localhost:5181/book/saffron-ember");
  await waitForPageReady(db, 1200);
  await shot(db, "dinebook-booking");

  await db.goto("http://localhost:5181/profile");
  await waitForPageReady(db, 1200);
  await shot(db, "dinebook-profile");
  await dbCtx.close();

  await recordClip(browser, "dinebook-browse", async (page) => {
    await page.goto("http://localhost:5181/");
    await waitForPageReady(page, 900);
    await smoothScroll(page, 950, 36, 35);
    await page.waitForTimeout(300);
    await page.goto("http://localhost:5181/restaurants");
    await waitForPageReady(page, 800);
    await smoothScroll(page, 700, 32, 35);
    await page.waitForTimeout(300);
    await page.goto("http://localhost:5181/restaurants/saffron-ember");
    await waitForPageReady(page, 800);
    await smoothScroll(page, 620, 28, 35);
    await page.waitForTimeout(400);
  });

  console.log("3. Capturing StayFinder (:5182)...");
  const sfCtx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  const sf = await sfCtx.newPage();
  await sf.goto("http://localhost:5182/");
  await waitForPageReady(sf, 1600);
  await shot(sf, "stayfinder-home");

  await sf.goto("http://localhost:5182/hotels");
  await waitForPageReady(sf, 1400);
  await shot(sf, "stayfinder-directory");

  await sf.goto("http://localhost:5182/hotels/veranda-house");
  await waitForPageReady(sf, 1400);
  await shot(sf, "stayfinder-detail");

  await sf.goto("http://localhost:5182/profile");
  await waitForPageReady(sf, 1200);
  await shot(sf, "stayfinder-profile");

  await sf.goto("http://localhost:5182/concierge");
  await waitForPageReady(sf, 1500);
  await shot(sf, "stayfinder-concierge");
  await sfCtx.close();

  await recordClip(browser, "stayfinder-browse", async (page) => {
    await page.goto("http://localhost:5182/");
    await waitForPageReady(page, 900);
    await smoothScroll(page, 920, 34, 35);
    await page.waitForTimeout(300);
    await page.goto("http://localhost:5182/hotels");
    await waitForPageReady(page, 800);
    await smoothScroll(page, 680, 30, 35);
    await page.waitForTimeout(300);
    await page.goto("http://localhost:5182/concierge");
    await waitForPageReady(page, 1000);
    await smoothScroll(page, 380, 24, 35);
    await page.waitForTimeout(500);
  });

  await browser.close();
  // Clean raw webm temp files
  fs.rmSync(RAW_DIR, { recursive: true, force: true });
  console.log("All real UI captures complete!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
