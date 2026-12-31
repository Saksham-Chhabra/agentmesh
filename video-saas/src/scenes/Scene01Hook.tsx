import React from "react";
import { Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Lock } from "lucide-react";
import { Stage } from "../components/Stage";
import { BrowserFrame } from "../components/BrowserFrame";
import { KineticWords, MeshMark, SceneCrossfade, SemanticPill } from "../components/MotionPrimitives";
import { SPRING_POP, SPRING_SMOOTH, THEME } from "../theme";

export const Scene01Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Phase 1 (0–150): 3 isolated walled-garden windows with dashed crimson barriers
  // Phase 2 (150–230): Walls shatter / collapse into convergence
  // Phase 3 (230–300): AgentMesh mark snaps alive with headline payoff
  const cardsIn = (delay: number) =>
    spring({ frame: frame - delay, fps, config: SPRING_SMOOTH });

  const converge = interpolate(frame, [165, 225], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });

  const wallOpacity = interpolate(frame, [30, 52, 160, 185], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const logoPop = spring({ frame: frame - 210, fps, config: SPRING_POP });
  const phase1Opacity = interpolate(frame, [195, 220], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const float = Math.sin(frame / 28) * 6;

  return (
    <SceneCrossfade durationFrames={300} fadeInFrames={12} fadeOutFrames={14}>
      <Stage accent={frame < 195 ? "crimson" : "steel"}>
        {/* Top headline */}
        <div
          style={{
            position: "absolute",
            top: 90,
            left: 0,
            right: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 18,
            opacity: phase1Opacity,
          }}
        >
          <SemanticPill label="THE WALLED GARDEN PROBLEM" tone="crimson" delay={6} />
          <KineticWords
            text="AI agents are trapped in silos."
            fontSize={74}
            delay={12}
            highlight={{ silos: THEME.crimson }}
          />
        </div>

        {/* 3 Isolated Site Windows */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            paddingTop: 120,
            opacity: phase1Opacity,
          }}
        >
          {/* Left: Palm Courtyard Hotel */}
          <div
            style={{
              position: "absolute",
              transform: `translate3d(${interpolate(converge, [0, 1], [-510, 0])}px, ${(1 - cardsIn(10)) * 70 + float}px, 0) scale(${interpolate(converge, [0, 1], [1, 0.35])})`,
              opacity: cardsIn(10),
            }}
          >
            <BrowserFrame
              url="palmcourtyard.local"
              badgeText="ISOLATED"
              badgeColor={THEME.crimson}
              accentColor={THEME.crimsonBorder}
              width={470}
              height={320}
              tiltY={12 * (1 - converge)}
              darkChrome={false}
            >
              <Img
                src={staticFile("images/veranda-house.jpg")}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "linear-gradient(180deg, transparent 40%, rgba(28,38,35,0.85) 100%)",
                  display: "flex",
                  alignItems: "flex-end",
                  padding: 20,
                  color: "#f6f3ed",
                  fontFamily: THEME.fontSerifHotel,
                  fontSize: 28,
                  fontWeight: 600,
                }}
              >
                Palm Courtyard Hotel
              </div>
            </BrowserFrame>
          </div>

          {/* Center: Generic AI App */}
          <div
            style={{
              position: "absolute",
              transform: `translate3d(0px, ${(1 - cardsIn(18)) * 70 - float * 0.7}px, 0) scale(${interpolate(converge, [0, 1], [1, 0.35])})`,
              opacity: cardsIn(18),
              zIndex: 4,
            }}
          >
            <BrowserFrame
              url="closed-chatbot.app"
              badgeText="NO API"
              badgeColor={THEME.crimson}
              accentColor={THEME.crimsonBorder}
              width={460}
              height={330}
            >
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  background: "linear-gradient(145deg, #14171c 0%, #0b0c0e 100%)",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  alignItems: "center",
                  gap: 16,
                  padding: 28,
                }}
              >
                <div
                  style={{
                    width: 66,
                    height: 66,
                    borderRadius: 18,
                    background: THEME.crimsonBg,
                    border: `1px solid ${THEME.crimsonBorder}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Lock color={THEME.crimson} size={32} />
                </div>
                <div style={{ fontSize: 24, fontWeight: 600, color: THEME.textPrimary }}>Locked Assistant</div>
                <div
                  style={{
                    fontFamily: THEME.fontMono,
                    fontSize: 13.5,
                    color: THEME.crimson,
                    textAlign: "center",
                    lineHeight: 1.5,
                  }}
                >
                  403 · No cross-site discovery
                  <br />
                  No creator monetization
                </div>
              </div>
            </BrowserFrame>
          </div>

          {/* Right: DineBook */}
          <div
            style={{
              position: "absolute",
              transform: `translate3d(${interpolate(converge, [0, 1], [510, 0])}px, ${(1 - cardsIn(26)) * 70 + float * 0.8}px, 0) scale(${interpolate(converge, [0, 1], [1, 0.35])})`,
              opacity: cardsIn(26),
            }}
          >
            <BrowserFrame
              url="dinebook.local"
              badgeText="ISOLATED"
              badgeColor={THEME.crimson}
              accentColor={THEME.crimsonBorder}
              width={470}
              height={320}
              tiltY={-12 * (1 - converge)}
            >
              <Img
                src={staticFile("images/saffron-ember.jpg")}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "linear-gradient(180deg, transparent 40%, rgba(17,14,12,0.92) 100%)",
                  display: "flex",
                  alignItems: "flex-end",
                  padding: 20,
                  color: "#f5efe6",
                  fontFamily: THEME.fontSerifDine,
                  fontSize: 30,
                  fontWeight: 600,
                }}
              >
                DineBook · Saffron & Ember
              </div>
            </BrowserFrame>
          </div>

          {/* Vertical dashed crimson barriers between silos */}
          <svg
            width="1920"
            height="560"
            viewBox="0 0 1920 560"
            style={{ position: "absolute", pointerEvents: "none", opacity: wallOpacity, zIndex: 10 }}
          >
            {[705, 1215].map((x) => (
              <g key={x}>
                <line
                  x1={x}
                  y1={90}
                  x2={x}
                  y2={470}
                  stroke={THEME.crimson}
                  strokeWidth={2.5}
                  strokeDasharray="10 10"
                  opacity={0.75}
                />
                <circle cx={x} cy={280} r={22} fill="#181214" stroke={THEME.crimson} strokeWidth={2} />
                <line x1={x - 7} y1={273} x2={x + 7} y2={287} stroke={THEME.crimson} strokeWidth={2.5} strokeLinecap="round" />
                <line x1={x + 7} y1={273} x2={x - 7} y2={287} stroke={THEME.crimson} strokeWidth={2.5} strokeLinecap="round" />
              </g>
            ))}
          </svg>
        </div>

        {/* Convergence reveal: AgentMesh Logo */}
        {frame >= 200 && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 28,
            }}
          >
            <div style={{ transform: `scale(${logoPop})`, opacity: logoPop }}>
              <MeshMark size={104} />
            </div>
            <KineticWords
              text="AgentMesh"
              fontSize={98}
              delay={216}
              weight={700}
              color={THEME.textPrimary}
            />
            <div
              style={{
                fontFamily: THEME.fontMono,
                fontSize: 21,
                color: THEME.steel,
                opacity: interpolate(frame, [232, 250], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
                letterSpacing: "0.02em",
              }}
            >
              OPEN MULTI-AGENT INFRASTRUCTURE
            </div>
          </div>
        )}
      </Stage>
    </SceneCrossfade>
  );
};

