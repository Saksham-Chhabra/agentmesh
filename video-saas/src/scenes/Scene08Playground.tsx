import React from "react";
import { Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Stage } from "../components/Stage";
import { BrowserFrame } from "../components/BrowserFrame";
import { KineticWords, SceneCrossfade, SemanticPill } from "../components/MotionPrimitives";
import { SPRING_SMOOTH, THEME } from "../theme";

const TRACE_STEPS = [
  { agent: "front_man", action: "Classify dining intent & allergies", ms: "142 ms", tone: THEME.steel, delay: 75 },
  { agent: "peer__saffron_ember", action: "Cross-origin WWAW query (sly_data stripped)", ms: "418 ms", tone: THEME.amber, delay: 112 },
  { agent: "agent__menu_guide", action: "Filter gluten-free hearth plates", ms: "194 ms", tone: THEME.steel, delay: 148 },
  { agent: "mcp__create_reservation", action: "Confirmed TP-4821 (idempotent)", ms: "212 ms", tone: THEME.sage, delay: 184 },
];

export const Scene08Playground: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({ frame: frame - 8, fps, config: SPRING_SMOOTH });
  const modeHosted = frame >= 135;
  const traceZoom = interpolate(frame, [155, 220], [1, 1.035], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  return (
    <SceneCrossfade durationFrames={360} fadeInFrames={12} fadeOutFrames={12}>
      <Stage accent="steel">
        <div
          style={{
            position: "absolute",
            top: 44,
            left: 88,
            right: 88,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <KineticWords
            text="Every hop traced. Every credit transparent."
            fontSize={48}
            align="left"
            delay={4}
            highlight={{ traced: THEME.steel, transparent: THEME.sage }}
          />
          <SemanticPill label="/playground/<threadId>" tone="steel" delay={14} />
        </div>

        {/* Left: Real Playground Screenshot */}
        <div
          style={{
            position: "absolute",
            left: 88,
            top: 150,
            opacity: enter,
            transform: `translateY(${(1 - enter) * 48}px) scale(${traceZoom})`,
            transformOrigin: "left top",
          }}
        >
          <BrowserFrame
            url="agentmesh.local/playground/thr_91c2a4"
            badgeText={modeHosted ? "HOSTED RUNTIME" : "BROWSER LOCAL"}
            badgeColor={modeHosted ? THEME.amber : THEME.sage}
            width={1060}
            height={700}
          >
            <div style={{ width: "100%", height: "100%", overflow: "hidden", position: "relative" }}>
              <Img
                src={staticFile("captures/agentmesh-playground.png")}
                style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "left top" }}
              />
              {/* Clean live status cover over offline dev indicator dot */}
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  right: 0,
                  width: 112,
                  height: 36,
                  backgroundColor: "#0e1013",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  fontFamily: THEME.fontMono,
                  fontSize: 10.5,
                  color: modeHosted ? THEME.amber : THEME.sage,
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 99,
                    backgroundColor: modeHosted ? THEME.amber : THEME.sage,
                  }}
                />
                {modeHosted ? "Hosted live" : "Local ready"}
              </div>
            </div>
          </BrowserFrame>
        </div>

        {/* Right: Animated Execution Trace Overlay Card */}
        <div
          style={{
            position: "absolute",
            right: 88,
            top: 150,
            width: 630,
            display: "flex",
            flexDirection: "column",
            gap: 20,
          }}
        >
          {/* Runtime Switch Widget */}
          <div
            style={{
              padding: 18,
              borderRadius: 16,
              backgroundColor: THEME.bgSurface,
              border: `1px solid ${THEME.borderStrong}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <span style={{ fontFamily: THEME.fontMono, fontSize: 14, color: THEME.textSecondary }}>
              RUNTIME SWITCH
            </span>
            <div
              style={{
                display: "flex",
                padding: 4,
                borderRadius: 99,
                backgroundColor: THEME.bgCanvas,
                border: `1px solid ${THEME.borderHairline}`,
                fontFamily: THEME.fontMono,
                fontSize: 14,
              }}
            >
              <span
                style={{
                  padding: "7px 18px",
                  borderRadius: 99,
                  backgroundColor: !modeHosted ? THEME.sageBg : "transparent",
                  color: !modeHosted ? THEME.sage : THEME.textMuted,
                  border: !modeHosted ? `1px solid ${THEME.sageBorder}` : "1px solid transparent",
                }}
              >
                Browser (0 MESH)
              </span>
              <span
                style={{
                  padding: "7px 18px",
                  borderRadius: 99,
                  backgroundColor: modeHosted ? THEME.amberBg : "transparent",
                  color: modeHosted ? THEME.amber : THEME.textMuted,
                  border: modeHosted ? `1px solid ${THEME.amberBorder}` : "1px solid transparent",
                }}
              >
                Hosted (API)
              </span>
            </div>
          </div>

          {/* Execution Trace Waterfall */}
          <div
            style={{
              padding: "24px 26px",
              borderRadius: 18,
              backgroundColor: THEME.bgRecessed,
              border: `1px solid ${THEME.borderStrong}`,
              boxShadow: "0 24px 60px rgba(0,0,0,0.55)",
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontFamily: THEME.fontMono, fontSize: 15, fontWeight: 600, color: THEME.textPrimary }}>
                Execution Trace
              </span>
              <span style={{ fontFamily: THEME.fontMono, fontSize: 13, color: THEME.sage }}>
                ✓ SSRF &amp; cycle guards pass
              </span>
            </div>

            {TRACE_STEPS.map((st, idx) => {
              const p = spring({ frame: frame - st.delay, fps, config: SPRING_SMOOTH });
              return (
                <div
                  key={st.agent}
                  style={{
                    padding: "14px 16px",
                    borderRadius: 12,
                    backgroundColor: THEME.bgSurface,
                    borderLeft: `3px solid ${st.tone}`,
                    borderTop: `1px solid ${THEME.borderHairline}`,
                    borderRight: `1px solid ${THEME.borderHairline}`,
                    borderBottom: `1px solid ${THEME.borderHairline}`,
                    opacity: p,
                    transform: `translateX(${(1 - p) * 28}px)`,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                    <span style={{ fontFamily: THEME.fontMono, fontSize: 15, fontWeight: 600, color: st.tone }}>
                      {idx + 1}. {st.agent}
                    </span>
                    <span style={{ fontFamily: THEME.fontMono, fontSize: 13.5, color: THEME.textMuted, fontVariantNumeric: "tabular-nums" }}>
                      {st.ms}
                    </span>
                  </div>
                  <div style={{ fontSize: 15.5, color: THEME.textSecondary }}>{st.action}</div>
                </div>
              );
            })}

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                paddingTop: 14,
                borderTop: `1px solid ${THEME.borderHairline}`,
                fontFamily: THEME.fontMono,
                fontSize: 14.5,
                opacity: interpolate(frame, [225, 250], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
              }}
            >
              <span style={{ color: THEME.textMuted }}>Guards: PEER_CYCLE · PEER_FORBIDDEN</span>
              <span style={{ color: THEME.amber, fontWeight: 600 }}>URL-synced history</span>
            </div>
          </div>
        </div>
      </Stage>
    </SceneCrossfade>
  );
};
