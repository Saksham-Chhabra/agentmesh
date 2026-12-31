import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { THEME } from "../theme";

interface StageProps {
  accent?: "steel" | "sage" | "amber" | "crimson";
  children: React.ReactNode;
}

const ACCENT_SPOT: Record<NonNullable<StageProps["accent"]>, string> = {
  steel: "rgba(141, 179, 209, 0.14)",
  sage: "rgba(92, 214, 141, 0.12)",
  amber: "rgba(216, 167, 92, 0.13)",
  crimson: "rgba(226, 125, 125, 0.12)",
};

export const Stage: React.FC<StageProps> = ({ accent = "steel", children }) => {
  const frame = useCurrentFrame();
  const driftX = 50 + Math.sin(frame / 180) * 6;
  const driftY = 12 + Math.cos(frame / 220) * 4;
  const subtlePulse = interpolate(Math.sin(frame / 90), [-1, 1], [0.88, 1.0]);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: THEME.bgCanvas,
        color: THEME.textPrimary,
        fontFamily: THEME.fontSans,
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      {/* Subtle 28px dot grid */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: "radial-gradient(rgba(255,255,255,0.055) 1px, transparent 1px)",
          backgroundSize: "28px 28px",
          maskImage: "radial-gradient(ellipse 80% 75% at 50% 45%, #000 35%, transparent 100%)",
          WebkitMaskImage: "radial-gradient(ellipse 80% 75% at 50% 45%, #000 35%, transparent 100%)",
        }}
      />

      {/* Restrained directional radial spotlight (no neon rainbow glow) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: subtlePulse,
          background: `radial-gradient(58% 48% at ${driftX}% ${driftY}%, ${ACCENT_SPOT[accent]}, transparent 72%)`,
        }}
      />

      {/* Deep secondary bottom ambient falloff */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(70% 55% at 50% 110%, rgba(255,255,255,0.035), transparent 68%)",
        }}
      />

      {/* Content */}
      <AbsoluteFill>{children}</AbsoluteFill>

      {/* Subtle anodized grain overlay */}
      <svg
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          opacity: 0.028,
          pointerEvents: "none",
        }}
      >
        <filter id="am-grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="2" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#am-grain)" />
      </svg>

      {/* Soft cinematic vignette */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background:
            "radial-gradient(ellipse 92% 90% at 50% 50%, transparent 56%, rgba(4, 5, 7, 0.62) 100%)",
        }}
      />
    </AbsoluteFill>
  );
};
