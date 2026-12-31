import React from "react";
import { Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Stage } from "../components/Stage";
import { CountUpValue, KineticWords, SceneCrossfade, SemanticPill } from "../components/MotionPrimitives";
import { SPRING_POP, SPRING_SMOOTH, THEME } from "../theme";

export const Scene09Pricing: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const barActual = interpolate(frame, [65, 130], [0, 0.62], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const barRefund = interpolate(frame, [130, 175], [0, 0.38], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  const splitEnter = spring({ frame: frame - 130, fps, config: SPRING_SMOOTH });
  const creatorBar = interpolate(frame, [140, 195], [0, 85], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const platBar = interpolate(frame, [140, 195], [0, 15], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const pop = (d: number) => spring({ frame: frame - d, fps, config: SPRING_POP });

  return (
    <SceneCrossfade durationFrames={330} fadeInFrames={12} fadeOutFrames={12}>
      <Stage accent="amber">
        {/* Subtle real AgentMesh microcredits screenshot ambient background */}
        <Img
          src={staticFile("captures/agentmesh-landing-lower.png")}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: 0.14,
            filter: "blur(3px) saturate(0.8)",
          }}
        />

        <div
          style={{
            position: "absolute",
            top: 52,
            left: 96,
            right: 96,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <KineticWords
            text="Atomic Mesh Credits. Built to pay creators."
            fontSize={54}
            align="left"
            delay={4}
            highlight={{ Credits: THEME.amber, creators: THEME.sage }}
          />
          <SemanticPill label="1 MESH = 1,000,000 μCREDITS" tone="amber" delay={14} />
        </div>

        {/* Key Metrics Row */}
        <div
          style={{
            position: "absolute",
            top: 185,
            left: 96,
            right: 96,
            display: "flex",
            gap: 28,
          }}
        >
          {[
            { label: "DEFAULT MARGIN FLOOR", val: 1.45, dec: 2, suffix: "×", color: THEME.amber, sub: "Hard floor 1.05× (never at a loss)", d: 20 },
            { label: "CREATOR NET SHARE", val: 85, dec: 0, suffix: "%", color: THEME.sage, sub: "Default 15% platform commission", d: 34 },
            { label: "UNIT PRICE REFERENCE", val: 0.1, dec: 2, prefix: "$", suffix: "/MESH", color: THEME.steel, sub: "$1.00 = 10,000,000 μcredits", d: 48 },
          ].map((m) => (
            <div
              key={m.label}
              style={{
                flex: 1,
                padding: "28px 32px",
                borderRadius: 20,
                backgroundColor: THEME.bgSurface,
                border: `1px solid ${THEME.borderStrong}`,
                opacity: pop(m.d),
                transform: `translateY(${(1 - pop(m.d)) * 28}px)`,
              }}
            >
              <div style={{ fontFamily: THEME.fontMono, fontSize: 13.5, color: THEME.textMuted, marginBottom: 10 }}>
                {m.label}
              </div>
              <div style={{ fontFamily: THEME.fontMono, fontSize: 64, fontWeight: 600, color: m.color, lineHeight: 1 }}>
                <CountUpValue
                  to={m.val}
                  startFrame={m.d}
                  durationFrames={42}
                  prefix={m.prefix}
                  suffix={m.suffix}
                  decimals={m.dec}
                />
              </div>
              <div style={{ fontSize: 17, color: THEME.textSecondary, marginTop: 12 }}>{m.sub}</div>
            </div>
          ))}
        </div>

        {/* Atomic Hold Pipeline */}
        <div
          style={{
            position: "absolute",
            top: 432,
            left: 96,
            right: 96,
            padding: "28px 34px",
            borderRadius: 20,
            backgroundColor: THEME.bgRecessed,
            border: `1px solid ${THEME.borderStrong}`,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 18 }}>
            <span style={{ fontFamily: THEME.fontMono, fontSize: 16, fontWeight: 600, color: THEME.textPrimary }}>
              Reserve-Max → Capture-Actual → Refund-Unused
            </span>
            <span style={{ fontFamily: THEME.fontMono, fontSize: 14, color: THEME.sage }}>
              Atomic integer ledger (zero float drift)
            </span>
          </div>
          <div
            style={{
              height: 54,
              borderRadius: 12,
              backgroundColor: "rgba(255,255,255,0.06)",
              border: `1px solid ${THEME.borderHairline}`,
              overflow: "hidden",
              display: "flex",
            }}
          >
            <div
              style={{
                width: `${barActual * 100}%`,
                backgroundColor: THEME.amber,
                color: "#0b0c0e",
                fontFamily: THEME.fontMono,
                fontSize: 16,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                whiteSpace: "nowrap",
              }}
            >
              {barActual > 0.3 ? "CAPTURE ACTUAL COST" : ""}
            </div>
            <div
              style={{
                width: `${barRefund * 100}%`,
                backgroundColor: THEME.sageBg,
                borderLeft: `2px solid ${THEME.sage}`,
                color: THEME.sage,
                fontFamily: THEME.fontMono,
                fontSize: 16,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                whiteSpace: "nowrap",
              }}
            >
              {barRefund > 0.2 ? "↺ REFUNDED INSTANTLY" : ""}
            </div>
          </div>
        </div>

        {/* Multi-Creator Settlement Split */}
        <div
          style={{
            position: "absolute",
            top: 615,
            left: 96,
            right: 96,
            padding: "28px 34px",
            borderRadius: 20,
            backgroundColor: THEME.bgSurface,
            border: `1px solid ${THEME.sageBorder}`,
            opacity: splitEnter,
            transform: `translateY(${(1 - splitEnter) * 32}px)`,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
            <span style={{ fontSize: 24, fontWeight: 600, color: THEME.textPrimary }}>
              Multi-Creator Settlement · Agent A calls Paid Agent B
            </span>
            <span style={{ fontFamily: THEME.fontMono, fontSize: 15, color: THEME.sage }}>
              Both Creator A &amp; Creator B paid atomically
            </span>
          </div>
          <div style={{ display: "flex", height: 48, borderRadius: 12, overflow: "hidden", gap: 4 }}>
            <div
              style={{
                width: `${creatorBar}%`,
                backgroundColor: THEME.sage,
                color: "#07120b",
                fontFamily: THEME.fontMono,
                fontSize: 17,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: "10px 0 0 10px",
              }}
            >
              {creatorBar > 35 ? `${Math.round(creatorBar)}% Creator Net` : ""}
            </div>
            <div
              style={{
                width: `${platBar}%`,
                backgroundColor: THEME.steel,
                color: "#071018",
                fontFamily: THEME.fontMono,
                fontSize: 15,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: "0 10px 10px 0",
              }}
            >
              {platBar > 10 ? `${Math.round(platBar)}%` : ""}
            </div>
          </div>
        </div>
      </Stage>
    </SceneCrossfade>
  );
};
