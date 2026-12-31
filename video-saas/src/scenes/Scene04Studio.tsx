import React from "react";
import { Easing, interpolate, spring, staticFile, Img, useCurrentFrame, useVideoConfig } from "remotion";
import { Stage } from "../components/Stage";
import { BrowserFrame } from "../components/BrowserFrame";
import { KineticWords, SceneCrossfade, SemanticPill, VectorCursor } from "../components/MotionPrimitives";
import { SPRING_POP, SPRING_SMOOTH, THEME } from "../theme";

export const Scene04Studio: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({ frame: frame - 8, fps, config: SPRING_SMOOTH });
  const nodePop = (d: number) => spring({ frame: frame - d, fps, config: SPRING_POP });
  const edgeDraw = (start: number, dur = 26) =>
    interpolate(frame, [start, start + dur], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.cubic),
    });

  // Animated cursor dragging wire from front_man -> peer:saffron_ember
  const cursorX = interpolate(frame, [100, 165, 220, 290], [340, 340, 820, 740], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const cursorY = interpolate(frame, [100, 165, 220, 290], [210, 260, 420, 430], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const clicking = frame > 158 && frame < 176;

  // Code pane morphs from HOCON to manifest JSON at frame 245
  const showManifest = frame >= 245;

  const nodes = [
    { id: "front_man", label: "front_man", sub: "Orchestrator", x: 110, y: 205, tone: THEME.sage, delay: 20 },
    { id: "menu", label: "menu_guide", sub: "Allergens & wine", x: 460, y: 72, tone: THEME.steel, delay: 48 },
    { id: "reserve", label: "reservation_desk", sub: "Tables & zones", x: 460, y: 235, tone: THEME.steel, delay: 62 },
    { id: "review", label: "review_analyst", sub: "Noise & vibe", x: 460, y: 398, tone: THEME.steel, delay: 76 },
    { id: "peer", label: "peer:saffron_ember", sub: "Cross-origin WWAW", x: 765, y: 340, tone: THEME.amber, delay: 145 },
  ];

  const manifestJson = `{
  "wwaw_version": "0.3",
  "origin": "http://localhost:6101",
  "networks": [{
    "name": "saffron-concierge",
    "visibility": "discoverable",
    "url": "/networks/saffron.json",
    "links_url": "/networks/links.json"
  }]
}
// 200 OK · Access-Control-Allow-Origin: *`;

  const hoconSnippet = `llm_config {
  model_name: "deepseek-flash"
}
tools: [
  {
    name: "front_man"
    tools: [
      "menu_guide",
      "reservation_desk",
      "review_analyst",
      "peer:saffron_ember"
    ]
  }
]`;

  return (
    <SceneCrossfade durationFrames={420} fadeInFrames={12} fadeOutFrames={12}>
      <Stage accent="sage">
        {/* Header */}
        <div
          style={{
            position: "absolute",
            top: 46,
            left: 88,
            right: 88,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <KineticWords
            text="Compose visually. Publish as portable JSON."
            fontSize={48}
            align="left"
            delay={4}
            highlight={{ JSON: THEME.steel }}
          />
          <SemanticPill label="AGENTMESH STUDIO" tone="sage" delay={14} />
        </div>

        {/* Main Studio Browser Frame */}
        <div
          style={{
            position: "absolute",
            top: 142,
            left: 88,
            right: 88,
            bottom: 112,
            display: "flex",
            gap: 24,
            opacity: enter,
            transform: `translateY(${(1 - enter) * 50}px)`,
          }}
        >
          <BrowserFrame
            url="agentmesh.local/studio  ·  saffron-concierge"
            badgeText={showManifest ? "PUBLISHED v1.0.0" : "DRAFT"}
            badgeColor={showManifest ? THEME.sage : THEME.amber}
            width={1140}
            height={740}
          >
            {/* Subtle real AgentMesh trace screenshot behind canvas */}
            <Img
              src={staticFile("captures/agentmesh-hero-trace.png")}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                opacity: 0.12,
                filter: "blur(2px)",
              }}
            />
            <div
              style={{
                position: "relative",
                width: "100%",
                height: "100%",
                backgroundImage: "radial-gradient(rgba(255,255,255,0.08) 1px, transparent 1px)",
                backgroundSize: "24px 24px",
              }}
            >
              {/* Connecting edges */}
              <svg width="1140" height="696" viewBox="0 0 1140 696" style={{ position: "absolute", inset: 0 }}>
                <path
                  d="M 320 250 C 390 250, 390 115, 460 115"
                  fill="none"
                  stroke={THEME.steel}
                  strokeWidth={2.5}
                  strokeDasharray={320}
                  strokeDashoffset={320 * (1 - edgeDraw(38))}
                />
                <path
                  d="M 320 265 L 460 280"
                  fill="none"
                  stroke={THEME.steel}
                  strokeWidth={2.5}
                  strokeDasharray={220}
                  strokeDashoffset={220 * (1 - edgeDraw(52))}
                />
                <path
                  d="M 320 280 C 390 280, 390 442, 460 442"
                  fill="none"
                  stroke={THEME.steel}
                  strokeWidth={2.5}
                  strokeDasharray={320}
                  strokeDashoffset={320 * (1 - edgeDraw(66))}
                />
                {/* Cross-origin peer dashed amber wire */}
                <path
                  d="M 670 295 C 720 295, 720 385, 765 385"
                  fill="none"
                  stroke={THEME.amber}
                  strokeWidth={3}
                  strokeDasharray="8 6"
                  opacity={edgeDraw(168, 30)}
                />
              </svg>

              {/* Agent Nodes */}
              {nodes.map((n) => {
                const p = nodePop(n.delay);
                return (
                  <div
                    key={n.id}
                    style={{
                      position: "absolute",
                      left: n.x,
                      top: n.y,
                      width: n.id === "peer" ? 280 : 220,
                      padding: "16px 18px",
                      borderRadius: 14,
                      backgroundColor: "#14171d",
                      border: `1px solid ${n.tone}55`,
                      boxShadow: `0 12px 32px rgba(0,0,0,0.55), inset 0 1px 0 ${n.tone}44`,
                      opacity: p,
                      transform: `scale(${0.86 + 0.14 * p})`,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <span style={{ width: 9, height: 9, borderRadius: 99, backgroundColor: n.tone }} />
                      <span style={{ fontFamily: THEME.fontMono, fontSize: 16, fontWeight: 600, color: THEME.textPrimary }}>
                        {n.label}
                      </span>
                    </div>
                    <div style={{ fontSize: 13.5, color: THEME.textMuted }}>{n.sub}</div>
                  </div>
                );
              })}

              {/* Schema Builder badge strip at bottom */}
              <div
                style={{
                  position: "absolute",
                  left: 36,
                  bottom: 34,
                  right: 36,
                  padding: "14px 20px",
                  borderRadius: 12,
                  backgroundColor: "rgba(18, 20, 24, 0.92)",
                  border: `1px solid ${THEME.borderStrong}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  opacity: interpolate(frame, [205, 228], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
                }}
              >
                <span style={{ fontFamily: THEME.fontMono, fontSize: 14.5, color: THEME.textSecondary }}>
                  Schema Builder · Input &amp; Output JSON Schema validated
                </span>
                <span style={{ fontFamily: THEME.fontMono, fontSize: 13.5, color: THEME.sage }}>
                  ✓ Immutable Snapshot
                </span>
              </div>

              <VectorCursor x={cursorX} y={cursorY} clicking={clicking} opacity={frame > 95 && frame < 320 ? 1 : 0} />
            </div>
          </BrowserFrame>

          {/* Right Live Compiler Pane (HOCON -> Manifest JSON) */}
          <div
            style={{
              flex: 1,
              borderRadius: 18,
              backgroundColor: THEME.bgRecessed,
              border: `1px solid ${showManifest ? THEME.sageBorder : THEME.borderStrong}`,
              padding: 26,
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 20px 60px rgba(0,0,0,0.55)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
              <span style={{ fontFamily: THEME.fontMono, fontSize: 14, color: showManifest ? THEME.sage : THEME.steel }}>
                {showManifest ? "/.well-known/agent-manifest.json" : "network.hocon"}
              </span>
              <span
                style={{
                  fontFamily: THEME.fontMono,
                  fontSize: 11.5,
                  padding: "4px 10px",
                  borderRadius: 99,
                  color: showManifest ? THEME.sage : THEME.textSecondary,
                  backgroundColor: showManifest ? THEME.sageBg : "rgba(255,255,255,0.06)",
                }}
              >
                {showManifest ? "200 OK · CORS *" : "COMPILING"}
              </span>
            </div>
            <pre
              style={{
                margin: 0,
                fontFamily: THEME.fontMono,
                fontSize: 17.5,
                lineHeight: 1.65,
                color: showManifest ? "#c8f0d8" : "#d8dee9",
                whiteSpace: "pre-wrap",
                flex: 1,
              }}
            >
              {showManifest ? manifestJson : hoconSnippet}
            </pre>
            <div
              style={{
                paddingTop: 18,
                borderTop: `1px solid ${THEME.borderHairline}`,
                fontFamily: THEME.fontMono,
                fontSize: 13.5,
                color: THEME.textMuted,
              }}
            >
              Neuro SAN HOCON → Zod-validated JSON
            </div>
          </div>
        </div>
      </Stage>
    </SceneCrossfade>
  );
};
