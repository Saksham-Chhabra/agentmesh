import React from "react";
import { Easing, Img, OffthreadVideo, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Stage } from "../components/Stage";
import { BrowserFrame } from "../components/BrowserFrame";
import { KineticWords, SceneCrossfade, SemanticPill } from "../components/MotionPrimitives";
import { SPRING_SMOOTH, THEME } from "../theme";

export interface SceneMediaProps {
  hasClips?: boolean;
}

export const Scene02Solution: React.FC<SceneMediaProps> = ({ hasClips = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const frameEnter = spring({ frame: frame - 18, fps, config: SPRING_SMOOTH });
  const panY = interpolate(frame, [60, 310], [0, -28], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const zoom = interpolate(frame, [0, 330], [1.0, 1.045], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const tiltY = interpolate(frame, [0, 160, 330], [-7, 2.5, -1.5], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const tiltX = interpolate(frame, [0, 160, 330], [5, 1.5, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <SceneCrossfade durationFrames={330} fadeInFrames={12} fadeOutFrames={12}>
      <Stage accent="steel">
        {/* Header strip */}
        <div
          style={{
            position: "absolute",
            top: 44,
            left: 88,
            right: 88,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div>
            <KineticWords
              text="Publish once. Run anywhere."
              fontSize={52}
              delay={6}
              align="left"
              highlight={{ anywhere: THEME.sage }}
            />
          </div>
          <div style={{ display: "flex", gap: 12 }}>
            <SemanticPill label="WWAW MVP 0.3" tone="steel" delay={26} />
            <SemanticPill label="NEURO SAN" tone="sage" delay={34} />
            <SemanticPill label="MCP" tone="amber" delay={42} />
          </div>
        </div>

        {/* Hero live browser capture of AgentMesh */}
        <div
          style={{
            position: "absolute",
            top: 156,
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "center",
          }}
        >
          <BrowserFrame
            url="https://agentmesh.local  ·  localhost:5173"
            badgeText="200 OK · CORS *"
            badgeColor={THEME.sage}
            width={1540}
            height={780}
            tiltX={tiltX}
            tiltY={tiltY}
            scale={0.88 + 0.12 * frameEnter}
            translateY={(1 - frameEnter) * 90}
            opacity={frameEnter}
          >
            <div style={{ width: "100%", height: "100%", transform: `scale(${zoom}) translateY(${panY}px)`, transformOrigin: "top center" }}>
              {hasClips ? (
                <OffthreadVideo
                  src={staticFile("clips/agentmesh-landing.mp4")}
                  style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
                />
              ) : (
                <Img
                  src={staticFile("captures/agentmesh-hero-graph.png")}
                  style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
                />
              )}
            </div>
          </BrowserFrame>
        </div>

        {/* Floating callout chip bottom-right outside browser CTAs */}
        <div
          style={{
            position: "absolute",
            right: 92,
            bottom: 112,
            opacity: interpolate(frame, [130, 152], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
            transform: `translateY(${interpolate(frame, [130, 152], [20, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}px)`,
            padding: "14px 20px",
            borderRadius: 14,
            backgroundColor: "rgba(12, 14, 17, 0.92)",
            backdropFilter: "blur(18px)",
            border: `1px solid ${THEME.steelBorder}`,
            boxShadow: "0 18px 50px rgba(0,0,0,0.65)",
          }}
        >
          <div style={{ fontFamily: THEME.fontMono, fontSize: 13, color: THEME.steel, marginBottom: 3 }}>
            GET /.well-known/agent-manifest.json
          </div>
          <div style={{ fontSize: 18, fontWeight: 600, color: THEME.textPrimary }}>
            Portable JSON agent networks
          </div>
        </div>
      </Stage>
    </SceneCrossfade>
  );
};
