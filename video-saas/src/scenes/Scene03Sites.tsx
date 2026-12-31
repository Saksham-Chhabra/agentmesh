import React from "react";
import { Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Stage } from "../components/Stage";
import { BrowserFrame } from "../components/BrowserFrame";
import { KineticWords, SceneCrossfade, SemanticPill } from "../components/MotionPrimitives";
import { SPRING_SMOOTH, THEME } from "../theme";

export const Scene03Sites: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const sCenter = spring({ frame: frame - 8, fps, config: SPRING_SMOOTH });
  const sLeft = spring({ frame: frame - 36, fps, config: SPRING_SMOOTH });
  const sRight = spring({ frame: frame - 64, fps, config: SPRING_SMOOTH });
  const arcDraw = interpolate(frame, [95, 165], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  // Spotlight gentle breathing shifts focus across the 3 apps
  const leftScale = interpolate(frame, [105, 135, 180, 210], [0.92, 0.99, 0.99, 0.93], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const rightScale = interpolate(frame, [195, 225, 275, 305], [0.92, 0.99, 0.99, 0.93], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <SceneCrossfade durationFrames={360} fadeInFrames={12} fadeOutFrames={12}>
      <Stage accent="steel">
        <div
          style={{
            position: "absolute",
            top: 48,
            left: 0,
            right: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 14,
          }}
        >
          <SemanticPill label="LIVE DEMO ECOSYSTEM · 3 REAL WEBSITES" tone="steel" delay={4} />
          <KineticWords
            text="Three independent brands. One open mesh."
            fontSize={56}
            delay={10}
            highlight={{ mesh: THEME.sage }}
          />
        </div>

        {/* Animated SVG connection mesh behind the 3 windows */}
        <svg
          width="1920"
          height="1080"
          viewBox="0 0 1920 1080"
          style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
        >
          <path
            d="M 430 620 Q 960 280 1490 620"
            fill="none"
            stroke={THEME.steel}
            strokeWidth={3}
            strokeDasharray="1200"
            strokeDashoffset={1200 * (1 - arcDraw)}
            opacity={0.75}
          />
          <path
            d="M 460 660 L 960 440 L 1460 660"
            fill="none"
            stroke={THEME.sage}
            strokeWidth={2.5}
            strokeDasharray="1200"
            strokeDashoffset={1200 * (1 - arcDraw)}
            opacity={0.6}
          />
        </svg>

        {/* Center-top: AgentMesh Main Site */}
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: 215,
            transform: `translate(-50%, ${(1 - sCenter) * 45}px) scale(${0.92 + 0.08 * sCenter})`,
            opacity: sCenter,
            zIndex: 1,
          }}
        >
          <BrowserFrame
            url="agentmesh  ·  :5173"
            badgeText="CONTROL PLANE"
            badgeColor={THEME.steel}
            accentColor={THEME.steelBorder}
            width={760}
            height={440}
          >
            <Img
              src={staticFile("captures/agentmesh-hero-graph.png")}
              style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
            />
          </BrowserFrame>
        </div>

        {/* Left-foreground: Palm Courtyard Hotel (warm stone-ivory light!) */}
        <div
          style={{
            position: "absolute",
            left: 74,
            top: 430,
            transform: `translateY(${(1 - sLeft) * 80}px) scale(${leftScale})`,
            opacity: sLeft,
            zIndex: 3,
          }}
        >
          <BrowserFrame
            url="palm-courtyard  ·  :5183"
            badgeText="WWAW PEER"
            badgeColor={THEME.hotelGreen}
            accentColor="rgba(139,111,71,0.55)"
            width={620}
            height={420}
            tiltY={10}
            darkChrome={false}
          >
            <Img
              src={staticFile("captures/hotel-home.png")}
              style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
            />
          </BrowserFrame>
          <div
            style={{
              marginTop: 14,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 6px",
            }}
          >
            <span style={{ fontFamily: THEME.fontSerifHotel, fontSize: 26, fontWeight: 600, color: "#f6f3ed" }}>
              Palm Courtyard Hotel
            </span>
            <span style={{ fontFamily: THEME.fontMono, fontSize: 13, color: THEME.steel }}>
              :6103/agent-manifest.json
            </span>
          </div>
        </div>

        {/* Right-foreground: DineBook / Saffron & Ember (dark espresso/saffron!) */}
        <div
          style={{
            position: "absolute",
            right: 74,
            top: 430,
            transform: `translateY(${(1 - sRight) * 80}px) scale(${rightScale})`,
            opacity: sRight,
            zIndex: 3,
          }}
        >
          <BrowserFrame
            url="dinebook  ·  :5181"
            badgeText="MCP + WWAW"
            badgeColor={THEME.dinebookAccent}
            accentColor="rgba(229,169,82,0.55)"
            width={620}
            height={420}
            tiltY={-10}
          >
            <Img
              src={staticFile("captures/dinebook-home.png")}
              style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
            />
          </BrowserFrame>
          <div
            style={{
              marginTop: 14,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 6px",
            }}
          >
            <span style={{ fontFamily: THEME.fontSerifDine, fontSize: 28, fontWeight: 600, color: THEME.dinebookAccent }}>
              DineBook · Saffron & Ember
            </span>
            <span style={{ fontFamily: THEME.fontMono, fontSize: 13, color: THEME.amber }}>
              :6101/mcp
            </span>
          </div>
        </div>
      </Stage>
    </SceneCrossfade>
  );
};
