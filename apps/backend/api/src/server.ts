import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildApp } from "./app.js";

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
  const { app, config, mail } = await buildApp();
  await app.listen({ host: config.host, port: config.port });
  app.log.info(
    `AgentMesh API (${config.appMode}) listening on http://${config.host}:${config.port} | mail=${mail.mode} | payments=${config.paymentProvider && config.stripeSecretKey ? "stripe" : "unavailable"} | devSeed=${config.allowDevSeed}`,
  );
}

start().catch((err) => {
  console.error("Failed to start AgentMesh API:", err);
  process.exit(1);
});
