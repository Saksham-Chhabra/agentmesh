import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion";
import { BrowserFrame } from "./BrowserFrame";
import { beatEnvelope, EASE_IN_OUT, EASE_POP, FONT_MONO, FONT_SANS, PALETTE, tween } from "./motion";
import { AnimatedCursor, CalloutPin, FeatureBanner } from "./Overlays";

/**
 * Act 4 (3930 - 5640f @ 60fps = 1:05.5 - 1:34) — THE LIVE MULTI-AGENT PAYOFF
 */
export const Act4V2: React.FC = () => {
  const f = useCurrentFrame();

  const b14 = beatEnvelope(f, 3955, 4345, 22, 22);
  const b15 = beatEnvelope(f, 4335, 4820, 22, 22);
  const b16 = beatEnvelope(f, 4810, 5245, 22, 22);
  const b17 = beatEnvelope(f, 5235, 5635, 22, 22);

  return (
    <AbsoluteFill style={{ perspective: 1900 }}>
      {/* B14: Real StayFinder Concierge zoomed onto actual guest prompt */}
      {b14.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: b14.opacity, filter: b14.blur > 0.3 ? `blur(${b14.blur.toFixed(1)}px)` : undefined }}>
          {(() => {
            const p = tween(b14.local, 0, 50, 0, 1);
            return (
              <div style={{ position: "relative", width: 1920, height: 1080, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 28 }}>
                <div style={{ fontFamily: FONT_MONO, fontSize: 17, color: PALETTE.aqua, letterSpacing: "0.14em" }}>
                  LIVE CAPTURE · STAYFINDER :5182/CONCIERGE
                </div>
                <div style={{ fontFamily: FONT_SANS, fontSize: 66, fontWeight: 700, color: "#fff", letterSpacing: "-0.035em" }}>
                  One question from a hotel guest.
                </div>
                <BrowserFrame
                  url="localhost:5182/concierge"
                  accent={PALETTE.aqua}
                  image="stayfinder-concierge.png"
                  width={1320}
                  height={670}
                  innerScale={1.2 + p * 0.14}
                  innerOrigin="55% 24%"
                  transform={`perspective(1700px) rotateX(${8 - p * 4}deg) rotateY(${-4 + p * 4}deg)`}
                />
                <CalloutPin
                  label="Real guest prompt"
                  sub="“suggest me some dineouts near the veranda house”"
                  accent={PALETTE.amber}
                  x={1060}
                  y={520}
                  frame={b14.local}
                  delay={34}
                />
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* B15: 4-Node High-Velocity Relay Pipeline with mini live UI previews */}
      {b15.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: b15.opacity, filter: b15.blur > 0.3 ? `blur(${b15.blur.toFixed(1)}px)` : undefined }}>
          {(() => {
            const prog = tween(b15.local, 24, 300, 0, 1, EASE_IN_OUT);
            const nodes = [
              { title: "StayFinder", sub: ":6102 API", color: PALETTE.emerald, img: "stayfinder-home.png" },
              { title: "DeepSeek", sub: ":4100 Hosted", color: PALETTE.indigo, img: "agentmesh-landing.png" },
              { title: "peer:rest", sub: "DineBook Agent", color: PALETTE.amber, img: "agentmesh-paid.png" },
              { title: "/mcp Tools", sub: ":6101 Live DB", color: PALETTE.coral, img: "dinebook-directory.png" },
            ];
            return (
              <div style={{ position: "relative", width: 1920, height: 1080, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap: 50 }}>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontFamily: FONT_MONO, fontSize: 17, color: PALETTE.cyan, letterSpacing: "0.14em" }}>
                    UNDER THE HOOD
                  </div>
                  <div style={{ fontFamily: FONT_SANS, fontSize: 68, fontWeight: 700, color: "#fff", letterSpacing: "-0.035em", marginTop: 6 }}>
                    One prompt triggers a live multi-agent chain.
                  </div>
                </div>

                <div style={{ position: "relative", width: 1680, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  {/* Spine */}
                  <div style={{ position: "absolute", left: 160, right: 160, top: "62%", height: 6, background: "rgba(255,255,255,0.14)", borderRadius: 999 }} />
                  <div
                    style={{
                      position: "absolute",
                      left: 160,
                      top: "62%",
                      height: 6,
                      width: `${prog * 1360}px`,
                      borderRadius: 999,
                      background: "linear-gradient(90deg, #10b981, #5b5bff, #ffb347, #ff5e3a)",
                      boxShadow: "0 0 28px #00d4ff",
                    }}
                  />
                  {/* Moving energy orb */}
                  <div
                    style={{
                      position: "absolute",
                      left: 160 + prog * 1360,
                      top: "62%",
                      width: 24,
                      height: 24,
                      borderRadius: 999,
                      background: "#ffffff",
                      transform: "translate(-50%, -40%)",
                      boxShadow: "0 0 34px #00d4ff, 0 0 64px #5b5bff",
                    }}
                  />

                  {nodes.map((n, i) => {
                    const lit = prog >= i / 3 - 0.06;
                    return (
                      <div
                        key={n.title}
                        style={{
                          position: "relative",
                          width: 340,
                          borderRadius: 22,
                          overflow: "hidden",
                          background: lit ? "rgba(12, 16, 28, 0.94)" : "rgba(10, 12, 20, 0.65)",
                          border: `2px solid ${lit ? n.color : "rgba(255,255,255,0.12)"}`,
                          boxShadow: lit ? `0 24px 70px rgba(0,0,0,0.6), 0 0 50px ${n.color}55` : "none",
                          transform: `scale(${lit ? 1.05 : 0.95}) translateY(${lit ? -12 : 0}px)`,
                        }}
                      >
                        <Img
                          src={staticFile(`captures/${n.img}`)}
                          alt={n.title}
                          style={{ width: "100%", height: 170, objectFit: "cover", objectPosition: "top", opacity: lit ? 1 : 0.45 }}
                        />
                        <div style={{ padding: "18px 20px", textAlign: "center" }}>
                          <div style={{ fontFamily: FONT_MONO, fontSize: 26, fontWeight: 700, color: lit ? n.color : "#94a3b8" }}>{n.title}</div>
                          <div style={{ fontFamily: FONT_SANS, fontSize: 17, color: "#cbd5e1", marginTop: 4 }}>{n.sub}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* B16: Real StayFinder Markdown Table + sly_data + MongoDB callouts */}
      {b16.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: b16.opacity, filter: b16.blur > 0.3 ? `blur(${b16.blur.toFixed(1)}px)` : undefined }}>
          {(() => {
            const pan = tween(b16.local, 0, b16.dur, 0, -140, EASE_IN_OUT);
            return (
              <div style={{ position: "relative", width: 1920, height: 1080, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 26 }}>
                <div style={{ fontFamily: FONT_SANS, fontSize: 64, fontWeight: 700, color: "#fff", letterSpacing: "-0.035em" }}>
                  Live Markdown answers. Real prices. Saved in MongoDB.
                </div>
                <BrowserFrame
                  url="localhost:5182/concierge · Real AgentMesh Response"
                  accent={PALETTE.emerald}
                  image="stayfinder-concierge.png"
                  width={1240}
                  height={690}
                  innerScale={1.04}
                  innerPanY={pan * 0.4}
                  innerOrigin="50% 0%"
                  transform="perspective(1800px) rotateX(3deg)"
                />
                <CalloutPin label="AgentMesh · DeepSeek" sub="Real live MCP response" accent={PALETTE.cyan} x={390} y={880} frame={b16.local} delay={24} />
                <CalloutPin label="sly_data locked" sub="room=402 · folio blocked" accent={PALETTE.amber} x={1590} y={880} frame={b16.local} delay={52} align="right" />
                <CalloutPin label="Partner online (:6101)" sub="Cross-origin link verified" accent={PALETTE.emerald} x={1860} y={470} frame={b16.local} delay={86} align="right" />
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* B17: Real DineBook Booking -> Confirmed Table Ticket */}
      {b17.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: b17.opacity, filter: b17.blur > 0.3 ? `blur(${b17.blur.toFixed(1)}px)` : undefined }}>
          {(() => {
            const p = tween(b17.local, 0, 50, 0, 1);
            const cur = tween(b17.local, 30, 70, 0, 1, EASE_IN_OUT);
            const confirmPop = tween(b17.local, 130, 30, 0, 1, EASE_POP);
            const clicking = b17.local > 105 && b17.local < 122;
            const ripple = b17.local >= 108 ? Math.min(1, (b17.local - 108) / 42) : 0;
            return (
              <div style={{ position: "relative", width: 1920, height: 1080, display: "flex", alignItems: "center", padding: "0 86px", gap: 48 }}>
                <FeatureBanner
                  kicker="END-TO-END FLOW"
                  title="Hotel chat → Confirmed table."
                  subtitle="Private contact details stay on DineBook. Zero cross-origin PII exposure."
                  accent={PALETTE.amber}
                  frame={b17.local}
                  style={{ width: 510 }}
                />
                <BrowserFrame
                  url="localhost:5181/book/saffron-ember"
                  accent={PALETTE.coral}
                  image="dinebook-booking.png"
                  width={1140}
                  height={700}
                  transform={`perspective(1700px) rotateY(${-8 + p * 3}deg)`}
                >
                  <AnimatedCursor x={220 + cur * 240} y={400 + cur * 225} clicking={clicking} rippleProgress={ripple} accent={PALETTE.amber} />
                </BrowserFrame>

                {b17.local > 126 && (
                  <div
                    style={{
                      position: "absolute",
                      right: 130,
                      bottom: 120,
                      padding: "28px 36px",
                      borderRadius: 22,
                      background: "rgba(18, 12, 9, 0.96)",
                      border: `2px solid ${PALETTE.emerald}`,
                      boxShadow: "0 24px 80px rgba(16,185,129,0.4)",
                      transform: `scale(${0.7 + 0.3 * confirmPop})`,
                      opacity: Math.min(1, confirmPop * 1.4),
                    }}
                  >
                    <div style={{ fontFamily: FONT_MONO, fontSize: 15, color: PALETTE.emerald, letterSpacing: "0.1em" }}>
                      ✓ RESERVATION CONFIRMED
                    </div>
                    <div style={{ fontFamily: FONT_SANS, fontSize: 32, fontWeight: 700, color: "#fff", marginTop: 6 }}>
                      Saffron &amp; Ember
                    </div>
                    <div style={{ fontFamily: FONT_MONO, fontSize: 22, color: PALETTE.amber, marginTop: 4 }}>
                      19:30 · Garden Patio · 2 Guests
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
