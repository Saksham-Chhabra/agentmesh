import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import { BrowserFrame } from "./BrowserFrame";
import { beatEnvelope, EASE_IN_OUT, EASE_POP, FONT_FOOD, FONT_MONO, FONT_SANS, PALETTE, tween } from "./motion";
import { AnimatedCursor, CalloutPin, FeatureBanner } from "./Overlays";

/**
 * Act 2 (930 - 2520f @ 60fps = 0:15.5 - 0:42) — DINEBOOK (Coral / Amber / Magenta)
 */
export const Act2V2: React.FC = () => {
  const f = useCurrentFrame();

  const b5 = beatEnvelope(f, 955, 1305, 22, 22);
  const b6 = beatEnvelope(f, 1295, 1685, 22, 22);
  const b7 = beatEnvelope(f, 1675, 2010, 22, 22);
  const b8 = beatEnvelope(f, 2000, 2285, 22, 22);
  const b9 = beatEnvelope(f, 2275, 2525, 22, 22);

  return (
    <AbsoluteFill style={{ perspective: 1900 }}>
      {/* B5: DineBook live browse + floating /mcp endpoint badge */}
      {b5.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: b5.opacity, filter: b5.blur > 0.3 ? `blur(${b5.blur.toFixed(1)}px)` : undefined }}>
          {(() => {
            const p = tween(b5.local, 0, 44, 0, 1);
            const pop = tween(b5.local, 60, 26, 0, 1, EASE_POP);
            return (
              <div style={{ position: "relative", width: 1920, height: 1080, display: "flex", alignItems: "center", padding: "0 86px", gap: 56 }}>
                <div style={{ width: 580, zIndex: 4 }}>
                  <FeatureBanner
                    kicker="STEP 1 · DINEBOOK"
                    title="Expose one /mcp endpoint."
                    subtitle="Don’t rewrite your site. Keep your real database, menus, and prices."
                    accent={PALETTE.amber}
                    frame={b5.local}
                  />
                  <div
                    style={{
                      marginTop: 32,
                      padding: "22px 26px",
                      borderRadius: 18,
                      background: "rgba(18, 11, 8, 0.9)",
                      border: `2px solid ${PALETTE.coral}`,
                      boxShadow: "0 20px 56px rgba(255,94,58,0.3)",
                      fontFamily: FONT_MONO,
                      fontSize: 22,
                      color: PALETTE.amber,
                      transform: `scale(${0.86 + 0.14 * pop})`,
                      opacity: Math.min(1, pop * 1.4),
                    }}
                  >
                    POST localhost:6101/mcp
                    <div style={{ fontSize: 15, color: "#f8fafc", opacity: 0.72, marginTop: 8 }}>
                      JSON-RPC 2.0 · tools/list &amp; tools/call
                    </div>
                  </div>
                </div>
                <Sequence from={955} durationInFrames={350} layout="none">
                  <BrowserFrame
                    url="localhost:5181 · DineBook (2.2×)"
                    accent={PALETTE.coral}
                    video="dinebook-browse.mp4"
                    playbackRate={2.0}
                    trimBefore={90}
                    width={1090}
                    height={700}
                    transform={`perspective(1700px) rotateY(${-12 + p * 4}deg) rotateX(3deg) translateX(${(1 - p) * 140}px)`}
                  />
                </Sequence>
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* B6: Multi-angle Studio Auto-Discover Tools (animated cursor + real tool allowlist!) */}
      {b6.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: b6.opacity, filter: b6.blur > 0.3 ? `blur(${b6.blur.toFixed(1)}px)` : undefined }}>
          {(() => {
            const clickT = b6.local;
            const curP = tween(clickT, 18, 66, 0, 1, EASE_IN_OUT);
            const curX = 940 + curP * 545;
            const curY = 620 - Math.sin(curP * Math.PI) * 70 - curP * 168;
            const clicking = clickT > 86 && clickT < 100;
            const ripple = clickT >= 88 ? Math.min(1, (clickT - 88) / 40) : 0;
            const toolsShown = clickT > 94;
            const tilt = tween(clickT, 0, 60, 12, 3);
            const tools = [
              { name: "search_restaurants", ok: true, note: "8 live venues" },
              { name: "search_menu", ok: true, note: "Allergens & INR" },
              { name: "check_table_availability", ok: true, note: "Patio & hearth" },
              { name: "get_review_summary", ok: true, note: "Ratings & vibe" },
              { name: "create_reservation", ok: false, note: "WRITE OP · BLOCKED DEFAULT" },
            ];
            return (
              <div style={{ position: "relative", width: 1920, height: 1080, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 36 }}>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontFamily: FONT_MONO, fontSize: 17, color: PALETTE.amber, letterSpacing: "0.12em" }}>
                    AGENTMESH STUDIO · LIVE MCP DISCOVERY
                  </div>
                  <div style={{ fontFamily: FONT_SANS, fontSize: 70, fontWeight: 700, color: "#fff", letterSpacing: "-0.035em", marginTop: 8 }}>
                    One click loads live tools. Writes stay blocked.
                  </div>
                </div>

                {/* Tactile elevated Studio MCP card */}
                <div
                  style={{
                    position: "relative",
                    width: 1320,
                    padding: "36px 44px",
                    borderRadius: 26,
                    background: "rgba(15, 13, 20, 0.94)",
                    border: `1.5px solid rgba(255,179,71,0.45)`,
                    boxShadow: "0 44px 120px rgba(0,0,0,0.72), 0 0 90px rgba(255,94,58,0.22)",
                    transform: `perspective(1700px) rotateX(${tilt}deg) rotateY(-2deg)`,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 26 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                      <div style={{ padding: "12px 22px", borderRadius: 12, background: "#09080f", border: "1px solid rgba(255,255,255,0.16)", fontFamily: FONT_MONO, fontSize: 22, color: "#f8fafc" }}>
                        <span style={{ color: PALETTE.amber }}>mcp:restaurants</span> &nbsp;→&nbsp; http://localhost:6101/mcp
                      </div>
                    </div>
                    <div
                      style={{
                        padding: "12px 28px",
                        borderRadius: 12,
                        background: clicking ? "#e5892b" : "linear-gradient(90deg, #ff5e3a, #ffb347)",
                        color: "#120c09",
                        fontFamily: FONT_SANS,
                        fontSize: 22,
                        fontWeight: 700,
                        transform: `scale(${clicking ? 0.94 : 1})`,
                        boxShadow: "0 12px 32px rgba(255,94,58,0.4)",
                      }}
                    >
                      Discover tools
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                    {tools.map((t, idx) => {
                      const reveal = toolsShown ? tween(clickT, 106 + idx * 14, 24, 0, 1, EASE_POP) : 0;
                      return (
                        <div
                          key={t.name}
                          style={{
                            gridColumn: t.ok ? undefined : "1 / span 2",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            padding: "18px 24px",
                            borderRadius: 14,
                            background: t.ok ? "rgba(16,185,129,0.1)" : "rgba(255,94,58,0.1)",
                            border: t.ok ? "1.5px solid rgba(16,185,129,0.55)" : `1.5px dashed ${PALETTE.coral}`,
                            opacity: toolsShown ? reveal : 0.16,
                            transform: `translateY(${(1 - reveal) * 16}px)`,
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                            <div
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: 8,
                                background: t.ok ? PALETTE.emerald : "transparent",
                                border: t.ok ? "none" : `2px solid ${PALETTE.coral}`,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                color: "#051318",
                                fontWeight: 700,
                                fontSize: 16,
                              }}
                            >
                              {t.ok ? "✓" : "🔒"}
                            </div>
                            <span style={{ fontFamily: FONT_MONO, fontSize: 20, fontWeight: 600, color: t.ok ? "#f8fafc" : "#fed7aa", whiteSpace: "nowrap" }}>
                              {t.name}
                            </span>
                          </div>
                          <span style={{ fontFamily: FONT_MONO, fontSize: 14, color: t.ok ? "#6ee7b7" : PALETTE.amber, letterSpacing: "0.04em", whiteSpace: "nowrap" }}>
                            {t.note}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <AnimatedCursor x={curX} y={curY} clicking={clicking} rippleProgress={ripple} accent={PALETTE.amber} />
                {toolsShown && (
                  <CalloutPin label="allow_writes: false" sub="Zero API keys leaked to MCP" accent={PALETTE.emerald} x={1520} y={840} frame={clickT} delay={138} align="right" />
                )}
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* B7: Real DineBook directory + live data flow badge */}
      {b7.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: b7.opacity, filter: b7.blur > 0.3 ? `blur(${b7.blur.toFixed(1)}px)` : undefined }}>
          {(() => {
            const p = tween(b7.local, 0, 50, 0, 1);
            return (
              <div style={{ position: "relative", width: 1920, height: 1080, display: "flex", alignItems: "center", padding: "0 86px", gap: 48 }}>
                <BrowserFrame
                  url="localhost:5181/restaurants"
                  accent={PALETTE.amber}
                  image="dinebook-directory.png"
                  width={1120}
                  height={700}
                  innerScale={1.0 + p * 0.08}
                  innerOrigin="50% 60%"
                  transform={`perspective(1700px) rotateY(${10 - p * 4}deg) rotateX(2deg)`}
                />
                <FeatureBanner
                  kicker="LIVE DATABASE"
                  title="Zero static prompts."
                  subtitle="Every AI reply queries real Bengaluru venues, dietary notes, and INR prices."
                  accent={PALETTE.coral}
                  frame={b7.local}
                  style={{ width: 560 }}
                />
                <CalloutPin label="AI Partner badge" sub="Live MCP-ready venues" accent={PALETTE.amber} x={315} y={480} frame={b7.local} delay={36} />
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* B8: Real Paid Agents list zoomed onto Rest v1.0.1 + Discoverable toggle */}
      {b8.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: b8.opacity, filter: b8.blur > 0.3 ? `blur(${b8.blur.toFixed(1)}px)` : undefined }}>
          {(() => {
            const flip = b8.local > 90;
            const tPos = tween(b8.local, 84, 24, 0, 68, EASE_POP);
            return (
              <div style={{ position: "relative", width: 1920, height: 1080, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 34 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
                  <span style={{ fontFamily: FONT_MONO, fontSize: 32, color: flip ? "rgba(255,255,255,0.4)" : "#fff" }}>PRIVATE</span>
                  <div style={{ width: 138, height: 70, borderRadius: 999, padding: 8, background: flip ? "linear-gradient(90deg, #ff5e3a, #ffb347)" : "#27272a", boxShadow: flip ? "0 0 42px rgba(255,94,58,0.55)" : "none" }}>
                    <div style={{ width: 54, height: 54, borderRadius: 999, background: "#fff", transform: `translateX(${tPos}px)` }} />
                  </div>
                  <span style={{ fontFamily: FONT_FOOD, fontSize: 66, fontWeight: 700, color: flip ? PALETTE.amber : "#94a3b8" }}>
                    DISCOVERABLE
                  </span>
                </div>

                <BrowserFrame
                  url="localhost:5173/paid-agents"
                  accent={PALETTE.amber}
                  image="agentmesh-paid.png"
                  width={1260}
                  height={620}
                  innerScale={1.24}
                  innerOrigin="52% 40%"
                  transform={`perspective(1700px) rotateX(6deg) rotateY(-4deg)`}
                />
                <CalloutPin label="Rest v1.0.1 · Hosted paid" sub="0.0010 MESH / run · External tools" accent={PALETTE.amber} x={1060} y={715} frame={b8.local} delay={40} />
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* B9: 403 Prompt Protection Shield */}
      {b9.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: b9.opacity, filter: b9.blur > 0.3 ? `blur(${b9.blur.toFixed(1)}px)` : undefined }}>
          {(() => {
            const stamp = tween(b9.local, 8, 24, 1.5, 1, EASE_POP);
            return (
              <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 28 }}>
                <div
                  style={{
                    width: 1120,
                    padding: "44px 52px",
                    borderRadius: 24,
                    background: "rgba(18, 12, 10, 0.86)",
                    border: "1px solid rgba(255,255,255,0.16)",
                    filter: "blur(6px)",
                    opacity: 0.45,
                    fontFamily: FONT_MONO,
                    fontSize: 28,
                    color: "#e2e8f0",
                    lineHeight: 1.7,
                  }}
                >
                  <div>{`{ "front_agent": "coordinator",`}</div>
                  <div>{`  "instructions": "███████████████████████████",`}</div>
                  <div>{`  "tools": ["researcher", "mcp:restaurants"] }`}</div>
                </div>
                <div
                  style={{
                    position: "absolute",
                    top: "14%",
                    padding: "14px 54px",
                    borderRadius: 24,
                    border: `8px solid ${PALETTE.amber}`,
                    background: "rgba(16, 10, 8, 0.94)",
                    fontFamily: FONT_MONO,
                    fontSize: 138,
                    fontWeight: 700,
                    color: PALETTE.amber,
                    transform: `rotate(-5deg) scale(${stamp})`,
                    boxShadow: "0 24px 90px rgba(255,94,58,0.45)",
                  }}
                >
                  403
                </div>
                <div style={{ textAlign: "center", marginTop: 18 }}>
                  <div style={{ fontFamily: FONT_SANS, fontSize: 64, fontWeight: 700, color: "#fff", letterSpacing: "-0.03em" }}>
                    Prompts stay private.
                  </div>
                  <div style={{ fontFamily: FONT_SANS, fontSize: 26, color: "#fed7aa", marginTop: 6 }}>
                    Other websites can call your agent — nobody can copy it.
                  </div>
                </div>
              </div>
            );
          })()}
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
