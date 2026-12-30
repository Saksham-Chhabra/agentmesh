import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const mode = (process.argv[2] ?? "wifi").toLowerCase();
const ipOverride = process.argv[3]?.trim();
const repoRoot = process.cwd();

function detectLanIp() {
  if (ipOverride) return ipOverride;
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const [name, addrs] of Object.entries(nets)) {
    for (const a of addrs ?? []) {
      if (a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254.")) {
        candidates.push({ name, address: a.address });
      }
    }
  }
  const wifi = candidates.find((c) => /wi-?fi|wlan/i.test(c.name));
  return (wifi ?? candidates[0])?.address ?? "127.0.0.1";
}

function parseEnvLines(raw) {
  return raw.split(/\r?\n/);
}

function applyOverrides(lines, overrides) {
  const seen = new Set();
  const out = lines.map((line) => {
    const t = line.trim();
    if (!t || t.startsWith("#")) return line;
    const eq = t.indexOf("=");
    if (eq === -1) return line;
    const key = t.slice(0, eq).trim();
    if (Object.prototype.hasOwnProperty.call(overrides, key)) {
      seen.add(key);
      return `${key}=${overrides[key]}`;
    }
    return line;
  });
  for (const [key, val] of Object.entries(overrides)) {
    if (!seen.has(key)) {
      out.push(`${key}=${val}`);
    }
  }
  return `${out.join("\n").replace(/\n+$/, "")}\n`;
}

if (mode === "wifi") {
  const srcPath = path.join(repoRoot, ".env");
  const dstPath = path.join(repoRoot, ".env.wifi");
  if (!fs.existsSync(srcPath)) {
    console.error("Missing .env — copy .env.example to .env first.");
    process.exit(1);
  }
  const lanIp = detectLanIp();
  const lines = parseEnvLines(fs.readFileSync(srcPath, "utf8"));
  const next = applyOverrides(lines, {
    API_HOST: "0.0.0.0",
    HOSTED_RUNTIME_HOST: "0.0.0.0",
    PUBLIC_SITE_URL: `http://${lanIp}:4000`,
    WEB_APP_URL: `http://${lanIp}:5173`,
    HOSTED_RUNTIME_URL: `http://${lanIp}:4100`,
    CORS_ALLOWED_ORIGINS: `http://localhost:5173,http://127.0.0.1:5173,http://${lanIp}:5173`,
    // Use Vite's same-origin proxy in dev so SameSite=Lax session cookies work
    // identically whether opened via http://localhost:5173 or http://<lanIp>:5173.
    VITE_API_BASE_URL: "",
    VITE_HOSTED_RUNTIME_URL: `http://${lanIp}:4100`,
    COOKIE_SECURE: "false",
  });
  fs.writeFileSync(dstPath, next, "utf8");
  console.log(`Generated .env.wifi for LAN IP ${lanIp}`);
  console.log(`  Web:    http://${lanIp}:5173`);
  console.log(`  API:    http://${lanIp}:4000`);
  console.log(`  Hosted: http://${lanIp}:4100`);
  console.log("  (Secrets copied locally from .env — never printed, gitignored.)");
} else if (mode === "stage" || mode === "prod") {
  const examplePath = path.join(repoRoot, ".env.example");
  const dstPath = path.join(repoRoot, `.env.${mode}`);
  if (fs.existsSync(dstPath)) {
    console.log(`.env.${mode} already exists — leaving it untouched.`);
    process.exit(0);
  }
  const base = fs.existsSync(examplePath) ? fs.readFileSync(examplePath, "utf8") : "";
  const lines = parseEnvLines(base);
  const isProd = mode === "prod";
  const next = applyOverrides(lines, {
    NODE_ENV: isProd ? "production" : "development",
    COOKIE_SECURE: isProd ? "true" : "false",
    ALLOW_DEV_SEED: "false",
    ALLOW_DEV_PAYMENT_BYPASS: "false",
    PAYMENT_MODE: isProd ? "stripe" : "simulated",
    MAIL_PROVIDER: isProd ? "resend" : "dev_outbox",
    PUBLIC_SITE_URL: isProd ? "https://api.your-domain.com" : "https://stage-api.your-domain.com",
    WEB_APP_URL: isProd ? "https://your-domain.com" : "https://stage.your-domain.com",
    CORS_ALLOWED_ORIGINS: isProd ? "https://your-domain.com" : "https://stage.your-domain.com",
    VITE_API_BASE_URL: isProd ? "https://api.your-domain.com" : "https://stage-api.your-domain.com",
    VITE_HOSTED_RUNTIME_URL: isProd ? "https://runtime.your-domain.com" : "https://stage-runtime.your-domain.com",
  });
  fs.writeFileSync(dstPath, next, "utf8");
  console.log(`Scaffolded .env.${mode} from .env.example (no dev secrets copied). Fill in real domain & keys.`);
} else {
  console.error(`Unknown env mode "${mode}". Use: wifi | stage | prod`);
  process.exit(1);
}
