import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { BrowserFrame } from "./BrowserFrame";
import { beatEnvelope, EASE_IN_OUT, EASE_POP, FONT_MONO, FONT_SANS, PALETTE, tween } from "./motion";

/**
 * Act 5 (5610 - 7200f @ 60fps = 1:33.5 - 2:00) — PLATFORM POWER & VIVID FINALE
 */
export const Act5V2: React.FC = () => {
  const f = useCurrentFrame();

  const b18 = beatEnvelope(f, 5625, 6090, 22, 22);
  const b19 = beatEnvelope(f, 6080, 6505, 22, 22);
  const b20 = beatEnvelope(f, 6495, 6870, 22, 22);
  const b21 = beatEnvelope(f, 6860, 7200, 24, 0);

  return (
    <AbsoluteFill style={{ perspective: 1900 }}>
      {/* B18: Rapid 3-screen perspective carousel of REAL AgentMesh pages */}
      {b18.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: b18.opacity, filter: b18.blur > 0.3 ? `blur(${b18.blur.toFixed(1)}px)` : undefined }}>
          {(() => {
            const sub = Math.min(2, Math.floor(b18.local / 160));
            const sl = b18.local - sub * 160;
            const cards = [
              { img: "agentmesh-playground.png", url: "localhost:5173/playground", kicker: "TRY IT", title: "Run in Browser or Hosted Runtime", accent: PALETTE.cyan, origin: "50% 45%", scale: 1.03 },
              { img: "agentmesh-discover.png", url: "localhost:5173/discover", kicker: "ROUTE IT", title: "DeepSeek Flash V4 · BYOK Ready", accent: PALETTE.violet, origin: "50% 56%", scale: 1.24 },
              { img: "agentmesh-paid.png", url: "localhost:5173/paid-agents", kicker: "MONETIZE IT", title: "Hosted Paid Agents & Subscriptions", accent: PALETTE.amber, origin: "50% 35%", scale: 1.08 },
            ][sub]!;
            const p = tween(sl, 0, 32, 0, 1);
            return (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 28 }}>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontFamily: FONT_MONO, fontSize: 18, color: cards.accent, letterSpacing: "0.14em" }}>
                    {cards.kicker} · {sub + 1} / 3
                  </div>
                  <div style={{ fontFamily: FONT_SANS, fontSize: 64, fontWeight: 700, color: "#fff", letterSpacing: "-0.035em", marginTop: 6 }}>
                    {cards.title}
                  </div>
                </div>
                <BrowserFrame
                  url={cards.url}
                  accent={cards.accent}
                  image={cards.img}
                  width={1320}
                  height={690}
                  innerScale={cards.scale + p * 0.04}
                  innerOrigin={cards.origin}
                  transform={`perspective(1800px) rotateX(${(1 - p) * 8 + 3}deg) rotateY(${sub === 1 ? -6 : 6}deg)`}
                />
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* B19: Cost-plus protection + vivid expanding revenue split bar */}
      {b19.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: b19.opacity, filter: b19.blur > 0.3 ? `blur(${b19.blur.toFixed(1)}px)` : undefined }}>
          {(() => {
            const bar = tween(b19.local, 28, 70, 0, 1, EASE_IN_OUT);
            const stats = [
              { num: "1.45×", label: "COMPUTE MARGIN FLOOR", color: "#ffffff" },
              { num: "15%", label: "PLATFORM COMMISSION", color: PALETTE.cyan },
              { num: "85%", label: "CREATOR NET PAYOUT", color: PALETTE.amber },
            ];
            return (
              <div style={{ width: 1520, display: "flex", flexDirection: "column", alignItems: "center", gap: 40 }}>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontFamily: FONT_MONO, fontSize: 18, color: PALETTE.emerald, letterSpacing: "0.14em" }}>
                    BUILT-IN MARKETPLACE ECONOMICS
                  </div>
                  <div style={{ fontFamily: FONT_SANS, fontSize: 74, fontWeight: 700, color: "#fff", letterSpacing: "-0.04em", marginTop: 8 }}>
                    Cost-plus protection. Automatic splits.
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 28, width: "100%" }}>
                  {stats.map((s, i) => {
                    const pop = tween(b19.local, 14 + i * 16, 26, 0, 1, EASE_POP);
                    return (
                      <div
                        key={s.label}
                        style={{
                          padding: "42px 32px",
                          borderRadius: 24,
                          background: "rgba(10, 13, 26, 0.82)",
                          border: `1.5px solid rgba(255,255,255,0.18)`,
                          backdropFilter: "blur(14px)",
                          textAlign: "center",
                          transform: `scale(${0.86 + 0.14 * pop})`,
                          opacity: Math.min(1, pop * 1.4),
                          boxShadow: "0 24px 68px rgba(0,0,0,0.45)",
                        }}
                      >
                        <div style={{ fontFamily: FONT_MONO, fontSize: 96, fontWeight: 700, color: s.color, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>
                          {s.num}
                        </div>
                        <div style={{ fontFamily: FONT_MONO, fontSize: 16, color: "#cbd5e1", letterSpacing: "0.09em", marginTop: 14 }}>
                          {s.label}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Vivid flowing split bar */}
                <div style={{ width: "100%", height: 34, borderRadius: 999, overflow: "hidden", display: "flex", background: "rgba(255,255,255,0.1)", boxShadow: "0 16px 48px rgba(0,0,0,0.45)" }}>
                  <div style={{ width: `${85 * bar}%`, background: "linear-gradient(90deg, #ff5e3a, #ffb347)" }} />
                  <div style={{ width: `${15 * bar}%`, background: "linear-gradient(90deg, #00d4ff, #5b5bff)" }} />
                </div>

                <div style={{ fontFamily: FONT_MONO, fontSize: 22, color: "#e2e8f0", background: "rgba(10,12,24,0.7)", padding: "12px 28px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.14)" }}>
                  1 MESH = 1,000,000 μcredits · Reserve max → Capture actual → Refund unused
                </div>
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* B20: 3 Vivid Glass Visibility Tiers */}
      {b20.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: b20.opacity, filter: b20.blur > 0.3 ? `blur(${b20.blur.toFixed(1)}px)` : undefined }}>
          {(() => {
            const cols = [
              { tag: "200 OPEN", title: "PUBLIC", sub: "0 MESH · Free BYOK", foot: "Open manifest · Browser runtime", color: "#38bdf8", glow: "rgba(56,189,248,0.28)" },
              { tag: "403 LOCKED", title: "DISCOVERABLE", sub: "Paid / Sub · Protected", foot: "Stripe webhooks · Prompts stay private", color: "#ffb347", glow: "rgba(255,179,71,0.3)" },
              { tag: "ACL GATED", title: "PRIVATE", sub: "Invited Teams Only", foot: "HMAC signed · SSRF-safe MCP", color: "#34d399", glow: "rgba(52,211,153,0.28)" },
            ];
            return (
              <div style={{ width: 1620, display: "flex", flexDirection: "column", alignItems: "center", gap: 40 }}>
                <div style={{ fontFamily: FONT_SANS, fontSize: 70, fontWeight: 700, color: "#fff", letterSpacing: "-0.035em" }}>
                  Ship every agent the way you want.
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 30, width: "100%" }}>
                  {cols.map((c, i) => {
                    const p = tween(b20.local, i * 18, 30, 0, 1, EASE_POP);
                    return (
                      <div
                        key={c.title}
                        style={{
                          height: 500,
                          borderRadius: 28,
                          padding: 46,
                          background: "rgba(10, 14, 28, 0.8)",
                          border: `2px solid ${c.color}88`,
                          backdropFilter: "blur(16px)",
                          boxShadow: `0 30px 90px rgba(0,0,0,0.5), 0 0 70px ${c.glow}`,
                          display: "flex",
                          flexDirection: "column",
                          justifyContent: "space-between",
                          transform: `translateY(${(1 - p) * 60}px) scale(${0.92 + 0.08 * p})`,
                          opacity: Math.min(1, p * 1.4),
                        }}
                      >
                        <div style={{ fontFamily: FONT_MONO, fontSize: 20, fontWeight: 600, color: c.color, letterSpacing: "0.1em" }}>{c.tag}</div>
                        <div>
                          <div style={{ fontFamily: FONT_SANS, fontSize: 56, fontWeight: 700, color: "#fff", letterSpacing: "-0.03em" }}>{c.title}</div>
                          <div style={{ fontFamily: FONT_SANS, fontSize: 24, color: "#e2e8f0", marginTop: 10 }}>{c.sub}</div>
                        </div>
                        <div style={{ fontFamily: FONT_MONO, fontSize: 16, color: "#cbd5e1" }}>{c.foot}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* B21: Vivid converging end lockup (clean hold ≥2.8s) */}
      {b21.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: b21.opacity }}>
          {(() => {
            const p = tween(b21.local, 0, 48, 0, 1);
            const orbit = b21.local * 0.012;
            return (
              <div style={{ position: "relative", width: 1920, height: 1080, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap: 30 }}>
                {/* Softly orbiting miniature real-app cards in deep parallax background */}
                <BrowserFrame
                  url="StayFinder"
                  accent={PALETTE.emerald}
                  image="stayfinder-home.png"
                  width={420}
                  height={250}
                  opacity={0.28}
                  blur={2}
                  style={{ position: "absolute", left: 100, top: 180 + Math.sin(orbit) * 26 }}
                  transform="perspective(1200px) rotateY(22deg) rotateZ(-6deg)"
                />
                <BrowserFrame
                  url="DineBook"
                  accent={PALETTE.coral}
                  image="dinebook-home.png"
                  width={420}
                  height={250}
                  opacity={0.28}
                  blur={2}
                  style={{ position: "absolute", right: 100, top: 200 + Math.cos(orbit) * 26 }}
                  transform="perspective(1200px) rotateY(-22deg) rotateZ(6deg)"
                />

                <div
                  style={{
                    fontFamily: FONT_SANS,
                    fontSize: 168,
                    fontWeight: 700,
                    letterSpacing: "-0.05em",
                    lineHeight: 0.96,
                    transform: `translateY(${(1 - p) * 34}px) scale(${0.92 + 0.08 * p})`,
                    background: "linear-gradient(90deg, #ffffff 15%, #38bdf8 58%, #a855f7 100%)",
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                    filter: "drop-shadow(0 20px 60px rgba(0,0,0,0.55))",
                  }}
                >
                  AgentMesh
                </div>
                <div
                  style={{
                    padding: "20px 58px",
                    borderRadius: 18,
                    background: "#ffffff",
                    color: "#090b14",
                    fontFamily: FONT_MONO,
                    fontSize: 48,
                    fontWeight: 700,
                    boxShadow: "0 20px 70px rgba(0,212,255,0.45)",
                    transform: `scale(${tween(b21.local, 18, 30, 0.84, 1, EASE_POP)})`,
                  }}
                >
                  npm start
                </div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 26, color: "#e2e8f0", opacity: tween(b21.local, 30, 26, 0, 1) }}>
                  github.com/Saksham-Chhabra/agentmesh
                </div>
                <div style={{ fontFamily: FONT_SANS, fontSize: 26, color: "#cbd5e1", opacity: tween(b21.local, 40, 26, 0, 0.92), letterSpacing: "-0.01em" }}>
                  Build once. Link anywhere.
                </div>
              </div>
            );
          })()}
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
