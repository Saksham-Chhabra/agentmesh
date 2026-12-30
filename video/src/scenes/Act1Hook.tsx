import React from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { anim, COLORS, FONT_FOOD, FONT_HOTEL, FONT_MONO, FONT_SANS, maskRise, slam } from "../design";

// 0:00 - 0:18 (540 frames @ 30fps)
export const Act1Hook: React.FC = () => {
  const f = useCurrentFrame();

  // Beat A: 0-90 (TRAPPED.)
  // Beat B: 90-222 (Split screen StayFinder vs DineBook + hard wall)
  // Beat C: 222-362 (MENUS. -> TABLES. -> REVIEWS.)
  // Beat D: 362-460 (NO ACCESS.)
  // Beat E: 460-540 (Wall shatters -> AGENTMESH)

  if (f < 90) {
    const crackH = anim(f, 38, 22, 0, 100);
    return (
      <AbsoluteFill style={{ background: COLORS.graphite, justifyContent: "center", alignItems: "center" }}>
        <div style={{ ...slam(f, 4, 14), fontFamily: FONT_SANS, fontSize: 196, fontWeight: 700, letterSpacing: "-0.045em", color: COLORS.white, lineHeight: 0.95 }}>
          TRAPPED.
        </div>
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: `${100 - crackH}%`,
            left: "50%",
            width: 5,
            transform: "translateX(-50%)",
            background: COLORS.danger,
            boxShadow: `0 0 28px ${COLORS.danger}`,
          }}
        />
      </AbsoluteFill>
    );
  }

  if (f < 222) {
    const lf = f - 90;
    const split = anim(lf, 0, 20, 0, 1);
    const pulseX = interpolate(lf % 55, [0, 35, 55], [220, 910, 880], { extrapolateRight: "clamp" });
    return (
      <AbsoluteFill style={{ background: COLORS.graphite, flexDirection: "row", overflow: "hidden" }}>
        {/* Left: StayFinder */}
        <div style={{ width: "50%", height: "100%", position: "relative", transform: `translateX(${interpolate(split, [0, 1], [-120, 0])}px)`, overflow: "hidden" }}>
          <Img src={staticFile("images/veranda-house.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover", opacity: 0.34 }} />
          <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(14,19,25,0.65), rgba(14,19,25,0.9))", justifyContent: "center", padding: "0 80px" }}>
            <div style={{ fontFamily: FONT_MONO, fontSize: 24, color: COLORS.sage, letterSpacing: "0.1em", marginBottom: 18 }}>STAYFINDER · :5182</div>
            <div style={{ fontFamily: FONT_HOTEL, fontSize: 82, fontWeight: 500, color: COLORS.ivory, letterSpacing: "-0.025em", lineHeight: 1.02 }}>
              One hotel.
              <br />
              One silo.
            </div>
          </AbsoluteFill>
        </div>

        {/* Right: DineBook */}
        <div style={{ width: "50%", height: "100%", position: "relative", transform: `translateX(${interpolate(split, [0, 1], [120, 0])}px)`, overflow: "hidden" }}>
          <Img src={staticFile("images/saffron-ember.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover", opacity: 0.36 }} />
          <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(17,14,12,0.65), rgba(17,14,12,0.9))", justifyContent: "center", padding: "0 80px" }}>
            <div style={{ fontFamily: FONT_MONO, fontSize: 24, color: COLORS.saffron, letterSpacing: "0.1em", marginBottom: 18 }}>DINEBOOK · :5181</div>
            <div style={{ fontFamily: FONT_FOOD, fontSize: 82, fontWeight: 600, color: COLORS.cream, letterSpacing: "-0.025em", lineHeight: 1.02 }}>
              Live kitchens.
              <br />
              Walled off.
            </div>
          </AbsoluteFill>
        </div>

        {/* Hard dividing wall */}
        <div style={{ position: "absolute", top: 0, bottom: 0, left: "50%", width: 6, transform: "translateX(-50%)", background: COLORS.danger }} />
        {/* Blocked signal dot */}
        <div
          style={{
            position: "absolute",
            top: "74%",
            left: pulseX,
            width: 22,
            height: 22,
            borderRadius: 999,
            background: COLORS.danger,
            transform: "translate(-50%, -50%)",
            boxShadow: `0 0 24px ${COLORS.danger}`,
          }}
        />
      </AbsoluteFill>
    );
  }

  if (f < 362) {
    const lf = f - 222;
    const step = lf < 46 ? 0 : lf < 92 ? 1 : 2;
    const words = [
      { word: "MENUS.", img: "images/fatty-bao.jpg", color: COLORS.saffron },
      { word: "TABLES.", img: "images/toit.jpg", color: COLORS.cream },
      { word: "REVIEWS.", img: "images/burma-burma.jpg", color: COLORS.saffron },
    ][step]!;
    const sf = lf - step * 46;
    return (
      <AbsoluteFill style={{ background: COLORS.espresso, overflow: "hidden" }}>
        <Img
          src={staticFile(words.img)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: 0.42,
            transform: `scale(${interpolate(sf, [0, 40], [1.08, 1.0])})`,
          }}
        />
        <AbsoluteFill style={{ background: "rgba(17,14,12,0.52)", justifyContent: "center", alignItems: "center" }}>
          <div style={{ overflow: "hidden", padding: "12px 24px" }}>
            <div style={{ ...maskRise(sf, 0, 12, 110), fontFamily: FONT_FOOD, fontSize: 192, fontWeight: 700, color: words.color, letterSpacing: "-0.03em", lineHeight: 1 }}>
              {words.word}
            </div>
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  if (f < 460) {
    const lf = f - 362;
    return (
      <AbsoluteFill style={{ background: COLORS.graphite, justifyContent: "center", alignItems: "center", gap: 32 }}>
        <div style={{ ...slam(lf, 0, 14), fontFamily: FONT_MONO, fontSize: 28, color: COLORS.danger, letterSpacing: "0.14em", border: `2px solid ${COLORS.danger}`, borderRadius: 999, padding: "10px 28px" }}>
          CROSS-ORIGIN BLOCKED
        </div>
        <div style={{ ...slam(lf, 8, 14), fontFamily: FONT_SANS, fontSize: 168, fontWeight: 700, color: COLORS.white, letterSpacing: "-0.04em", lineHeight: 1 }}>
          NO ACCESS.
        </div>
      </AbsoluteFill>
    );
  }

  // Beat E: AGENTMESH Reveal
  const lf = f - 460;
  const lineW = anim(lf, 8, 28, 0, 1100);
  return (
    <AbsoluteFill style={{ background: COLORS.graphite, justifyContent: "center", alignItems: "center" }}>
      <div style={{ fontFamily: FONT_MONO, fontSize: 24, color: COLORS.muted, letterSpacing: "0.18em", marginBottom: 26, opacity: anim(lf, 2, 14) }}>
        INTRODUCING
      </div>
      <div style={{ overflow: "hidden", padding: "8px 16px" }}>
        <div style={{ ...maskRise(lf, 0, 18, 115), fontFamily: FONT_SANS, fontSize: 186, fontWeight: 700, letterSpacing: "-0.048em", color: COLORS.white, lineHeight: 0.96 }}>
          AgentMesh
        </div>
      </div>
      <div style={{ width: lineW, height: 3, marginTop: 32, background: `linear-gradient(90deg, ${COLORS.sage}, ${COLORS.white}, ${COLORS.saffron})` }} />
      <div style={{ fontFamily: FONT_SANS, fontSize: 34, fontWeight: 400, color: COLORS.muted, marginTop: 28, opacity: anim(lf, 20, 18), letterSpacing: "-0.01em" }}>
        Open multi-agent infrastructure for the web.
      </div>
    </AbsoluteFill>
  );
};
