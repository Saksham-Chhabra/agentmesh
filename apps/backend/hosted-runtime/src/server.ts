import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildHostedApp } from "./app.js";

function loadRepoEnvIfPresent(): void {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const envPath = path.resolve(__dirname, "../../../../.env");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

async function start() {
  loadRepoEnvIfPresent();
  const { app } = await buildHostedApp();
  const host = process.env.HOSTED_RUNTIME_HOST ?? "127.0.0.1";
  const port = Number(process.env.HOSTED_RUNTIME_PORT ?? 4100);
  await app.listen({ host, port });
  const primary = process.env.DEEPSEEK_API_KEY?.trim() ? "configured" : "missing";
  const premium =
    process.env.OSS_120B_API_KEY?.trim() && process.env.OSS_120B_BASE_URL?.trim()
      ? "configured"
      : "missing";
  app.log.info(
    `AgentMesh Hosted Runtime running on http://${host}:${port} | primary=${primary} | premium=${premium}`,
  );
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
