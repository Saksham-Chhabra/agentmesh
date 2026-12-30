import React from "react";
import { EASE_POP, FONT_MONO, FONT_SANS, tween } from "./motion";

/** Floating pill + glowing pointer dot explaining real UI controls (sound-off parity!). */
export const CalloutPin: React.FC<{
  label: string;
  sub?: string;
  accent?: string;
  x: number;
  y: number;
  frame: number;
  delay?: number;
  align?: "left" | "right";
}> = ({ label, sub, accent = "#00d4ff", x, y, frame, delay = 10, align = "left" }) => {
  const p = tween(frame, delay, 22, 0, 1, EASE_POP);
  const pulse = 0.5 + 0.5 * Math.sin(frame * 0.16);
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: `translate(${align === "right" ? "-100%" : "0"}, -50%) scale(${0.86 + 0.14 * p})`,
        opacity: Math.min(1, p * 1.4),
        display: "flex",
        flexDirection: align === "right" ? "row-reverse" : "row",
        alignItems: "center",
        gap: 12,
        pointerEvents: "none",
      }}
    >
      <div style={{ position: "relative", width: 22, height: 22, flexShrink: 0 }}>
        <div
          style={{
            position: "absolute",
            inset: -6 * pulse,
            borderRadius: 999,
            border: `2px solid ${accent}`,
            opacity: 0.7 - 0.5 * pulse,
          }}
        />
        <div
          style={{
            width: 22,
            height: 22,
            borderRadius: 999,
            background: accent,
            boxShadow: `0 0 22px ${accent}`,
            border: "3px solid #ffffff",
          }}
        />
      </div>
      <div style={{ width: 32, height: 2, background: accent, opacity: 0.85, flexShrink: 0 }} />
      <div
        style={{
          padding: "11px 20px",
          borderRadius: 14,
          background: "rgba(9, 12, 24, 0.9)",
          border: `1.5px solid ${accent}aa`,
          backdropFilter: "blur(12px)",
          boxShadow: `0 18px 46px rgba(0,0,0,0.55), 0 0 32px ${accent}33`,
          whiteSpace: "nowrap",
        }}
      >
        <div style={{ fontFamily: FONT_SANS, fontSize: 22, fontWeight: 700, color: "#f8fafc", letterSpacing: "-0.015em" }}>
          {label}
        </div>
        {sub && (
          <div style={{ fontFamily: FONT_MONO, fontSize: 13, color: accent, marginTop: 2, letterSpacing: "0.04em" }}>
            {sub}
          </div>
        )}
      </div>
    </div>
  );
};

/** Crisp animated floating headline card — always readable over vivid backgrounds. */
export const FeatureBanner: React.FC<{
  kicker: string;
  title: string;
  subtitle?: string;
  accent?: string;
  frame: number;
  delay?: number;
  style?: React.CSSProperties;
}> = ({ kicker, title, subtitle, accent = "#00d4ff", frame, delay = 0, style }) => {
  const p = tween(frame, delay, 26, 0, 1);
  return (
    <div
      style={{
        opacity: p,
        transform: `translateY(${(1 - p) * 28}px)`,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        ...style,
      }}
    >
      <div
        style={{
          display: "inline-flex",
          alignSelf: "flex-start",
          alignItems: "center",
          gap: 8,
          padding: "6px 16px",
          borderRadius: 999,
          background: "rgba(9, 12, 24, 0.65)",
          border: `1px solid ${accent}88`,
          fontFamily: FONT_MONO,
          fontSize: 16,
          fontWeight: 600,
          color: accent,
          letterSpacing: "0.08em",
        }}
      >
        <span style={{ width: 8, height: 8, borderRadius: 999, background: accent, boxShadow: `0 0 10px ${accent}` }} />
        {kicker}
      </div>
      <div
        style={{
          fontFamily: FONT_SANS,
          fontSize: 68,
          fontWeight: 700,
          color: "#ffffff",
          lineHeight: 1.02,
          letterSpacing: "-0.035em",
          textShadow: "0 12px 44px rgba(0,0,0,0.45)",
        }}
      >
        {title}
      </div>
      {subtitle && (
        <div
          style={{
            fontFamily: FONT_SANS,
            fontSize: 24,
            fontWeight: 400,
            color: "#e2e8f0",
            maxWidth: 680,
            lineHeight: 1.38,
            textShadow: "0 4px 18px rgba(0,0,0,0.4)",
          }}
        >
          {subtitle}
        </div>
      )}
    </div>
  );
};

/** Smooth animated cursor gliding on a gentle arc with optional click ripple. */
export const AnimatedCursor: React.FC<{
  x: number;
  y: number;
  clicking?: boolean;
  rippleProgress?: number; // 0..1
  accent?: string;
}> = ({ x, y, clicking = false, rippleProgress = 0, accent = "#00d4ff" }) => {
  return (
    <div style={{ position: "absolute", left: x, top: y, pointerEvents: "none", zIndex: 40 }}>
      {rippleProgress > 0 && rippleProgress < 1 && (
        <div
          style={{
            position: "absolute",
            left: -26,
            top: -26,
            width: 52,
            height: 52,
            borderRadius: 999,
            border: `3px solid ${accent}`,
            transform: `scale(${0.4 + rippleProgress * 1.4})`,
            opacity: 1 - rippleProgress,
          }}
        />
      )}
      <svg
        width="34"
        height="34"
        viewBox="0 0 24 24"
        style={{
          transform: `scale(${clicking ? 0.86 : 1})`,
          filter: "drop-shadow(0 6px 14px rgba(0,0,0,0.6))",
        }}
      >
        <path
          d="M5 3l14 8.5-6.2 1.6L10.3 20 5 3z"
          fill="#ffffff"
          stroke="#0f172a"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};
