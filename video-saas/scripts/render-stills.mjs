import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VIDEO_DIR = path.resolve(__dirname, "..");
const STILLS_DIR = path.join(VIDEO_DIR, "out", "stills");
fs.mkdirSync(STILLS_DIR, { recursive: true });

// One key action/hold frame from each of the 10 scenes
const FRAMES = [
  { name: "01-hook", frame: 105 },
  { name: "02-solution", frame: 450 },
  { name: "03-sites", frame: 820 },
  { name: "04-studio", frame: 1210 },
  { name: "05-modes", frame: 1690 },
  { name: "06-privacy", frame: 2110 },
  { name: "07-mcp", frame: 2530 },
  { name: "08-playground", frame: 2930 },
  { name: "09-pricing", frame: 3260 },
  { name: "10-end", frame: 3490 },
];

const remotionBin = path.join(VIDEO_DIR, "node_modules", ".bin", process.platform === "win32" ? "remotion.cmd" : "remotion");

for (const f of FRAMES) {
  const out = path.join(STILLS_DIR, `${f.name}.png`);
  console.log(`[STILL] ${f.name} (frame ${f.frame})...`);
  execFileSync(
    remotionBin,
    ["still", "src/index.ts", "AgentMeshFilm", out, `--frame=${f.frame}`, "--log=error"],
    { cwd: VIDEO_DIR, stdio: "inherit", shell: process.platform === "win32" },
  );
}

// Tile into a 2-column x 5-row contact sheet (each tile 960x540 -> 1920x2700)
const sheet = path.join(VIDEO_DIR, "out", "contact-sheet.png");
const inputs = FRAMES.flatMap((f) => ["-i", path.join(STILLS_DIR, `${f.name}.png`)]);
const filter =
  FRAMES.map((_, i) => `[${i}:v]scale=960:540[v${i}]`).join(";") +
  ";" +
  FRAMES.map((_, i) => `[v${i}]`).join("") +
  "xstack=inputs=10:layout=0_0|960_0|0_540|960_540|0_1080|960_1080|0_1620|960_1620|0_2160|960_2160[out]";
execFileSync("ffmpeg", ["-y", ...inputs, "-filter_complex", filter, "-map", "[out]", sheet], {
  stdio: "ignore",
});
console.log(`\n✓ Contact sheet saved: ${sheet}`);
