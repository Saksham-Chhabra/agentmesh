/**
 * Step 3 — Capture all real UI states at TRUE 3840x2160 (1920x1080 @ 2x scale)
 * plus exact element positions as JSON -> D:\agentmesh-video\captures\
 *
 * Strictly read-only on public/demo routes. Does NOT mutate live user records.
 * Logged-in AgentMesh pages (Studio, My Agents, Billing, Developer Dashboard)
 * are detected and reported clearly if unauthenticated.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT = "D:\\agentmesh-video\\captures";
fs.mkdirSync(OUT, { recursive: true });

const W = 1920;
const H = 1080;

async function ready(page, ms = 1300) {
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(ms);
}

async function getBoxes(page, selectors) {
  const result = {};
  for (const [key, sel] of Object.entries(selectors)) {
    try {
      const loc = page.locator(sel).first();
      if ((await loc.count()) > 0) {
        const box = await loc.boundingBox();
        if (box) {
          result[key] = {
            x: Math.round(box.x),
            y: Math.round(box.y),
            w: Math.round(box.width),
            h: Math.round(box.height),
            cx: Math.round(box.x + box.width / 2),
            cy: Math.round(box.y + box.height / 2),
          };
        }
      }
    } catch {
      // optional element absent
    }
  }
  return result;
}

async function main() {
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu-sandbox", "--disable-dev-shm-usage"],
  });

  const ctx = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: 2, // => 3840 x 2160 PNG
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);

  const elements = {};
  const authRequired = [];

  // S01 / S02 / S08 / S09 — StayFinder (:5182)
  console.log("StayFinder (:5182) @ 3840x2160...");
  await page.goto("http://localhost:5182/");
  await ready(page, 1600);
  await page.screenshot({ path: path.join(OUT, "stayfinder_home.png") });
  elements.stayfinder_home = await getBoxes(page, {
    search_input: "select, input",
    search_btn: "button:has-text('Search stays')",
    ask_concierge: "button:has-text('Ask Concierge')",
  });

  await page.goto("http://localhost:5182/hotels/veranda-house");
  await ready(page, 1200);
  await page.screenshot({ path: path.join(OUT, "stayfinder_detail.png") });

  await page.goto("http://localhost:5182/profile");
  await ready(page, 1200);
  await page.screenshot({ path: path.join(OUT, "stayfinder_profile.png") });

  await page.goto("http://localhost:5182/concierge");
  await ready(page, 1600);
  await page.screenshot({ path: path.join(OUT, "stayfinder_concierge.png") });
  elements.stayfinder_concierge = await getBoxes(page, {
    prompt_input: "textarea, input[type='text']",
    send_btn: "button:has-text('Send')",
    sly_data_card: "text=sly_data",
  });

  // S01 / S04 / S09 — DineBook (:5181)
  console.log("DineBook (:5181) @ 3840x2160...");
  await page.goto("http://localhost:5181/");
  await ready(page, 1600);
  await page.screenshot({ path: path.join(OUT, "dinebook_home.png") });
  elements.dinebook_home = await getBoxes(page, {
    find_tables: "button:has-text('Find tables')",
    ask_ai: "button:has-text('Ask AI')",
  });

  await page.goto("http://localhost:5181/restaurants");
  await ready(page, 1200);
  await page.screenshot({ path: path.join(OUT, "dinebook_directory.png") });

  await page.goto("http://localhost:5181/book/saffron-ember");
  await ready(page, 1200);
  await page.screenshot({ path: path.join(OUT, "dinebook_booking.png") });

  // S03 / S05 / S10 / S11 — AgentMesh (:5173)
  console.log("AgentMesh (:5173) @ 3840x2160...");
  await page.goto("http://localhost:5173/");
  await ready(page, 1800);
  await page.screenshot({ path: path.join(OUT, "agentmesh_landing_graph.png") });
  elements.agentmesh_landing = await getBoxes(page, {
    graph_tab: "button:has-text('Graph')",
    manifest_tab: "button:has-text('Manifest')",
    trace_tab: "button:has-text('Live Trace')",
    launch_studio: "button:has-text('LAUNCH STUDIO'), a:has-text('LAUNCH STUDIO')",
    explore_btn: "button:has-text('Explore Marketplace')",
  });

  const mBtn = page.getByRole("button", { name: /^Manifest$/i });
  if (await mBtn.count()) {
    await mBtn.first().click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, "agentmesh_landing_manifest.png") });
  }
  const tBtn = page.getByRole("button", { name: /Live Trace/i });
  if (await tBtn.count()) {
    await tBtn.first().click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, "agentmesh_landing_trace.png") });
  }

  for (const [route, name] of [
    ["/discover", "agentmesh_discover"],
    ["/paid-agents", "agentmesh_paid"],
    ["/public-agents", "agentmesh_public"],
    ["/playground", "agentmesh_playground"],
    ["/studio", "agentmesh_studio"],
    ["/my-agents", "agentmesh_my_agents"],
    ["/billing", "agentmesh_billing"],
    ["/dashboard", "agentmesh_dashboard"],
  ]) {
    await page.goto(`http://localhost:5173${route}`);
    await ready(page, 1300);
    const bodyText = await page.evaluate(() => document.body.innerText);
    const needsAuth = /Sign in to (open|view|access|manage)|Create developer account/i.test(bodyText);
    await page.screenshot({ path: path.join(OUT, `${name}.png`) });
    if (needsAuth) authRequired.push({ route, file: `${name}.png` });
    console.log(`  ${name}.png${needsAuth ? " [AUTH GATE]" : ""}`);
  }

  fs.writeFileSync(
    path.join(OUT, "elements.json"),
    JSON.stringify({ resolution: [3840, 2160], viewport: [W, H], deviceScaleFactor: 2, authRequired, elements }, null, 2)
  );
  console.log("Wrote D:\\agentmesh-video\\captures\\elements.json");

  await ctx.close();
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
