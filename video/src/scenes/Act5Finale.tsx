import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { anim, COLORS, FONT_MONO, FONT_SANS, maskRise, slam } from "../design";

// 1:32 - 2:04 (960 frames @ 30fps)
export const Act5Finale: React.FC = () => {
  const f = useCurrentFrame();

  // Beat A: 0-200 (BUILD. -> PUBLISH. -> MONETIZE.)
  if (f < 200) {
    const words = ["BUILD.", "PUBLISH.", "MONETIZE."];
    const active = f < 56 ? 0 : f < 112 ? 1 : 2;
    return (
      <AbsoluteFill style={{ background: COLORS.graphite, justifyContent: "center", alignItems: "center", gap: 20 }}>
        {words.map((w, i) => (
          <div
            key={w}
            style={{
              fontFamily: FONT_SANS,
              fontSize: 158,
              fontWeight: 700,
              letterSpacing: "-0.045em",
              lineHeight: 0.96,
              color: i === active ? (i === 2 ? COLORS.saffron : i === 1 ? COLORS.sage : COLORS.white) : "rgba(241,243,245,0.14)",
              transform: `scale(${i === active ? 1.03 : 0.98})`,
            }}
          >
            {w}
          </div>
        ))}
      </AbsoluteFill>
    );
  }

  // Beat B: 200-495 (1.45x Floor / 15% Split / Auto Payouts)
  if (f < 495) {
    const lf = f - 200;
    const bar = anim(lf, 18, 36, 0, 1);
    return (
      <AbsoluteFill style={{ background: COLORS.graphite, justifyContent: "center", alignItems: "center", padding: "0 140px", gap: 46 }}>
        <div style={{ fontFamily: FONT_SANS, fontSize: 78, fontWeight: 700, color: COLORS.white, letterSpacing: "-0.03em", ...maskRise(lf, 0, 14) }}>
          Cost-plus margin. Automatic splits.
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 28, width: "100%" }}>
          {[
            { num: "1.45×", label: "COMPUTE MARGIN FLOOR", color: COLORS.white },
            { num: "15%", label: "PLATFORM COMMISSION", color: COLORS.sage },
            { num: "85%", label: "CREATOR NET PAYOUT", color: COLORS.saffron },
          ].map((c, i) => (
            <div key={c.label} style={{ ...slam(lf, 10 + i * 10, 14), padding: "44px 36px", borderRadius: 24, background: COLORS.graphiteSurface, border: "1.5px solid rgba(255,255,255,0.12)", textAlign: "center" }}>
              <div style={{ fontFamily: FONT_MONO, fontSize: 108, fontWeight: 700, color: c.color, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>
                {c.num}
              </div>
              <div style={{ fontFamily: FONT_MONO, fontSize: 20, color: COLORS.muted, letterSpacing: "0.1em", marginTop: 18 }}>
                {c.label}
              </div>
            </div>
          ))}
        </div>
        {/* Visual split bar */}
        <div style={{ width: "100%", height: 30, borderRadius: 999, overflow: "hidden", display: "flex", background: "#14171c" }}>
          <div style={{ width: `${85 * bar}%`, background: COLORS.saffron }} />
          <div style={{ width: `${15 * bar}%`, background: COLORS.sage }} />
        </div>
        <div style={{ fontFamily: FONT_MONO, fontSize: 24, color: COLORS.muted }}>
          1 MESH = 1,000,000 microcredits · Reserve max → Capture actual → Refund unused
        </div>
      </AbsoluteFill>
    );
  }

  // Beat C: 495-750 (3 Monumental Visibility Columns)
  if (f < 750) {
    const lf = f - 495;
    const cols = [
      { title: "PUBLIC", sub: "0 MESH · Free BYOK", tag: "200 OPEN", foot: "Open manifest · Direct execution", color: COLORS.white, bg: "#14171c" },
      { title: "DISCOVERABLE", sub: "Paid / Sub · Protected", tag: "403 LOCKED", foot: "Stripe billing · Prompts stay private", color: COLORS.saffron, bg: "#1b1511" },
      { title: "PRIVATE", sub: "Invited Teams Only", tag: "ACL GATED", foot: "HMAC signed · SSRF-safe MCP", color: COLORS.sage, bg: "#121a1d" },
    ];
    return (
      <AbsoluteFill style={{ background: COLORS.graphite, flexDirection: "row", padding: "64px 64px 132px", gap: 28 }}>
        {cols.map((col, i) => {
          const p = anim(lf, i * 12, 18);
          return (
            <div
              key={col.title}
              style={{
                flex: 1,
                borderRadius: 28,
                background: col.bg,
                border: `2px solid rgba(255,255,255,0.12)`,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                padding: 52,
                opacity: p,
                transform: `translateY(${interpolate(p, [0, 1], [60, 0])}px)`,
              }}
            >
              <div style={{ fontFamily: FONT_MONO, fontSize: 24, color: col.color, letterSpacing: "0.1em" }}>{col.tag}</div>
              <div>
                <div style={{ fontFamily: FONT_SANS, fontSize: 64, fontWeight: 700, color: col.color, letterSpacing: "-0.03em" }}>{col.title}</div>
                <div style={{ fontFamily: FONT_SANS, fontSize: 28, color: COLORS.muted, marginTop: 12 }}>{col.sub}</div>
              </div>
              <div style={{ fontFamily: FONT_MONO, fontSize: 20, color: "rgba(241,243,245,0.48)" }}>
                {col.foot}
              </div>
            </div>
          );
        })}
      </AbsoluteFill>
    );
  }

  // Beat D: 750-960 (End card hold — syncs with vo-22 at 117.13s)
  const lf = f - 750;
  return (
    <AbsoluteFill style={{ background: COLORS.graphite, justifyContent: "center", alignItems: "center", gap: 34 }}>
      <div style={{ ...maskRise(lf, 0, 18), fontFamily: FONT_SANS, fontSize: 174, fontWeight: 700, letterSpacing: "-0.048em", color: COLORS.white, lineHeight: 0.96 }}>
        AgentMesh
      </div>
      <div style={{ ...slam(lf, 18, 16), padding: "22px 58px", borderRadius: 18, background: COLORS.white, color: COLORS.graphite, fontFamily: FONT_MONO, fontSize: 54, fontWeight: 700 }}>
        npm start
      </div>
      <div style={{ fontFamily: FONT_MONO, fontSize: 28, color: COLORS.muted, marginTop: 10, opacity: anim(lf, 28, 16) }}>
        github.com/Saksham-Chhabra/agentmesh
      </div>
    </AbsoluteFill>
  );
};
