import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { FPS, lerpColor } from "./motion";

interface ChapterPalette {
  t: number; // seconds
  bg: string;
  c1: string;
  c2: string;
  c3: string;
  c4: string;
}

const CHAPTERS: ChapterPalette[] = [
  { t: 0, bg: "#070914", c1: "#5b5bff", c2: "#00d4ff", c3: "#ff5e3a", c4: "#a855f7" },
  { t: 15, bg: "#070b18", c1: "#4f46e5", c2: "#06b6d4", c3: "#a855f7", c4: "#38bdf8" },
  { t: 18, bg: "#140a08", c1: "#ff5e3a", c2: "#ffb347", c3: "#ec4899", c4: "#ff8c42" },
  { t: 41, bg: "#120a09", c1: "#ff6b35", c2: "#f59e0b", c3: "#ec4899", c4: "#a855f7" },
  { t: 44, bg: "#051318", c1: "#10b981", c2: "#38bdf8", c3: "#06b6d4", c4: "#2dd4bf" },
  { t: 65, bg: "#07121c", c1: "#0ea5e9", c2: "#10b981", c3: "#6366f1", c4: "#22d3ee" },
  { t: 68, bg: "#0b0918", c1: "#6366f1", c2: "#f59e0b", c3: "#22d3ee", c4: "#ff5e3a" },
  { t: 92, bg: "#0a0819", c1: "#7c3aed", c2: "#00d4ff", c3: "#ff5e3a", c4: "#10b981" },
  { t: 112, bg: "#070816", c1: "#5b5bff", c2: "#00d4ff", c3: "#ec4899", c4: "#10b981" },
  { t: 120, bg: "#060813", c1: "#4f46e5", c2: "#06b6d4", c3: "#8b5cf6", c4: "#38bdf8" },
];

function samplePalette(sec: number) {
  let idx = 0;
  for (let i = 0; i < CHAPTERS.length - 1; i++) {
    if (sec >= CHAPTERS[i]!.t) idx = i;
  }
  const a = CHAPTERS[idx]!;
  const b = CHAPTERS[Math.min(CHAPTERS.length - 1, idx + 1)]!;
  const span = Math.max(0.001, b.t - a.t);
  const raw = Math.max(0, Math.min(1, (sec - a.t) / span));
  const t = raw * raw * (3 - 2 * raw); // smoothstep
  return {
    bg: lerpColor(a.bg, b.bg, t),
    c1: lerpColor(a.c1, b.c1, t),
    c2: lerpColor(a.c2, b.c2, t),
    c3: lerpColor(a.c3, b.c3, t),
    c4: lerpColor(a.c4, b.c4, t),
  };
}

/**
 * Vivid continuously flowing iridescent mesh aurora + luminous silky ribbon curves.
 * Runs deterministically at 60fps with zero sudden jumps across all 5 Acts.
 */
export const LiquidBackdrop: React.FC = () => {
  const frame = useCurrentFrame();
  const sec = frame / FPS;
  const p = samplePalette(sec);

  // Flowing organic blob orbits
  const b1x = 20 + Math.sin(sec * 0.42) * 14 + Math.cos(sec * 0.21) * 8;
  const b1y = 26 + Math.cos(sec * 0.36) * 16;
  const b2x = 80 + Math.cos(sec * 0.38) * 14;
  const b2y = 28 + Math.sin(sec * 0.46) * 18;
  const b3x = 52 + Math.sin(sec * 0.31 + 1.4) * 22;
  const b3y = 82 + Math.cos(sec * 0.41) * 14;
  const b4x = 76 + Math.sin(sec * 0.5 + 2.2) * 16;
  const b4y = 70 + Math.cos(sec * 0.33 + 0.8) * 16;

  // Flowing silk ribbon wave path points
  const phase1 = sec * 0.9;
  const phase2 = sec * 0.72 + 2.1;
  const y1 = (x: number) => 520 + Math.sin(x * 0.0028 + phase1) * 190 + Math.cos(x * 0.0014 - phase1 * 0.7) * 95;
  const y2 = (x: number) => 560 + Math.cos(x * 0.0024 + phase2) * 210 + Math.sin(x * 0.0017 + phase2 * 0.6) * 110;
  const y3 = (x: number) => 460 + Math.sin(x * 0.0032 - phase1 * 0.8) * 150 + Math.cos(x * 0.002 + phase2) * 85;

  const ribbon = (fn: (x: number) => number, thickness: number) => {
    const pts: string[] = [];
    const bot: string[] = [];
    for (let x = -80; x <= 2000; x += 130) {
      const y = fn(x);
      pts.push(`${x},${y.toFixed(1)}`);
      bot.unshift(`${x},${(y + thickness + Math.sin(x * 0.004 + phase1) * 32).toFixed(1)}`);
    }
    return `M ${pts.join(" L ")} L ${bot.join(" L ")} Z`;
  };

  return (
    <AbsoluteFill style={{ background: p.bg, overflow: "hidden" }}>
      {/* Soft massive flowing color orbs */}
      <div
        style={{
          position: "absolute",
          inset: "-20%",
          background: [
            `radial-gradient(42% 46% at ${b1x}% ${b1y}%, ${p.c1} 0%, transparent 70%)`,
            `radial-gradient(40% 44% at ${b2x}% ${b2y}%, ${p.c2} 0%, transparent 72%)`,
            `radial-gradient(48% 46% at ${b3x}% ${b3y}%, ${p.c3} 0%, transparent 72%)`,
            `radial-gradient(36% 42% at ${b4x}% ${b4y}%, ${p.c4} 0%, transparent 72%)`,
          ].join(", "),
          opacity: 0.72,
          filter: "blur(72px) saturate(1.28)",
        }}
      />

      {/* Luminous flowing 3D-feel translucent ribbon waves */}
      <svg
        width="1920"
        height="1080"
        viewBox="0 0 1920 1080"
        style={{ position: "absolute", inset: 0, opacity: 0.42, mixBlendMode: "screen" }}
      >
        <defs>
          <linearGradient id="rib1" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={p.c1} stopOpacity="0.1" />
            <stop offset="35%" stopColor={p.c2} stopOpacity="0.85" />
            <stop offset="70%" stopColor={p.c3} stopOpacity="0.7" />
            <stop offset="100%" stopColor={p.c4} stopOpacity="0.08" />
          </linearGradient>
          <linearGradient id="rib2" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={p.c3} stopOpacity="0.08" />
            <stop offset="50%" stopColor={p.c4} stopOpacity="0.75" />
            <stop offset="100%" stopColor={p.c1} stopOpacity="0.12" />
          </linearGradient>
          <filter id="ribGlow" x="-10%" y="-20%" width="120%" height="140%">
            <feGaussianBlur stdDeviation="16" />
          </filter>
        </defs>
        <path d={ribbon(y1, 90)} fill="url(#rib1)" filter="url(#ribGlow)" />
        <path d={ribbon(y2, 62)} fill="url(#rib2)" filter="url(#ribGlow)" />
        <path d={ribbon(y3, 20)} fill="url(#rib1)" opacity="0.65" />
      </svg>

      {/* Subtle architectural perspective dot grid moving softly */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.16) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          backgroundPosition: `${(sec * 18) % 48}px ${(sec * 12) % 48}px`,
          opacity: 0.14,
          maskImage: "radial-gradient(ellipse 75% 75% at 50% 50%, black 20%, transparent 100%)",
          WebkitMaskImage: "radial-gradient(ellipse 75% 75% at 50% 50%, black 20%, transparent 100%)",
        }}
      />

      {/* Deep cinematic edge vignette so UI & type always pop at crisp contrast */}
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse 85% 85% at 50% 50%, transparent 32%, rgba(5,7,15,0.58) 100%)",
        }}
      />
    </AbsoluteFill>
  );
};
