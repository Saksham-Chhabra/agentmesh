import { spawn } from "node:child_process";

const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";
const services = [
  { name: "hotel-api", args: ["run", "dev:backend"] },
  { name: "hotel-web", args: ["run", "dev:frontend"] },
];

console.log("Starting The Veranda House Hotel Demo:");
console.log("  Frontend:  http://localhost:5182");
console.log("  Backend:   http://localhost:6102");
console.log("  Manifest:  http://localhost:6102/.well-known/agent-manifest.json");
console.log("  Links:     http://localhost:6102/networks/veranda-concierge/1.0.0/links.json");
console.log("  Peer Link: saffron_dining -> http://localhost:6101/.well-known/agent-manifest.json\n");

const children = [];
let stopping = false;

function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (!child.killed) child.kill("SIGTERM");
  }
  setTimeout(() => process.exit(code), 250);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

for (const svc of services) {
  const child = spawn(npmCmd, svc.args, {
    cwd: process.cwd(),
    stdio: ["ignore", "pipe", "pipe"],
    shell: isWin,
  });
  children.push(child);
  child.stdout.on("data", (buf) => {
    for (const line of String(buf).split(/\r?\n/)) {
      if (line) console.log(`[${svc.name}] ${line}`);
    }
  });
  child.stderr.on("data", (buf) => {
    for (const line of String(buf).split(/\r?\n/)) {
      if (line) console.error(`[${svc.name}] ${line}`);
    }
  });
}
