import { spawn } from "node:child_process";

const children = [
  spawn(process.execPath, ["--import", "tsx", "backend/server.ts"], { stdio: "inherit" }),
  spawn(process.execPath, ["../../node_modules/vite/bin/vite.js", "--config", "frontend/vite.config.ts"], { stdio: "inherit" }),
];

function shutdown(code = 0) {
  for (const child of children) {
    if (!child.killed) child.kill("SIGTERM");
  }
  process.exit(code);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
for (const child of children) {
  child.on("exit", (code) => {
    if (code && code !== 0) shutdown(code);
  });
}
