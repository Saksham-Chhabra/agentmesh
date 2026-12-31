import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAW_DIR = path.resolve(__dirname, "../public/clips-raw");
const OUT_DIR = path.resolve(__dirname, "../public/clips");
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

async function smoothScroll(page, toY, durationMs = 2600) {
  await page.evaluate(
    async ({ targetY, dur }) => {
      const startY = window.scrollY;
      const delta = targetY - startY;
      const t0 = performance.now();
      await new Promise((resolve) => {
        function step(now) {
          const p = Math.min(1, (now - t0) / dur);
          const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
          window.scrollTo(0, startY + delta * eased);
          if (p < 1) requestAnimationFrame(step);
          else resolve();
        }
        requestAnimationFrame(step);
      });
    },
    { targetY: toY, dur: durationMs },
  );
}

function toMp4(webmPath, mp4Path, trimStartSec = 0.8) {
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-ss",
      String(trimStartSec),
      "-i",
      webmPath,
      "-vf",
      "fps=30,scale=1440:900:force_original_aspect_ratio=decrease,pad=1440:900:(ow-iw)/2:(oh-ih)/2",
      "-c:v",
      "libx264",
      "-crf",
      "18",
      "-preset",
      "fast",
      "-pix_fmt",
      "yuv420p",
      "-an",
      mp4Path,
    ],
    { stdio: "ignore" },
  );
}

async function recordClip(browser, name, url, action) {
  const clipDir = path.join(RAW_DIR, name);
  fs.mkdirSync(clipDir, { recursive: true });
  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    recordVideo: { dir: clipDir, size: VIEWPORT },
  });
  const page = await ctx.newPage();
  console.log(`[CLIP] Recording ${name} (${url})...`);
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(1000);
  await action(page);
  const video = page.video();
  await ctx.close();
  const rawPath = await video.path();
  const mp4Path = path.join(OUT_DIR, `${name}.mp4`);
  toMp4(rawPath, mp4Path, 0.9);
  const kb = Math.round(fs.statSync(mp4Path).size / 1024);
  console.log(`  ✓ ${name}.mp4 (${kb} KB)`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({
    executablePath: findExecutablePath(),
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-gpu-sandbox"],
  });

  try {
    await recordClip(browser, "agentmesh-landing", "http://localhost:5173", async (page) => {
      await page.waitForTimeout(1200);
      const manifestTab = page.getByRole("button", { name: /^manifest$/i }).first();
      if (await manifestTab.isVisible().catch(() => false)) {
        await manifestTab.click();
        await page.waitForTimeout(1300);
      }
      const traceTab = page.getByRole("button", { name: /^(trace|run)$/i }).first();
      if (await traceTab.isVisible().catch(() => false)) {
        await traceTab.click();
        await page.waitForTimeout(1300);
      }
      await smoothScroll(page, 950, 2600);
      await page.waitForTimeout(1200);
      await smoothScroll(page, 1850, 2400);
      await page.waitForTimeout(900);
    });

    await recordClip(browser, "dinebook-tour", "http://localhost:5181", async (page) => {
      await page.waitForTimeout(1000);
      await smoothScroll(page, 780, 2400);
      await page.waitForTimeout(900);
      await page.goto("http://localhost:5181/restaurants/saffron-ember", { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.waitForTimeout(1400);
      await smoothScroll(page, 620, 2200);
      await page.waitForTimeout(900);
    });

    await recordClip(browser, "hotel-tour", "http://localhost:5183", async (page) => {
      await page.waitForTimeout(1000);
      await smoothScroll(page, 760, 2400);
      await page.waitForTimeout(900);
      await page.goto("http://localhost:5183/dining", { waitUntil: "domcontentloaded" }).catch(() => {});
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.waitForTimeout(1500);
      await smoothScroll(page, 520, 2000);
      await page.waitForTimeout(900);
    });
  } finally {
    await browser.close();
  }
  console.log(`\nAll clips saved to ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

