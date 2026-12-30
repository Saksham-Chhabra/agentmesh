import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { anim, COLORS, FONT_FOOD, FONT_MONO, FONT_SANS, maskRise, slam } from "../design";

// 0:18 - 0:42 (720 frames @ 30fps)
export const Act2DineBook: React.FC = () => {
  const f = useCurrentFrame();

  // Beat A: 0-145 (ONE ENDPOINT -> /mcp)
  if (f < 145) {
    return (
      <AbsoluteFill style={{ background: COLORS.espresso, justifyContent: "center", alignItems: "center", gap: 18 }}>
        <div style={{ ...anim(f, 0, 14) ? { opacity: anim(f, 0, 14) } : {}, fontFamily: FONT_MONO, fontSize: 24, color: COLORS.saffron, letterSpacing: "0.14em" }}>
          DINEBOOK · BENGALURU
        </div>
        <div style={{ overflow: "hidden" }}>
          <div style={{ ...maskRise(f, 6, 16), fontFamily: FONT_FOOD, fontSize: 132, fontWeight: 600, color: COLORS.cream, letterSpacing: "-0.025em", lineHeight: 1.02 }}>
            One endpoint.
          </div>
        </div>
        <div style={{ ...slam(f, 36, 16), marginTop: 22, padding: "22px 64px", borderRadius: 24, background: "#1b1511", border: `2px solid ${COLORS.saffron}`, fontFamily: FONT_MONO, fontSize: 112, fontWeight: 600, color: COLORS.saffron, letterSpacing: "-0.03em" }}>
          /mcp
        </div>
      </AbsoluteFill>
    );
  }

  // Beat B: 145-308 (4 Live MCP Tool pills)
  if (f < 308) {
    const lf = f - 145;
    const tools = [
      { name: "search_restaurants", desc: "8 live Bengaluru venues · ₹ INR" },
      { name: "search_menu", desc: "Dietary, allergens & pairings" },
      { name: "check_table_availability", desc: "Patio, hearth & dining zones" },
      { name: "get_review_summary", desc: "Real food, service & noise scores" },
    ];
    return (
      <AbsoluteFill style={{ background: COLORS.espresso, justifyContent: "center", padding: "0 140px" }}>
        <div style={{ fontFamily: FONT_FOOD, fontSize: 78, fontWeight: 600, color: COLORS.cream, letterSpacing: "-0.025em", marginBottom: 42, ...maskRise(lf, 0, 14) }}>
          Live data. Zero static prompts.
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 26 }}>
          {tools.map((t, i) => {
            const p = anim(lf, 12 + i * 16, 16, 0, 1);
            return (
              <div
                key={t.name}
                style={{
                  opacity: p,
                  transform: `translateY(${interpolate(p, [0, 1], [32, 0])}px)`,
                  padding: "32px 36px",
                  borderRadius: 20,
                  background: "#1b1511",
                  border: `1.5px solid rgba(229,169,82,0.34)`,
                }}
              >
                <div style={{ fontFamily: FONT_MONO, fontSize: 34, fontWeight: 600, color: COLORS.saffron }}>{t.name}</div>
                <div style={{ fontFamily: FONT_SANS, fontSize: 24, color: "#d6c8b8", marginTop: 10 }}>{t.desc}</div>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    );
  }

  // Beat C: 308-468 (Studio Discover Tools -> READ-ONLY)
  if (f < 468) {
    const lf = f - 308;
    const tilt = interpolate(anim(lf, 0, 40), [0, 1], [10, 2]);
    return (
      <AbsoluteFill style={{ background: COLORS.graphite, justifyContent: "center", alignItems: "center", gap: 36 }}>
        <div style={{ fontFamily: FONT_SANS, fontSize: 74, fontWeight: 700, color: COLORS.white, letterSpacing: "-0.03em", ...maskRise(lf, 0, 14) }}>
          Auto-discovered in Studio.
        </div>
        <div
          style={{
            width: 1320,
            padding: "42px 48px",
            borderRadius: 26,
            background: COLORS.graphiteSurface,
            border: "1.5px solid rgba(255,255,255,0.14)",
            transform: `perspective(1400px) rotateX(${tilt}deg) scale(${interpolate(anim(lf, 0, 30), [0, 1], [0.94, 1])})`,
            boxShadow: "0 40px 100px rgba(0,0,0,0.65)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 28 }}>
            <div style={{ fontFamily: FONT_MONO, fontSize: 28, color: COLORS.white }}>
              <span style={{ color: COLORS.saffron }}>mcp:restaurants</span> → http://localhost:6101/mcp
            </div>
            <div style={{ padding: "10px 24px", borderRadius: 999, background: "rgba(92,214,141,0.15)", border: `1.5px solid ${COLORS.ok}`, fontFamily: FONT_MONO, fontSize: 22, fontWeight: 600, color: COLORS.ok }}>
              READ-ONLY DEFAULT
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
            {["search_restaurants", "search_menu", "check_table_availability", "get_review_summary"].map((name, i) => (
              <div key={name} style={{ display: "flex", alignItems: "center", gap: 16, padding: "20px 24px", borderRadius: 14, background: "#0e1013", opacity: anim(lf, 16 + i * 8, 12) }}>
                <div style={{ width: 28, height: 28, borderRadius: 7, background: COLORS.ok, display: "flex", alignItems: "center", justifyContent: "center", color: COLORS.graphite, fontWeight: 700, fontSize: 18 }}>✓</div>
                <span style={{ fontFamily: FONT_MONO, fontSize: 26, color: COLORS.white }}>{name}</span>
              </div>
            ))}
            <div style={{ gridColumn: "1 / span 2", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 24px", borderRadius: 14, background: "#0e1013", opacity: 0.58, border: `1px dashed ${COLORS.saffron}` }}>
              <span style={{ fontFamily: FONT_MONO, fontSize: 26, color: COLORS.muted }}>create_reservation</span>
              <span style={{ fontFamily: FONT_MONO, fontSize: 20, color: COLORS.saffron, border: `1px solid ${COLORS.saffron}`, borderRadius: 8, padding: "4px 14px" }}>
                WRITE OP · BLOCKED
              </span>
            </div>
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  // Beat D: 468-585 (PRIVATE -> DISCOVERABLE toggle burst)
  if (f < 585) {
    const lf = f - 468;
    const isOn = lf > 30;
    return (
      <AbsoluteFill style={{ background: COLORS.espresso, justifyContent: "center", alignItems: "center", gap: 38 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 36 }}>
          <span style={{ fontFamily: FONT_MONO, fontSize: 52, color: isOn ? COLORS.muted : COLORS.cream, opacity: isOn ? 0.4 : 1 }}>PRIVATE</span>
          <div style={{ width: 156, height: 82, borderRadius: 999, padding: 9, background: isOn ? COLORS.saffron : "#2b241f", display: "flex", alignItems: "center" }}>
            <div style={{ width: 64, height: 64, borderRadius: 999, background: COLORS.espresso, transform: `translateX(${anim(lf, 26, 14, 0, 74)}px)` }} />
          </div>
          <span style={{ fontFamily: FONT_FOOD, fontSize: 96, fontWeight: 700, color: isOn ? COLORS.saffron : COLORS.muted, letterSpacing: "-0.025em" }}>
            DISCOVERABLE
          </span>
        </div>
        <div style={{ ...slam(lf, 44, 14), fontFamily: FONT_MONO, fontSize: 30, color: COLORS.cream, letterSpacing: "0.06em" }}>
          Set your per-call MESH fee · Publish v1.0.1
        </div>
      </AbsoluteFill>
    );
  }

  // Beat E: 585-720 (403 Stamp over network.json)
  const lf = f - 585;
  return (
    <AbsoluteFill style={{ background: COLORS.graphite, justifyContent: "center", alignItems: "center" }}>
      <div style={{ width: 1200, padding: "48px 56px", borderRadius: 24, background: COLORS.graphiteSurface, border: "1px solid rgba(255,255,255,0.1)", filter: "blur(5px)", opacity: 0.45, fontFamily: FONT_MONO, fontSize: 28, color: COLORS.muted, lineHeight: 1.7 }}>
        <div>{`{ "front_agent": "coordinator",`}</div>
        <div>{`  "instructions": "█████████████████████████",`}</div>
        <div>{`  "tools": ["researcher", "mcp:restaurants"] }`}</div>
      </div>
      <div style={{ position: "absolute", display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
        <div style={{ ...slam(lf, 4, 12), transform: `${slam(lf, 4, 12).transform} rotate(-4deg)`, fontFamily: FONT_MONO, fontSize: 168, fontWeight: 700, color: COLORS.saffron, border: `8px solid ${COLORS.saffron}`, borderRadius: 24, padding: "10px 56px", background: "rgba(11,12,14,0.88)" }}>
          403
        </div>
        <div style={{ ...maskRise(lf, 18, 16), fontFamily: FONT_SANS, fontSize: 64, fontWeight: 700, color: COLORS.white, letterSpacing: "-0.03em" }}>
          Prompts stay yours.
        </div>
      </div>
    </AbsoluteFill>
  );
};
