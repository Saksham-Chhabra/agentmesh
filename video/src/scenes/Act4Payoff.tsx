import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { anim, COLORS, FONT_FOOD, FONT_HOTEL, FONT_MONO, FONT_SANS, maskRise, slam } from "../design";

// 1:06 - 1:32 (780 frames @ 30fps)
export const Act4Payoff: React.FC = () => {
  const f = useCurrentFrame();

  // Beat A: 0-176 (Typewriter guest prompt)
  if (f < 176) {
    const text = "Suggest places to dine out near Palm Courtyard Hotel.";
    const shown = text.slice(0, Math.min(text.length, Math.floor(f * 0.72)));
    const caret = Math.floor(f / 10) % 2 === 0;
    return (
      <AbsoluteFill style={{ background: COLORS.slate, justifyContent: "center", alignItems: "center", padding: "0 140px", gap: 36 }}>
        <div style={{ fontFamily: FONT_MONO, fontSize: 24, color: COLORS.sage, letterSpacing: "0.14em" }}>
          STAYFINDER GUEST PROMPT
        </div>
        <div
          style={{
            width: "100%",
            padding: "54px 62px",
            borderRadius: 28,
            background: "#151c25",
            border: `2px solid ${COLORS.sage}`,
            fontFamily: FONT_HOTEL,
            fontSize: 74,
            fontWeight: 500,
            color: COLORS.ivory,
            lineHeight: 1.18,
            letterSpacing: "-0.02em",
            minHeight: 260,
          }}
        >
          “{shown}
          <span style={{ opacity: caret ? 1 : 0, color: COLORS.sage }}>|</span>”
        </div>
      </AbsoluteFill>
    );
  }

  // Beat B: 176-440 (4-node horizontal relay pulse)
  if (f < 440) {
    const lf = f - 176;
    const nodes = [
      { label: "STAYFINDER", sub: ":6102 API", color: COLORS.sage },
      { label: "DEEPSEEK", sub: "/v1/execute", color: COLORS.white },
      { label: "peer:rest", sub: "DineBook Agent", color: COLORS.saffron },
      { label: "/mcp", sub: ":6101 Live DB", color: COLORS.ok },
    ];
    const progress = anim(lf, 10, 140, 0, 1);
    return (
      <AbsoluteFill style={{ background: COLORS.graphite, justifyContent: "center", alignItems: "center", gap: 54 }}>
        <div style={{ fontFamily: FONT_SANS, fontSize: 66, fontWeight: 700, color: COLORS.white, letterSpacing: "-0.03em", ...maskRise(lf, 0, 14) }}>
          One prompt. Live multi-agent chain.
        </div>
        <div style={{ position: "relative", width: 1620, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ position: "absolute", left: 100, right: 100, top: "50%", height: 5, background: "rgba(255,255,255,0.12)", transform: "translateY(-50%)" }} />
          <div
            style={{
              position: "absolute",
              left: 100,
              top: "50%",
              height: 5,
              width: `${progress * 1420}px`,
              background: `linear-gradient(90deg, ${COLORS.sage}, ${COLORS.white}, ${COLORS.saffron}, ${COLORS.ok})`,
              transform: "translateY(-50%)",
            }}
          />
          {nodes.map((n, i) => {
            const lit = progress >= i / 3 - 0.05;
            return (
              <div
                key={n.label}
                style={{
                  position: "relative",
                  width: 310,
                  padding: "36px 26px",
                  borderRadius: 24,
                  background: lit ? "#171a20" : "#0e1013",
                  border: `2.5px solid ${lit ? n.color : "rgba(255,255,255,0.1)"}`,
                  textAlign: "center",
                  transform: `scale(${lit ? 1.04 : 0.96})`,
                }}
              >
                <div style={{ fontFamily: FONT_MONO, fontSize: 34, fontWeight: 700, color: lit ? n.color : COLORS.muted }}>{n.label}</div>
                <div style={{ fontFamily: FONT_SANS, fontSize: 22, color: COLORS.muted, marginTop: 10 }}>{n.sub}</div>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    );
  }

  // Beat C: 440-595 (Formatted Markdown table bloom + MongoDB badge)
  if (f < 595) {
    const lf = f - 440;
    const rows = [
      ["Saffron & Ember", "Indiranagar", "4.7 ★", "₹2,600"],
      ["Burma Burma", "Indiranagar", "4.5 ★", "₹1,700"],
      ["Toit", "100 Ft Rd", "4.4 ★", "₹2,200"],
      ["The Fatty Bao", "12th Main", "4.3 ★", "₹1,850"],
    ];
    return (
      <AbsoluteFill style={{ background: COLORS.espresso, justifyContent: "center", alignItems: "center", gap: 36, padding: "0 130px" }}>
        <div style={{ display: "flex", width: "100%", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ fontFamily: FONT_FOOD, fontSize: 78, fontWeight: 600, color: COLORS.cream, letterSpacing: "-0.025em", ...maskRise(lf, 0, 14) }}>
            Formatted. Live. Saved.
          </div>
          <div style={{ ...slam(lf, 18, 12), fontFamily: FONT_MONO, fontSize: 24, color: COLORS.ok, border: `1.5px solid ${COLORS.ok}`, borderRadius: 999, padding: "10px 26px" }}>
            SAVED IN MONGODB
          </div>
        </div>
        <div style={{ width: "100%", borderRadius: 24, overflow: "hidden", border: `1.5px solid rgba(229,169,82,0.35)`, background: "#1a1512" }}>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1.2fr 0.8fr 0.8fr", padding: "22px 36px", background: "#231c18", fontFamily: FONT_MONO, fontSize: 22, color: COLORS.saffron, letterSpacing: "0.08em" }}>
            <div>RESTAURANT</div>
            <div>AREA</div>
            <div>RATING</div>
            <div style={{ textAlign: "right" }}>FOR TWO</div>
          </div>
          {rows.map((r, i) => (
            <div
              key={r[0]}
              style={{
                display: "grid",
                gridTemplateColumns: "2fr 1.2fr 0.8fr 0.8fr",
                padding: "26px 36px",
                borderTop: "1px solid rgba(255,255,255,0.08)",
                fontFamily: FONT_SANS,
                fontSize: 32,
                color: COLORS.cream,
                opacity: anim(lf, 12 + i * 10, 12),
                transform: `translateY(${interpolate(anim(lf, 12 + i * 10, 12), [0, 1], [16, 0])}px)`,
              }}
            >
              <div style={{ fontWeight: 600 }}>{r[0]}</div>
              <div style={{ color: "#d6c8b8" }}>{r[1]}</div>
              <div style={{ color: COLORS.saffron, fontVariantNumeric: "tabular-nums" }}>{r[2]}</div>
              <div style={{ textAlign: "right", fontFamily: FONT_MONO, fontVariantNumeric: "tabular-nums" }}>{r[3]}</div>
            </div>
          ))}
        </div>
      </AbsoluteFill>
    );
  }

  // Beat D: 595-780 (Reservation confirmed ticket flip)
  const lf = f - 595;
  return (
    <AbsoluteFill style={{ background: COLORS.espresso, justifyContent: "center", alignItems: "center", gap: 40 }}>
      <div
        style={{
          ...slam(lf, 4, 16),
          width: 980,
          padding: "56px 64px",
          borderRadius: 28,
          background: "#1b1511",
          border: `2.5px solid ${COLORS.saffron}`,
          textAlign: "center",
          boxShadow: "0 40px 100px rgba(0,0,0,0.6)",
        }}
      >
        <div style={{ fontFamily: FONT_MONO, fontSize: 24, color: COLORS.ok, letterSpacing: "0.14em" }}>
          TABLE CONFIRMED VIA MCP
        </div>
        <div style={{ fontFamily: FONT_FOOD, fontSize: 82, fontWeight: 700, color: COLORS.cream, marginTop: 14 }}>
          Saffron &amp; Ember
        </div>
        <div style={{ fontFamily: FONT_MONO, fontSize: 54, fontWeight: 700, color: COLORS.saffron, marginTop: 12, fontVariantNumeric: "tabular-nums" }}>
          TP-4424 · 20:00 · Patio
        </div>
        <div style={{ fontFamily: FONT_SANS, fontSize: 26, color: "#b5a798", marginTop: 16 }}>
          Zero room number or folio ID shared across origins.
        </div>
      </div>
      <div style={{ ...maskRise(lf, 24, 14), fontFamily: FONT_SANS, fontSize: 64, fontWeight: 700, color: COLORS.cream, letterSpacing: "-0.03em" }}>
        Hotel chat → Real table.
      </div>
    </AbsoluteFill>
  );
};
