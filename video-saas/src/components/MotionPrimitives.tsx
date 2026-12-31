import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { SPRING_SNAPPY, THEME } from "../theme";

export const MeshMark: React.FC<{ size?: number }> = ({ size = 56 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <rect width="24" height="24" rx="6" fill="#171a20" />
    <rect x="0.5" y="0.5" width="23" height="23" rx="5.5" stroke="rgba(255,255,255,0.18)" />
    <path d="M12 6.8L7.2 15.8M12 6.8l4.8 9M8.5 16.5h7" stroke="#8db3d1" strokeWidth="1.25" strokeLinecap="round" />
    <circle cx="12" cy="6.5" r="2.0" fill="#5cd68d" />
    <circle cx="7" cy="16.5" r="2.0" fill="#f1f3f5" />
    <circle cx="17" cy="16.5" r="2.0" fill="#d8a75c" />
  </svg>
);

export const SemanticPill: React.FC<{
  label: string;
  tone?: "sage" | "steel" | "amber" | "crimson" | "neutral";
  dot?: boolean;
  delay?: number;
}> = ({ label, tone = "steel", dot = true, delay = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: SPRING_SNAPPY });

  const styles = {
    sage: { color: THEME.sage, bg: THEME.sageBg, border: THEME.sageBorder },
    steel: { color: THEME.steel, bg: THEME.steelBg, border: THEME.steelBorder },
    amber: { color: THEME.amber, bg: THEME.amberBg, border: THEME.amberBorder },
    crimson: { color: THEME.crimson, bg: THEME.crimsonBg, border: THEME.crimsonBorder },
    neutral: { color: THEME.textSecondary, bg: "rgba(255,255,255,0.05)", border: THEME.borderHairline },
  }[tone];

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 9,
        padding: "8px 16px",
        borderRadius: 99,
        fontFamily: THEME.fontMono,
        fontSize: 15,
        fontWeight: 500,
        letterSpacing: "0.015em",
        color: styles.color,
        backgroundColor: styles.bg,
        border: `1px solid ${styles.border}`,
        opacity: p,
        transform: `translateY(${(1 - p) * 14}px) scale(${0.94 + 0.06 * p})`,
        whiteSpace: "nowrap",
      }}
    >
      {dot && (
        <span style={{ width: 8, height: 8, borderRadius: 99, backgroundColor: styles.color }} />
      )}
      {label}
    </div>
  );
};

export const KineticWords: React.FC<{
  text: string;
  fontSize?: number;
  color?: string;
  delay?: number;
  stagger?: number;
  align?: "left" | "center" | "right";
  weight?: number;
  maxWidth?: number;
  highlight?: Record<string, string>;
}> = ({
  text,
  fontSize = 68,
  color = THEME.textPrimary,
  delay = 0,
  stagger = 4,
  align = "center",
  weight = 600,
  maxWidth = 1400,
  highlight = {},
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const words = text.split(" ");

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start",
        columnGap: fontSize * 0.25,
        rowGap: fontSize * 0.08,
        maxWidth,
        textAlign: align,
        fontSize,
        fontWeight: weight,
        lineHeight: 1.05,
        letterSpacing: "-0.032em",
      }}
    >
      {words.map((w, i) => {
        const clean = w.replace(/[.,!?—:]/g, "");
        const p = spring({
          frame: frame - (delay + i * stagger),
          fps,
          config: { damping: 18, stiffness: 200, mass: 0.7 },
        });
        const wordColor = highlight[clean] ?? highlight[w] ?? color;
        return (
          <span
            key={`${w}-${i}`}
            style={{
              display: "inline-block",
              overflow: "hidden",
              paddingBottom: fontSize * 0.08,
            }}
          >
            <span
              style={{
                display: "inline-block",
                color: wordColor,
                opacity: interpolate(p, [0, 0.4, 1], [0, 1, 1], { extrapolateRight: "clamp" }),
                transform: `translateY(${(1 - p) * 58}px)`,
              }}
            >
              {w}
            </span>
          </span>
        );
      })}
    </div>
  );
};

export const CountUpValue: React.FC<{
  to: number;
  startFrame?: number;
  durationFrames?: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  style?: React.CSSProperties;
}> = ({ to, startFrame = 0, durationFrames = 36, prefix = "", suffix = "", decimals = 0, style }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame - startFrame, [0, durationFrames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const val = to * t;
  const formatted =
    decimals > 0
      ? val.toFixed(decimals)
      : new Intl.NumberFormat("en-US").format(Math.round(val));
  return (
    <span style={{ fontVariantNumeric: "tabular-nums", ...style }}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

export const VectorCursor: React.FC<{
  x: number;
  y: number;
  clicking?: boolean;
  opacity?: number;
}> = ({ x, y, clicking = false, opacity = 1 }) => {
  const scale = clicking ? 0.84 : 1;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        opacity,
        pointerEvents: "none",
        transform: `translate(-2px, -2px) scale(${scale})`,
        transformOrigin: "top left",
        zIndex: 80,
      }}
    >
      {clicking && (
        <div
          style={{
            position: "absolute",
            left: -18,
            top: -18,
            width: 38,
            height: 38,
            borderRadius: 99,
            border: `2px solid ${THEME.sage}`,
            backgroundColor: "rgba(92,214,141,0.18)",
          }}
        />
      )}
      <svg width="28" height="32" viewBox="0 0 28 32" fill="none">
        <path
          d="M3 2L24 14.5L13.5 16.5L9.5 27.5L3 2Z"
          fill="#f1f3f5"
          stroke="#08090b"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};

export const SceneCrossfade: React.FC<{
  durationFrames: number;
  fadeInFrames?: number;
  fadeOutFrames?: number;
  children: React.ReactNode;
}> = ({ durationFrames, fadeInFrames = 10, fadeOutFrames = 10, children }) => {
  const frame = useCurrentFrame();
  const inOpacity =
    fadeInFrames > 0
      ? interpolate(frame, [0, fadeInFrames], [0, 1], { extrapolateRight: "clamp" })
      : 1;
  const outOpacity =
    fadeOutFrames > 0
      ? interpolate(frame, [durationFrames - fadeOutFrames, durationFrames], [1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 1;
  return <div style={{ width: "100%", height: "100%", opacity: inOpacity * outOpacity }}>{children}</div>;
};

