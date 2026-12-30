import React from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { anim, COLORS, FONT_HOTEL, FONT_MONO, FONT_SANS, maskRise, slam } from "../design";

// 0:42 - 1:06 (720 frames @ 30fps)
export const Act3StayFinder: React.FC = () => {
  const f = useCurrentFrame();

  // Beat A: 0-160 (Hotel card stack + NO SYNC.)
  if (f < 160) {
    const cards = [
      { img: "images/leela-palace.jpg", title: "The Leela Palace", rot: -7, x: -340, y: 30 },
      { img: "images/oberoi.jpg", title: "The Oberoi", rot: 6, x: 340, y: 30 },
      { img: "images/veranda-house.jpg", title: "Palm Courtyard Hotel", rot: 0, x: 0, y: 0 },
    ];
    return (
      <AbsoluteFill style={{ background: COLORS.slate, justifyContent: "center", alignItems: "center" }}>
        <div style={{ position: "relative", width: 1200, height: 500, display: "flex", justifyContent: "center", alignItems: "center" }}>
          {cards.map((c, i) => {
            const p = anim(f, i * 10, 20, 0, 1);
            return (
              <div
                key={c.title}
                style={{
                  position: "absolute",
                  width: 560,
                  height: 340,
                  borderRadius: 22,
                  overflow: "hidden",
                  border: "1.5px solid rgba(214,183,127,0.36)",
                  boxShadow: "0 30px 80px rgba(0,0,0,0.6)",
                  transform: `translate(${c.x * p}px, ${c.y + interpolate(p, [0, 1], [60, 0])}px) rotate(${c.rot * p}deg)`,
                  opacity: p,
                }}
              >
                <Img src={staticFile(c.img)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, transparent 45%, rgba(14,19,25,0.9))" }} />
                <div style={{ position: "absolute", bottom: 20, left: 24, fontFamily: FONT_HOTEL, fontSize: 34, color: COLORS.ivory }}>{c.title}</div>
              </div>
            );
          })}
        </div>
        <div style={{ ...slam(f, 34, 14), fontFamily: FONT_HOTEL, fontSize: 108, fontWeight: 500, color: COLORS.ivory, letterSpacing: "-0.025em", marginTop: 22 }}>
          Zero duplicated databases.
        </div>
      </AbsoluteFill>
    );
  }

  // Beat B: 160-355 (peer:rest magnetic snap)
  if (f < 355) {
    const lf = f - 160;
    const snap = anim(lf, 18, 22, 0, 1);
    const pillX = interpolate(snap, [0, 1], [-580, 0]);
    return (
      <AbsoluteFill style={{ background: COLORS.slate, justifyContent: "center", alignItems: "center", gap: 48 }}>
        <div style={{ fontFamily: FONT_MONO, fontSize: 24, color: COLORS.sage, letterSpacing: "0.14em" }}>
          STAYFINDER STUDIO · links.json
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 38 }}>
          <div style={{ padding: "36px 52px", borderRadius: 24, background: "#151c25", border: `2px solid ${COLORS.sage}`, fontFamily: FONT_MONO, fontSize: 48, fontWeight: 600, color: COLORS.ivory }}>
            research-mesh
          </div>
          <div style={{ width: 120 * snap, height: 5, background: `linear-gradient(90deg, ${COLORS.sage}, ${COLORS.saffron})` }} />
          <div
            style={{
              transform: `translateX(${pillX}px) scale(${interpolate(snap, [0.8, 1], [1.08, 1], { extrapolateLeft: "clamp" })})`,
              padding: "36px 64px",
              borderRadius: 999,
              background: COLORS.saffron,
              color: COLORS.espresso,
              fontFamily: FONT_MONO,
              fontSize: 64,
              fontWeight: 700,
              boxShadow: `0 24px 70px rgba(229,169,82,0.32)`,
            }}
          >
            peer:rest
          </div>
        </div>
        <div style={{ ...maskRise(lf, 40, 16), fontFamily: FONT_HOTEL, fontSize: 78, fontWeight: 500, color: COLORS.ivory, letterSpacing: "-0.02em" }}>
          Two businesses. One seamless team.
        </div>
      </AbsoluteFill>
    );
  }

  // Beat C: 355-522 (sly_data vault locks PII)
  if (f < 522) {
    const lf = f - 355;
    const locked = ["roomNumber: 402", "folioId: FOL-8841", "email", "phone"];
    return (
      <AbsoluteFill style={{ background: COLORS.slate, justifyContent: "center", alignItems: "center", gap: 40 }}>
        <div style={{ ...slam(lf, 0, 14), fontFamily: FONT_MONO, fontSize: 132, fontWeight: 600, color: COLORS.champagne, letterSpacing: "-0.03em" }}>
          sly_data
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 24, maxWidth: 1300 }}>
          {locked.map((tag, i) => {
            const p = anim(lf, 18 + i * 10, 14);
            return (
              <div
                key={tag}
                style={{
                  opacity: p,
                  transform: `translateY(${interpolate(p, [0, 1], [28, 0])}px)`,
                  padding: "20px 36px",
                  borderRadius: 16,
                  background: "rgba(226,125,125,0.12)",
                  border: `2px solid ${COLORS.danger}`,
                  fontFamily: FONT_MONO,
                  fontSize: 34,
                  color: "#f4b4b4",
                  textDecoration: "line-through",
                }}
              >
                {tag}
              </div>
            );
          })}
        </div>
        <div style={{ fontFamily: FONT_SANS, fontSize: 38, color: COLORS.muted, opacity: anim(lf, 54, 16) }}>
          Locked inside StayFinder. Blocked from every peer.
        </div>
      </AbsoluteFill>
    );
  }

  // Beat D: 522-720 (Only preferences cross -> ZERO PII LEAK.)
  const lf = f - 522;
  return (
    <AbsoluteFill style={{ background: COLORS.slate, justifyContent: "center", alignItems: "center", gap: 42 }}>
      <div style={{ display: "flex", gap: 28 }}>
        {["dietary: vegetarian", "partySize: 2"].map((tag, i) => (
          <div
            key={tag}
            style={{
              ...slam(lf, 6 + i * 14, 14),
              padding: "24px 48px",
              borderRadius: 999,
              background: "rgba(130,179,164,0.18)",
              border: `2px solid ${COLORS.sage}`,
              fontFamily: FONT_MONO,
              fontSize: 38,
              fontWeight: 600,
              color: "#cde7de",
            }}
          >
            ✓ {tag}
          </div>
        ))}
      </div>
      <div style={{ overflow: "hidden", padding: "12px 24px" }}>
        <div style={{ ...maskRise(lf, 32, 16), fontFamily: FONT_SANS, fontSize: 152, fontWeight: 700, color: COLORS.ivory, letterSpacing: "-0.04em", lineHeight: 1 }}>
          ZERO PII LEAK.
        </div>
      </div>
    </AbsoluteFill>
  );
};
