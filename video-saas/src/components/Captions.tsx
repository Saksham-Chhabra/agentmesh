import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { SCENES } from "../timing";
import { THEME } from "../theme";

export const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const active = SCENES.find((s) => frame >= s.startFrame && frame < s.endFrame);
  if (!active || active.id === "s10_end") return null;

  const local = frame - active.startFrame;
  const len = active.durationFrames;
  const opacity =
    interpolate(local, [8, 20], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) *
    interpolate(local, [len - 18, len - 4], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 42,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        opacity,
        zIndex: 90,
      }}
    >
      <div
        style={{
          maxWidth: 1180,
          padding: "11px 26px",
          borderRadius: 99,
          backgroundColor: "rgba(10, 12, 16, 0.78)",
          backdropFilter: "blur(16px)",
          border: `1px solid ${THEME.borderStrong}`,
          fontFamily: THEME.fontSans,
          fontSize: 22,
          fontWeight: 500,
          color: THEME.textPrimary,
          letterSpacing: "-0.01em",
          textAlign: "center",
          boxShadow: "0 12px 32px rgba(0,0,0,0.45)",
        }}
      >
        {active.caption}
      </div>
    </div>
  );
};

