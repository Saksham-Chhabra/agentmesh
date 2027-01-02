import React from "react";
import { Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Stage } from "../components/Stage";
import { KineticWords, MeshMark, SceneCrossfade, SemanticPill } from "../components/MotionPrimitives";
import { SPRING_POP, THEME } from "../theme";

export const Scene10End: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const logoPop = spring({ frame: frame - 8, fps, config: SPRING_POP });
  const cmdPop = spring({ frame: frame - 58, fps, config: SPRING_POP });
  const bgOpacity = interpolate(frame, [0, 35], [0, 0.16], { extrapolateRight: "clamp" });

  return (
    <SceneCrossfade durationFrames={210} fadeInFrames={14} fadeOutFrames={18}>
      <Stage accent="steel">
        {/* Subtle depth mosaic of all 3 live apps */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            gap: 24,
            padding: 40,
            opacity: bgOpacity,
            filter: "blur(4px) saturate(0.75)",
            transform: "scale(1.06)",
          }}
        >
          <Img src={staticFile("captures/hotel-home.png")} style={{ flex: 1, objectFit: "cover", borderRadius: 20 }} />
          <Img src={staticFile("captures/agentmesh-hero-graph.png")} style={{ flex: 1.2, objectFit: "cover", borderRadius: 20 }} />
          <Img src={staticFile("captures/dinebook-home.png")} style={{ flex: 1, objectFit: "cover", borderRadius: 20 }} />
        </div>

        {/* Center Hero Lockup */}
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
            <MeshMark size={98} />
          </div>

          <KineticWords
            text="AgentMesh"
            fontSize={96}
            weight={700}
            delay={16}
          />

          <div
            style={{
              fontSize: 34,
              color: THEME.textSecondary,
              letterSpacing: "-0.02em",
              opacity: interpolate(frame, [34, 54], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
            }}
          >
            Publish once. Run anywhere.
          </div>

          {/* Exact quick-start command from README */}
          <div
            style={{
              marginTop: 12,
              padding: "18px 36px",
              borderRadius: 16,
              backgroundColor: "rgba(12, 14, 17, 0.94)",
              border: `1px solid ${THEME.sageBorder}`,
              boxShadow: "0 20px 60px rgba(0,0,0,0.65)",
              fontFamily: THEME.fontMono,
              fontSize: 32,
              fontWeight: 600,
              color: THEME.sage,
              transform: `scale(${0.92 + 0.08 * cmdPop})`,
              opacity: cmdPop,
            }}
          >
            <span style={{ color: THEME.textMuted }}>$ </span>
            npm start
          </div>

          <div style={{ display: "flex", gap: 14, marginTop: 10 }}>
            <SemanticPill label="WWAW MVP 0.3" tone="steel" delay={72} />
            <SemanticPill label="NEURO SAN" tone="sage" delay={80} />
            <SemanticPill label="MCP" tone="amber" delay={88} />
          </div>

          <div
            style={{
              marginTop: 8,
              padding: "10px 26px",
              borderRadius: 99,
              backgroundColor: "rgba(141, 179, 209, 0.08)",
              border: `1px solid ${THEME.steelBorder}`,
              fontFamily: THEME.fontMono,
              fontSize: 22,
              fontWeight: 500,
              color: THEME.steel,
              letterSpacing: "0.01em",
              opacity: interpolate(frame, [88, 108], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
              transform: `translateY(${interpolate(frame, [88, 108], [14, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}px)`,
            }}
          >
            https://agentmesh.arnavadvik2003.workers.dev
          </div>
        </div>
      </Stage>
    </SceneCrossfade>
  );
};

