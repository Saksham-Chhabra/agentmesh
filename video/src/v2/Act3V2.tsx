import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import { BrowserFrame } from "./BrowserFrame";
import { beatEnvelope, EASE_POP, FONT_MONO, FONT_SANS, PALETTE, tween } from "./motion";
import { CalloutPin, FeatureBanner } from "./Overlays";

/**
 * Act 3 (2490 - 3960f @ 60fps = 0:41.5 - 1:06) — STAYFINDER (Emerald / Aqua / Teal)
 */
export const Act3V2: React.FC = () => {
  const f = useCurrentFrame();

  const b10 = beatEnvelope(f, 2515, 2865, 22, 22);
  const b11 = beatEnvelope(f, 2855, 3260, 22, 22);
  const b12 = beatEnvelope(f, 3250, 3630, 22, 22);
  const b13 = beatEnvelope(f, 3620, 3965, 22, 22);

  return (
    <AbsoluteFill style={{ perspective: 1900 }}>
      {/* B10: StayFinder live hotels + "Ask where to eat nearby" callout */}
      {b10.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: b10.opacity, filter: b10.blur > 0.3 ? `blur(${b10.blur.toFixed(1)}px)` : undefined }}>
          {(() => {
            const swap = b10.local > 190;
            const p = tween(b10.local, 0, 42, 0, 1);
            return (
              <div style={{ position: "relative", width: 1920, height: 1080, display: "flex", alignItems: "center", padding: "0 86px", gap: 50 }}>
                <FeatureBanner
                  kicker="STEP 3 · STAYFINDER"
                  title="Hotels stay focused on rooms."
                  subtitle="No duplicated restaurant database to sync or maintain."
                  accent={PALETTE.emerald}
                  frame={b10.local}
                  style={{ width: 520 }}
                />
                {swap ? (
                  <BrowserFrame
                    url="localhost:5182/hotels/veranda-house"
                    accent={PALETTE.emerald}
                    image="stayfinder-detail.png"
                    width={1140}
                    height={700}
                    innerScale={1.12}
                    innerOrigin="75% 75%"
                    transform={`perspective(1700px) rotateY(${-10 + p * 3}deg) rotateX(2deg)`}
                  />
                ) : (
                  <Sequence from={2515} durationInFrames={200} layout="none">
                    <BrowserFrame
                      url="localhost:5182 · StayFinder (2.0×)"
                      accent={PALETTE.emerald}
                      video="stayfinder-browse.mp4"
                      playbackRate={2.0}
                      trimBefore={90}
                      width={1140}
                      height={700}
                      transform={`perspective(1700px) rotateY(${-10 + p * 3}deg) rotateX(2deg)`}
                    />
                  </Sequence>
                )}
                {swap && (
                  <CalloutPin
                    label="Ask where to eat nearby"
                    sub="Delegates straight to DineBook"
                    accent={PALETTE.aqua}
                    x={1390}
                    y={745}
                    frame={b10.local}
                    delay={205}
                    align="right"
                  />
                )}
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* B11: Live peer:rest bridge uniting real StayFinder & DineBook directories */}
      {b11.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: b11.opacity, filter: b11.blur > 0.3 ? `blur(${b11.blur.toFixed(1)}px)` : undefined }}>
          {(() => {
            const bridge = tween(b11.local, 24, 52, 0, 1);
            const pop = tween(b11.local, 56, 26, 0, 1, EASE_POP);
            return (
              <div style={{ position: "relative", width: 1920, height: 1080 }}>
                <div style={{ position: "absolute", top: 64, left: 0, right: 0, textAlign: "center" }}>
                  <div style={{ fontFamily: FONT_MONO, fontSize: 17, color: PALETTE.aqua, letterSpacing: "0.14em" }}>
                    WWAW MVP 0.3 · links.json
                  </div>
                  <div style={{ fontFamily: FONT_SANS, fontSize: 68, fontWeight: 700, color: "#fff", letterSpacing: "-0.035em", marginTop: 8 }}>
                    One link connects two real businesses.
                  </div>
                </div>

                <BrowserFrame
                  url="research-mesh v1.0.4 (StayFinder)"
                  accent={PALETTE.emerald}
                  image="stayfinder-directory.png"
                  width={760}
                  height={490}
                  style={{ position: "absolute", left: 82, top: 280 }}
                  transform={`perspective(1600px) rotateY(14deg) rotateX(2deg)`}
                />
                <BrowserFrame
                  url="rest v1.0.1 (DineBook)"
                  accent={PALETTE.coral}
                  image="dinebook-directory.png"
                  width={760}
                  height={490}
                  style={{ position: "absolute", right: 82, top: 280 }}
                  transform={`perspective(1600px) rotateY(-14deg) rotateX(2deg)`}
                />

                {/* Flowing aqua-to-amber bridge arc */}
                <svg width="1920" height="1080" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
                  <defs>
                    <linearGradient id="peerBridge" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor={PALETTE.emerald} />
                      <stop offset="50%" stopColor={PALETTE.aqua} />
                      <stop offset="100%" stopColor={PALETTE.amber} />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 760 540 C 890 360, 1030 360, 1160 540"
                    fill="none"
                    stroke="url(#peerBridge)"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray="620"
                    strokeDashoffset={620 * (1 - bridge)}
                    style={{ filter: "drop-shadow(0 0 18px #38bdf8)" }}
                  />
                </svg>

                <div
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: 410,
                    transform: `translate(-50%, -50%) scale(${0.7 + 0.3 * pop})`,
                    opacity: Math.min(1, pop * 1.4),
                    padding: "20px 44px",
                    borderRadius: 999,
                    background: "linear-gradient(90deg, #10b981, #38bdf8)",
                    color: "#041219",
                    fontFamily: FONT_MONO,
                    fontSize: 44,
                    fontWeight: 700,
                    boxShadow: "0 20px 70px rgba(56,189,248,0.5)",
                  }}
                >
                  peer:rest
                </div>

                <div
                  style={{
                    position: "absolute",
                    left: "50%",
                    bottom: 84,
                    transform: "translateX(-50%)",
                    fontFamily: FONT_SANS,
                    fontSize: 28,
                    color: "#e2e8f0",
                    background: "rgba(6, 17, 24, 0.78)",
                    border: "1px solid rgba(56,189,248,0.35)",
                    padding: "12px 28px",
                    borderRadius: 999,
                  }}
                >
                  StayFinder delegates dining questions live — zero copy-pasted menus.
                </div>
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* B12: Real StayFinder Profile (Room 402 · Folio FOL-8841) vs sly_data Firewall */}
      {b12.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: b12.opacity, filter: b12.blur > 0.3 ? `blur(${b12.blur.toFixed(1)}px)` : undefined }}>
          {(() => {
            const pii = ["roomNumber: 402", "folioId: FOL-8841", "email", "phone"];
            return (
              <div style={{ position: "relative", width: 1920, height: 1080, display: "flex", alignItems: "center", padding: "0 84px", gap: 50 }}>
                <BrowserFrame
                  url="localhost:5182/profile"
                  accent={PALETTE.emerald}
                  image="stayfinder-profile.png"
                  width={980}
                  height={620}
                  innerScale={1.18}
                  innerOrigin="38% 28%"
                  transform={`perspective(1700px) rotateY(8deg)`}
                />
                <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 22 }}>
                  <FeatureBanner
                    kicker="PRIVACY BOUNDARY"
                    title="Locked in sly_data."
                    subtitle="Personal guest fields are stripped before any cross-origin call leaves StayFinder."
                    accent={PALETTE.danger}
                    frame={b12.local}
                  />
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginTop: 8 }}>
                    {pii.map((item, i) => {
                      const k = tween(b12.local, 28 + i * 14, 24, 0, 1, EASE_POP);
                      return (
                        <div
                          key={item}
                          style={{
                            opacity: k,
                            transform: `scale(${0.8 + 0.2 * k})`,
                            padding: "14px 24px",
                            borderRadius: 14,
                            background: "rgba(251,113,133,0.14)",
                            border: "2px solid #fb7185",
                            fontFamily: FONT_MONO,
                            fontSize: 22,
                            color: "#ffe4e6",
                            textDecoration: "line-through",
                            boxShadow: "0 12px 32px rgba(251,113,133,0.22)",
                          }}
                        >
                          🔒 {item}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* B13: Only preferences cross the wire -> ZERO PII LEAK */}
      {b13.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: b13.opacity, filter: b13.blur > 0.3 ? `blur(${b13.blur.toFixed(1)}px)` : undefined }}>
          {(() => {
            const p1 = tween(b13.local, 10, 36, 0, 1, EASE_POP);
            const p2 = tween(b13.local, 28, 36, 0, 1, EASE_POP);
            return (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 38 }}>
                <div style={{ fontFamily: FONT_MONO, fontSize: 18, color: PALETTE.emerald, letterSpacing: "0.14em" }}>
                  ALLOWED CROSS-ORIGIN PAYLOAD
                </div>
                <div style={{ display: "flex", gap: 28 }}>
                  {[
                    { label: "dietary: vegetarian", p: p1 },
                    { label: "partySize: 2", p: p2 },
                  ].map((chip) => (
                    <div
                      key={chip.label}
                      style={{
                        transform: `translateX(${(1 - chip.p) * -140}px) scale(${0.86 + 0.14 * chip.p})`,
                        opacity: Math.min(1, chip.p * 1.4),
                        padding: "24px 46px",
                        borderRadius: 999,
                        background: "rgba(16,185,129,0.2)",
                        border: "2px solid #34d399",
                        boxShadow: "0 20px 60px rgba(16,185,129,0.35)",
                        fontFamily: FONT_MONO,
                        fontSize: 36,
                        fontWeight: 600,
                        color: "#ecfdf5",
                      }}
                    >
                      ✓ {chip.label}
                    </div>
                  ))}
                </div>
                <div
                  style={{
                    fontFamily: FONT_SANS,
                    fontSize: 120,
                    fontWeight: 700,
                    letterSpacing: "-0.045em",
                    lineHeight: 1,
                    background: "linear-gradient(90deg, #ffffff, #34d399, #38bdf8)",
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                  }}
                >
                  ZERO PII LEAK.
                </div>
              </div>
            );
          })()}
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
