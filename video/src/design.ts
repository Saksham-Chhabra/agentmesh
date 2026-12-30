import { Easing, interpolate } from "remotion";
import { loadFont as loadInstrumentSans } from "@remotion/google-fonts/InstrumentSans";
import { loadFont as loadFraunces } from "@remotion/google-fonts/Fraunces";
import { loadFont as loadNewsreader } from "@remotion/google-fonts/Newsreader";
import { loadFont as loadIbmPlexMono } from "@remotion/google-fonts/IBMPlexMono";

export const { fontFamily: FONT_SANS } = loadInstrumentSans("normal", {
  weights: ["400", "500", "600", "700"],
  subsets: ["latin"],
});
export const { fontFamily: FONT_FOOD } = loadFraunces("normal", {
  weights: ["500", "600", "700"],
  subsets: ["latin"],
});
export const { fontFamily: FONT_HOTEL } = loadNewsreader("normal", {
  weights: ["500", "600"],
  subsets: ["latin"],
});
export const { fontFamily: FONT_MONO } = loadIbmPlexMono("normal", {
  weights: ["400", "500", "600"],
  subsets: ["latin"],
});

export const COLORS = {
  graphite: "#0b0c0e",
  graphiteSurface: "#14171c",
  white: "#f1f3f5",
  muted: "#8b93a1",
  espresso: "#110e0c",
  saffron: "#e5a952",
  terracotta: "#c8633e",
  cream: "#f5efe6",
  slate: "#0e1319",
  champagne: "#d6b77f",
  sage: "#82b3a4",
  ivory: "#f4f1ea",
  danger: "#e27d7d",
  ok: "#5cd68d",
};

export const EASE_SHARP = Easing.bezier(0.32, 0.72, 0, 1);
export const EASE_SNAP = Easing.bezier(0.16, 1, 0.3, 1);
export const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);

export function anim(frame: number, start: number, duration: number, from = 0, to = 1): number {
  return interpolate(frame, [start, start + duration], [from, to], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_SHARP,
  });
}

export function slam(frame: number, start: number, duration = 12) {
  const p = anim(frame, start, duration, 0, 1);
  return {
    opacity: Math.min(1, p * 1.4),
    transform: `scale(${interpolate(p, [0, 1], [1.14, 1])}) translateY(${interpolate(p, [0, 1], [24, 0])}px)`,
  };
}

export function maskRise(frame: number, start: number, duration = 16, dist = 105) {
  const p = anim(frame, start, duration, 0, 1);
  return {
    transform: `translateY(${interpolate(p, [0, 1], [dist, 0])}%)`,
    opacity: Math.min(1, p * 1.5),
  };
}

export const SPEAKER_META = {
  V1: { label: "AGENTMESH", color: "#f1f3f5" },
  V2: { label: "DINEBOOK", color: "#e5a952" },
  V3: { label: "STAYFINDER", color: "#82b3a4" },
} as const;
