import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";

const mode = (process.argv[2] ?? "local").toLowerCase();
const envFileMap = {
  local: ".env",
  wifi: ".env.wifi",
  stage: ".env.stage",
  prod: ".env.prod",
};

const envFile = envFileMap[mode];
if (!envFile) {
  console.error(`Unknown mode "${mode}". Use: local | wifi | stage | prod`);
  process.exit(1);
}

const repoRoot = process.cwd();
if (mode === "wifi") {
  const extraIp = process.argv[3]?.trim();
  const makeArgs = [path.join(repoRoot, "scripts/make-env.mjs"), "wifi", ...(extraIp ? [extraIp] : [])];
  execFileSync(process.execPath, makeArgs, { cwd: repoRoot, stdio: "inherit" });
}
const envPath = path.join(repoRoot, envFile);
if (!fs.existsSync(envPath)) {
  console.error(`Missing ${envFile}. Generate it first with: node scripts/make-env.mjs ${mode === "local" ? "wifi" : mode}`);
  process.exit(1);
}

function loadEnvFile(filePath) {
  const vars = {};
  const content = fs.readFileSync(filePath, "utf8");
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
    vars[key] = val;
  }
  return vars;
}

const loaded = loadEnvFile(envPath);
const sharedEnv = {
  ...process.env,
  ...loaded,
};

const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";
const exposeLan = mode === "wifi" || mode === "stage" || mode === "prod";

const services =
  mode === "prod"
    ? [
        { name: "api", args: ["--workspace=@agentmesh/api", "run", "start"] },
        { name: "hosted", args: ["--workspace=@agentmesh/hosted-runtime", "run", "start"] },
        {
          name: "web",
          args: ["--workspace=@agentmesh/web", "run", "preview", "--", "--host", "0.0.0.0", "--port", "5173"],
        },
      ]
    : [
        { name: "api", args: ["--workspace=@agentmesh/api", "run", "dev"] },
        { name: "hosted", args: ["--workspace=@agentmesh/hosted-runtime", "run", "dev"] },
        {
          name: "web",
          args: exposeLan
            ? ["--workspace=@agentmesh/web", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]
            : ["--workspace=@agentmesh/web", "run", "dev"],
        },
      ];

console.log(`Starting AgentMesh in "${mode}" mode using ${envFile}`);
console.log(`  API:    ${loaded.PUBLIC_SITE_URL ?? `http://${loaded.API_HOST ?? "127.0.0.1"}:${loaded.API_PORT ?? 4000}`}`);
console.log(`  Hosted: ${loaded.VITE_HOSTED_RUNTIME_URL ?? `http://${loaded.HOSTED_RUNTIME_HOST ?? "127.0.0.1"}:${loaded.HOSTED_RUNTIME_PORT ?? 4100}`}`);
console.log(`  Web:    ${loaded.WEB_APP_URL ?? "http://localhost:5173"}`);
console.log("  Press Ctrl+C to stop all services.\n");

const children = [];
let shuttingDown = false;

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill("SIGTERM");
    }
  }
  setTimeout(() => process.exit(code), 300);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

for (const svc of services) {
  const child = spawn(npmCmd, svc.args, {
    cwd: repoRoot,
    env: sharedEnv,
    stdio: ["ignore", "pipe", "pipe"],
    shell: isWin,
  });
  children.push(child);

  const prefix = `[${svc.name}]`;
  child.stdout.on("data", (chunk) => {
    for (const line of String(chunk).split(/\r?\n/)) {
      if (line) console.log(`${prefix} ${line}`);
    }
  });
  child.stderr.on("data", (chunk) => {
    for (const line of String(chunk).split(/\r?\n/)) {
      if (line) console.error(`${prefix} ${line}`);
    }
  });
  child.on("exit", (code) => {
    if (!shuttingDown && code && code !== 0) {
      console.error(`${prefix} exited with code ${code}`);
    }
  });
}
