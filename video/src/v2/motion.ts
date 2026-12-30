import { loadFont as loadInstrumentSans } from "@remotion/google-fonts/InstrumentSans";
import { loadFont as loadFraunces } from "@remotion/google-fonts/Fraunces";
import { loadFont as loadNewsreader } from "@remotion/google-fonts/Newsreader";
import { loadFont as loadIBMPlexMono } from "@remotion/google-fonts/IBMPlexMono";
import { Easing, interpolate } from "remotion";

export const { fontFamily: FONT_SANS } = loadInstrumentSans("normal", { weights: ["400", "500", "600", "700"], subsets: ["latin"], ignoreTooManyRequestsWarning: true });
export const { fontFamily: FONT_FOOD } = loadFraunces("normal", { weights: ["500", "600", "700"], subsets: ["latin"], ignoreTooManyRequestsWarning: true });
export const { fontFamily: FONT_HOTEL } = loadNewsreader("normal", { weights: ["400", "500", "600"], subsets: ["latin"], ignoreTooManyRequestsWarning: true });
export const { fontFamily: FONT_MONO } = loadIBMPlexMono("normal", { weights: ["400", "500", "600", "700"], subsets: ["latin"], ignoreTooManyRequestsWarning: true });

export const FPS = 60;
export const TOTAL_FRAMES = 7200; // 120.0s @ 60fps

// Expressive motion curves (never linear for discrete moves)
export const EASE_OUT_EXPO = Easing.bezier(0.16, 1, 0.3, 1);
export const EASE_IN_OUT = Easing.bezier(0.65, 0, 0.35, 1);
export const EASE_IN_EXPO = Easing.bezier(0.7, 0, 0.84, 0);
export const EASE_POP = Easing.bezier(0.34, 1.56, 0.64, 1);

export function tween(
  frame: number,
  start: number,
  dur: number,
  from = 0,
  to = 1,
  easing = EASE_OUT_EXPO
) {
  if (dur <= 0) return frame >= start ? to : from;
  return interpolate(frame, [start, start + dur], [from, to], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing,
  });
}

/** Smooth continuous envelope for an overlapping scene beat (enter -> live -> exit).
 * Exits cleanly in the first half of the handoff while incoming enters smoothly, so headlines never double-expose. */
export function beatEnvelope(frame: number, start: number, end: number, fadeIn = 22, fadeOut = 22) {
  const enter = fadeIn > 0 ? tween(frame, start + 6, fadeIn, 0, 1, EASE_OUT_EXPO) : 1;
  const exit = fadeOut > 0 ? tween(frame, end - fadeOut, fadeOut - 6, 0, 1, EASE_IN_EXPO) : 0;
  const active = frame >= start && frame <= end;
  const opacity = enter * (1 - exit);
  const blur = (1 - enter) * 8 + exit * 10;
  return { active, enter, exit, opacity, blur, local: frame - start, dur: end - start };
}

export function lerpColor(hexA: string, hexB: string, t: number): string {
  const c = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const r = Math.round(ar + (br - ar) * c);
  const g = Math.round(ag + (bg - ag) * c);
  const bl = Math.round(ab + (bb - ab) * c);
  return `rgb(${r}, ${g}, ${bl})`;
}

export const PALETTE = {
  ink: "#070912",
  white: "#f8fafc",
  muted: "#cbd5e1",
  indigo: "#5b5bff",
  cyan: "#00d4ff",
  violet: "#a855f7",
  coral: "#ff5e3a",
  amber: "#ffb347",
  rose: "#ec4899",
  emerald: "#10b981",
  aqua: "#38bdf8",
  teal: "#14b8a6",
  danger: "#fb7185",
};
