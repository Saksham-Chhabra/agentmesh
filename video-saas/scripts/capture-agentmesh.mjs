import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, "../public/captures");
const RAW_DIR = path.resolve(__dirname, "../public/clips-raw/agentmesh-landing-v2");
const CLIPS_DIR = path.resolve(__dirname, "../public/clips");
const URL = "http://localhost:5173";
const VIEWPORT = { width: 1440, height: 900 };

function findExe() {
  const localApp = process.env.LOCALAPPDATA || "";
  for (const c of [
    path.join(localApp, "ms-playwright", "chromium-1255", "chrome-win64", "chrome.exe"),
    path.join(localApp, "ms-playwright", "chromium-1255", "chrome-win", "chrome.exe"),
  ]) {
    if (fs.existsSync(c)) return c;
  }
  return undefined;
}

async function waitUp() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(URL);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error("AgentMesh dev server not reachable");
}

async function snap(page, name) {
  const p = path.join(OUT_DIR, name);
  await page.screenshot({ path: p, animations: "allow" });
  console.log(`  ✓ ${name} (${Math.round(fs.statSync(p).size / 1024)} KB)`);
}

async function smoothScroll(page, toY, dur = 2400) {
  await page.evaluate(
    async ({ targetY, d }) => {
      const y0 = window.scrollY;
      const t0 = performance.now();
      await new Promise((res) => {
        function step(now) {
          const p = Math.min(1, (now - t0) / d);
          const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
          window.scrollTo(0, y0 + (targetY - y0) * e);
          if (p < 1) requestAnimationFrame(step);
          else res();
        }
        requestAnimationFrame(step);
      });
    },
    { targetY: toY, d: dur },
  );
}

async function main() {
  await waitUp();
  const browser = await chromium.launch({
    executablePath: findExe(),
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-gpu-sandbox"],
  });
  try {
    const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2 });
    const page = await ctx.newPage();

    await page.goto(URL, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2200);
    await snap(page, "agentmesh-hero-graph.png");

    // Click Manifest & Trace tabs inside hero
    const mTab = page.getByRole("button", { name: /manifest/i }).first();
    if (await mTab.isVisible().catch(() => false)) {
      await mTab.click();
      await page.waitForTimeout(500);
      await snap(page, "agentmesh-hero-manifest.png");
    }
    const tTab = page.getByRole("button", { name: /trace|run/i }).first();
    if (await tTab.isVisible().catch(() => false)) {
      await tTab.click();
      await page.waitForTimeout(500);
      await snap(page, "agentmesh-hero-trace.png");
    }

    await page.evaluate(() => window.scrollTo(0, 760));
    await page.waitForTimeout(800);
    await snap(page, "agentmesh-landing-mid.png");

    await page.evaluate(() => window.scrollTo(0, 1600));
    await page.waitForTimeout(800);
    await snap(page, "agentmesh-landing-lower.png");

    for (const [route, file] of [
      ["/discover", "agentmesh-discover.png"],
      ["/playground", "agentmesh-playground.png"],
      ["/studio", "agentmesh-studio.png"],
      ["/billing", "agentmesh-billing.png"],
    ]) {
      await page.goto(`${URL}${route}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1100);
      await snap(page, file);
    }
    await ctx.close();

    // Smooth animated landing video clip
    fs.mkdirSync(RAW_DIR, { recursive: true });
    const vctx = await browser.newContext({
      viewport: VIEWPORT,
      recordVideo: { dir: RAW_DIR, size: VIEWPORT },
    });
    const vp = await vctx.newPage();
    await vp.goto(URL, { waitUntil: "domcontentloaded" });
    await vp.waitForTimeout(1800);
    const m2 = vp.getByRole("button", { name: /manifest/i }).first();
    if (await m2.isVisible().catch(() => false)) {
      await m2.click();
      await vp.waitForTimeout(1400);
    }
    const t2 = vp.getByRole("button", { name: /trace|run/i }).first();
    if (await t2.isVisible().catch(() => false)) {
      await t2.click();
      await vp.waitForTimeout(1400);
    }
    await smoothScroll(vp, 920, 2600);
    await vp.waitForTimeout(1100);
    await smoothScroll(vp, 1750, 2300);
    await vp.waitForTimeout(900);
    const vid = vp.video();
    await vctx.close();
    const raw = await vid.path();
    const mp4 = path.join(CLIPS_DIR, "agentmesh-landing.mp4");
    execFileSync("ffmpeg", [
      "-y",
      "-ss", "1.0",
      "-i", raw,
      "-vf", "fps=30,scale=1440:900:force_original_aspect_ratio=decrease,pad=1440:900:(ow-iw)/2:(oh-ih)/2",
      "-c:v", "libx264", "-crf", "18", "-preset", "fast", "-pix_fmt", "yuv420p", "-an",
      mp4,
    ], { stdio: "ignore" });
    console.log(`  ✓ agentmesh-landing.mp4 (${Math.round(fs.statSync(mp4).size / 1024)} KB)`);
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
