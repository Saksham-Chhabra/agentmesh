import React from "react";
import { AbsoluteFill, Audio, Img, Loop, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { LiquidBackdrop } from "../v2/LiquidBackdrop";
import { beatEnvelope, EASE_IN_OUT, EASE_POP, FONT_MONO, FONT_SANS, PALETTE, tween } from "../v2/motion";
import { AnimatedCursor, CalloutPin, FeatureBanner } from "../v2/Overlays";
import { SmoothScrollFrame } from "./SmoothScrollFrame";

export const V3_FPS = 60;
export const V3_FRAMES = 5760; // 96.0s @ 60fps

const CleanCardFrame: React.FC<{
  image: string;
  accent?: string;
  width: number;
  label?: string;
  style?: React.CSSProperties;
  transform?: string;
  children?: React.ReactNode;
}> = ({ image, accent = PALETTE.cyan, width, label, style, transform, children }) => (
  <div
    style={{
      width,
      borderRadius: 20,
      overflow: "hidden",
      background: "#090c16",
      border: `1.5px solid ${accent}77`,
      boxShadow: `0 40px 110px rgba(0,0,0,0.72), 0 0 80px ${accent}30`,
      transform,
      position: "relative",
      ...style,
    }}
  >
    {label && (
      <div
        style={{
          position: "absolute",
          top: 14,
          right: 16,
          zIndex: 10,
          padding: "5px 14px",
          borderRadius: 999,
          background: "rgba(9,12,24,0.85)",
          border: `1px solid ${accent}88`,
          fontFamily: FONT_MONO,
          fontSize: 13,
          color: accent,
          letterSpacing: "0.06em",
        }}
      >
        {label}
      </div>
    )}
    <Img src={staticFile(`captures-v3/${image}`)} style={{ width: "100%", height: "auto", display: "block" }} />
    {children}
  </div>
);

/**
 * AgentMesh v3 — True 60fps, AgentMesh-First (80%), Blender 5.3.1 RTX 3050 Cycles 3D Hero Shots,
 * ZERO-lag mathematically locked full-page scrolling, NO voiceover baked in.
 * (v2 MP4 remains untouched as backup!)
 */
export const AgentMeshFilmV3: React.FC = () => {
  const f = useCurrentFrame();

  const s1 = beatEnvelope(f, 0, 360, 18, 22);
  const s2 = beatEnvelope(f, 340, 650, 20, 22);
  const s3 = beatEnvelope(f, 630, 960, 20, 22);
  const s4 = beatEnvelope(f, 940, 1500, 22, 22);
  const s5 = beatEnvelope(f, 1480, 2280, 22, 22);
  const s6 = beatEnvelope(f, 2260, 2860, 22, 22);
  const s7 = beatEnvelope(f, 2840, 3520, 22, 22);
  const s8 = beatEnvelope(f, 3500, 4140, 22, 22);
  const s9 = beatEnvelope(f, 4120, 4660, 22, 22);
  const s10 = beatEnvelope(f, 4640, 5280, 22, 22);
  const s11 = beatEnvelope(f, 5260, 5760, 26, 0);

  return (
    <AbsoluteFill style={{ perspective: 1900, background: "#060813" }}>
      {/* Vivid continuously flowing backdrop behind UI scenes */}
      <LiquidBackdrop />

      {/* Upbeat 124 BPM soundtrack faded cleanly at 96.0s (NO voiceover baked in) */}
      <Audio
        src={staticFile("audio/music-v2.wav")}
        volume={(frame) => {
          const endFade = frame > V3_FRAMES - 180 ? Math.max(0, (V3_FRAMES - frame) / 180) : 1;
          return 0.76 * endFade;
        }}
      />

      {/* S1: Quick, SILKY 60.000fps full-page scroll of both real example websites (ZERO lag!) */}
      {s1.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: s1.opacity }}>
          {(() => {
            const sc = tween(s1.local, 18, 300, 0, 1, EASE_IN_OUT);
            const enter = tween(s1.local, 0, 36, 0, 1);
            return (
              <div style={{ position: "relative", width: 1920, height: 1080 }}>
                <div style={{ position: "absolute", top: 48, left: 0, right: 0, textAlign: "center" }}>
                  <div style={{ fontFamily: FONT_MONO, fontSize: 16, color: PALETTE.cyan, letterSpacing: "0.14em" }}>
                    TWO REAL EXAMPLE WEBSITES
                  </div>
                  <div style={{ fontFamily: FONT_SANS, fontSize: 64, fontWeight: 700, color: "#fff", letterSpacing: "-0.035em", marginTop: 6 }}>
                    Great products. Completely disconnected.
                  </div>
                </div>
                <SmoothScrollFrame
                  url="stayfinder.local:5182"
                  accent={PALETTE.emerald}
                  image="sf-home-full.png"
                  imageWidth={3200}
                  imageHeight={3554}
                  width={840}
                  height={640}
                  scrollProgress={sc}
                  maxScrollRatio={0.9}
                  style={{ position: "absolute", left: 72, top: 205 }}
                  transform={`translateX(${(1 - enter) * -140}px) perspective(1600px) rotateY(8deg)`}
                />
                <SmoothScrollFrame
                  url="dinebook.local:5181"
                  accent={PALETTE.coral}
                  image="db-home-full.png"
                  imageWidth={3200}
                  imageHeight={3514}
                  width={840}
                  height={640}
                  scrollProgress={sc}
                  maxScrollRatio={0.9}
                  style={{ position: "absolute", right: 72, top: 205 }}
                  transform={`translateX(${(1 - enter) * 140}px) perspective(1600px) rotateY(-8deg)`}
                />
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* S2: BLENDER 5.3.1 CYCLES RTX 3050 — Shot 1: Broken Bridge & Red Firewall Prism (NO red ball!) */}
      {s2.active && (
        <AbsoluteFill style={{ opacity: s2.opacity, background: "#050712" }}>
          <Sequence from={340} durationInFrames={310} layout="none">
            <OffthreadVideo
              src={staticFile("blender-v3/shot1.mp4")}
              muted
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </Sequence>
          <div style={{ position: "absolute", top: 62, left: 0, right: 0, textAlign: "center" }}>
            <div style={{ fontFamily: FONT_MONO, fontSize: 16, color: PALETTE.danger, letterSpacing: "0.14em" }}>
              NO SHARED PROTOCOL
            </div>
            <div style={{ fontFamily: FONT_SANS, fontSize: 70, fontWeight: 700, color: "#fff", letterSpacing: "-0.04em", marginTop: 6, textShadow: "0 12px 44px rgba(0,0,0,0.8)" }}>
              Isolated AIs can’t talk across origins.
            </div>
          </div>
          <div style={{ position: "absolute", bottom: 68, left: "50%", transform: "translateX(-50%)", padding: "12px 28px", borderRadius: 999, background: "rgba(22,8,14,0.88)", border: "1.5px solid #fb7185", fontFamily: FONT_MONO, fontSize: 20, color: "#ffe4e6", letterSpacing: "0.08em" }}>
            BLOCKED · CORS / 403 · SILOED TOOLS
          </div>
        </AbsoluteFill>
      )}

      {/* S3: BLENDER 5.3.1 CYCLES RTX 3050 — Shot 2: Brushed-Chrome 3D AgentMesh Core Connects Both */}
      {s3.active && (
        <AbsoluteFill style={{ opacity: s3.opacity, background: "#050712" }}>
          <Sequence from={630} durationInFrames={330} layout="none">
            <OffthreadVideo
              src={staticFile("blender-v3/shot2.mp4")}
              muted
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </Sequence>
          <div style={{ position: "absolute", top: 56, left: 0, right: 0, textAlign: "center" }}>
            <div style={{ fontFamily: FONT_MONO, fontSize: 17, color: PALETTE.cyan, letterSpacing: "0.16em" }}>
              INTRODUCING
            </div>
            <div
              style={{
                fontFamily: FONT_SANS,
                fontSize: 96,
                fontWeight: 700,
                letterSpacing: "-0.045em",
                lineHeight: 0.98,
                background: "linear-gradient(90deg, #ffffff 15%, #00d4ff 55%, #a855f7 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                marginTop: 6,
              }}
            >
              AgentMesh
            </div>
          </div>
          <div style={{ position: "absolute", bottom: 64, left: "50%", transform: "translateX(-50%)", padding: "12px 30px", borderRadius: 999, background: "rgba(6,12,26,0.86)", border: "1.5px solid #38bdf8", fontFamily: FONT_SANS, fontSize: 22, color: "#e0f2fe" }}>
            Open multi-agent marketplace, hosting &amp; peer-to-peer protocol
          </div>
        </AbsoluteFill>
      )}

      {/* S4: SILKY 60.000fps full-page scroll of AgentMesh homepage (ZERO lag at 0:16!) */}
      {s4.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: s4.opacity }}>
          {(() => {
            const sc = tween(s4.local, 36, 470, 0, 0.22, EASE_IN_OUT);
            return (
              <div style={{ position: "relative", width: 1920, height: 1080, display: "flex", alignItems: "center", padding: "0 82px", gap: 48 }}>
                <FeatureBanner
                  kicker="AGENTMESH PLATFORM"
                  title="Built for the connected AI web."
                  subtitle="Publish Neuro SAN networks with WWAW MVP 0.3 discovery, MCP tools, and Stripe-backed monetization."
                  accent={PALETTE.cyan}
                  frame={s4.local}
                  style={{ width: 490 }}
                />
                <SmoothScrollFrame
                  url="localhost:5173 · AgentMesh"
                  accent={PALETTE.indigo}
                  image="am-landing-full.png"
                  imageWidth={3200}
                  imageHeight={8168}
                  width={1180}
                  height={720}
                  scrollProgress={sc}
                  maxScrollRatio={1}
                  transform="perspective(1800px) rotateY(-5deg) rotateX(2deg)"
                />
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* S5: ONE stationary crisp Hero Panel morphing Graph -> Manifest -> Live Trace */}
      {s5.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: s5.opacity }}>
          {(() => {
            const tab = s5.local < 260 ? 0 : s5.local < 520 ? 1 : 2;
            const tl = s5.local - tab * 260;
            const tabs = [
              { img: "am-landing-graph-panel.png", tag: "1 / 3 · GRAPH", title: "Visual Multi-Agent Routing", sub: "Coordinator routes tasks to local MCP tools or remote peer agents.", accent: PALETTE.amber, cx: 905, cy: 382 },
              { img: "am-landing-manifest-panel.png", tag: "2 / 3 · MANIFEST", title: "Open WWAW MVP 0.3 Discovery", sub: "Standard JSON manifest served live at /.well-known/agent-manifest.json.", accent: PALETTE.cyan, cx: 1005, cy: 382 },
              { img: "am-landing-trace-panel.png", tag: "3 / 3 · LIVE TRACE", title: "Audited & Privacy-Safe Execution", sub: "Caller router wins. sly_data stripped automatically before any peer call.", accent: PALETTE.emerald, cx: 1110, cy: 382 },
            ][tab]!;
            const pop = tween(tl, 0, 26, 0.96, 1);
            return (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 30, position: "relative" }}>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontFamily: FONT_MONO, fontSize: 17, color: tabs.accent, letterSpacing: "0.14em" }}>{tabs.tag}</div>
                  <div style={{ fontFamily: FONT_SANS, fontSize: 66, fontWeight: 700, color: "#fff", letterSpacing: "-0.035em", marginTop: 6 }}>{tabs.title}</div>
                  <div style={{ fontFamily: FONT_SANS, fontSize: 24, color: "#cbd5e1", marginTop: 6 }}>{tabs.sub}</div>
                </div>
                <CleanCardFrame
                  image={tabs.img}
                  accent={tabs.accent}
                  width={1560}
                  transform={`scale(${pop})`}
                />
                <AnimatedCursor x={tabs.cx} y={tabs.cy} clicking={tl < 18} rippleProgress={Math.min(1, tl / 38)} accent={tabs.accent} />
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* S6: Properly Framed, Un-Cropped Inference Routing Card */}
      {s6.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: s6.opacity }}>
          {(() => {
            const p = tween(s6.local, 0, 42, 0, 1);
            return (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 34, position: "relative" }}>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontFamily: FONT_MONO, fontSize: 17, color: PALETTE.violet, letterSpacing: "0.14em" }}>
                    FLEXIBLE MODEL ROUTING
                  </div>
                  <div style={{ fontFamily: FONT_SANS, fontSize: 68, fontWeight: 700, color: "#fff", letterSpacing: "-0.035em", marginTop: 6 }}>
                    Hosted DeepSeek or Bring Your Own Key.
                  </div>
                </div>
                <CleanCardFrame
                  image="am-routing-clean.png"
                  accent={PALETTE.indigo}
                  width={1560}
                  transform={`perspective(1800px) rotateX(${6 - p * 4}deg) scale(${0.92 + 0.08 * p})`}
                />
              </div>
            );
          })()}
          <CalloutPin label="Hosted primary tier" sub="Server-side DeepSeek API" accent={PALETTE.emerald} x={190} y={835} frame={s6.local} delay={36} />
          <CalloutPin label="Zero key leaks (BYOK)" sub="Credentials never hit agent logs" accent={PALETTE.cyan} x={1730} y={835} frame={s6.local} delay={62} align="right" />
        </AbsoluteFill>
      )}

      {/* S7: Live MCP Auto-Discovery & Read-Only Guardrails */}
      {s7.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: s7.opacity }}>
          {(() => {
            const ct = s7.local;
            const cur = tween(ct, 20, 68, 0, 1, EASE_IN_OUT);
            const clicking = ct > 88 && ct < 104;
            const ripple = ct >= 90 ? Math.min(1, (ct - 90) / 42) : 0;
            const shown = ct > 96;
            const tools = [
              { name: "search_restaurants", ok: true, note: "Live venues" },
              { name: "search_menu", ok: true, note: "Allergens & INR" },
              { name: "check_table_availability", ok: true, note: "Live slots" },
              { name: "get_review_summary", ok: true, note: "Ratings & vibe" },
              { name: "create_reservation", ok: false, note: "WRITE OP · BLOCKED BY DEFAULT" },
            ];
            return (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 32, position: "relative" }}>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontFamily: FONT_MONO, fontSize: 17, color: PALETTE.amber, letterSpacing: "0.14em" }}>
                    AGENTMESH STUDIO · LIVE MCP INTEGRATION
                  </div>
                  <div style={{ fontFamily: FONT_SANS, fontSize: 66, fontWeight: 700, color: "#fff", letterSpacing: "-0.035em", marginTop: 6 }}>
                    Paste any /mcp URL. Discover tools in one click.
                  </div>
                </div>

                <div style={{ width: 1360, padding: "36px 44px", borderRadius: 24, background: "rgba(13,15,24,0.94)", border: `1.5px solid ${PALETTE.amber}66`, boxShadow: "0 40px 110px rgba(0,0,0,0.72), 0 0 80px rgba(255,179,71,0.18)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
                    <div style={{ padding: "12px 22px", borderRadius: 12, background: "#090b12", border: "1px solid rgba(255,255,255,0.16)", fontFamily: FONT_MONO, fontSize: 22, color: "#f8fafc" }}>
                      <span style={{ color: PALETTE.amber }}>mcp:restaurants</span> → http://localhost:6101/mcp
                    </div>
                    <div style={{ padding: "12px 30px", borderRadius: 12, background: "linear-gradient(90deg, #ff5e3a, #ffb347)", color: "#120c09", fontFamily: FONT_SANS, fontSize: 22, fontWeight: 700, transform: `scale(${clicking ? 0.94 : 1})` }}>
                      Discover tools
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                    {tools.map((t, i) => {
                      const p = shown ? tween(ct, 102 + i * 16, 24, 0, 1, EASE_POP) : 0;
                      return (
                        <div key={t.name} style={{ gridColumn: t.ok ? undefined : "1 / span 2", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "18px 24px", borderRadius: 14, background: t.ok ? "rgba(16,185,129,0.1)" : "rgba(255,94,58,0.1)", border: t.ok ? "1.5px solid rgba(16,185,129,0.55)" : `1.5px dashed ${PALETTE.coral}`, opacity: shown ? p : 0.14, transform: `translateY(${(1 - p) * 14}px)` }}>
                          <span style={{ fontFamily: FONT_MONO, fontSize: 20, fontWeight: 600, color: t.ok ? "#f8fafc" : "#fed7aa" }}>
                            {t.ok ? "✓ " : "🔒 "} {t.name}
                          </span>
                          <span style={{ fontFamily: FONT_MONO, fontSize: 14, color: t.ok ? "#6ee7b7" : PALETTE.amber }}>{t.note}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <AnimatedCursor x={930 + cur * 560} y={615 - Math.sin(cur * Math.PI) * 65 - cur * 185} clicking={clicking} rippleProgress={ripple} accent={PALETTE.amber} />
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* S8: Un-Cropped Marketplace Cards -> Full 3-Column Playground */}
      {s8.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: s8.opacity }}>
          {(() => {
            const isPg = s8.local > 300;
            const tl = isPg ? s8.local - 300 : s8.local;
            const p = tween(tl, 0, 32, 0.94, 1);
            return (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 28 }}>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontFamily: FONT_MONO, fontSize: 17, color: isPg ? PALETTE.cyan : PALETTE.amber, letterSpacing: "0.14em" }}>
                    {isPg ? "FULL 3-COLUMN PLAYGROUND" : "HOSTED PAID MARKETPLACE"}
                  </div>
                  <div style={{ fontFamily: FONT_SANS, fontSize: 64, fontWeight: 700, color: "#fff", letterSpacing: "-0.035em", marginTop: 6 }}>
                    {isPg ? "History, Chat & Settings — cleanly separated." : "Publish once. Discover & call anywhere."}
                  </div>
                </div>
                {!isPg ? (
                  <CleanCardFrame image="am-paid-crop.png" accent={PALETTE.amber} width={1540} transform={`scale(${p})`} />
                ) : (
                  <CleanCardFrame image="am-playground.png" accent={PALETTE.cyan} width={1280} transform={`scale(${p})`} />
                )}
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* S9: Crisp Cross-Origin Proof (1 live real DineBook answer inside StayFinder) */}
      {s9.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: s9.opacity }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 26, position: "relative" }}>
            <div style={{ fontFamily: FONT_MONO, fontSize: 16, color: PALETTE.emerald, letterSpacing: "0.14em" }}>
              END-TO-END PROOF · LIVE MONGODB CHAT
            </div>
            <div style={{ fontFamily: FONT_SANS, fontSize: 62, fontWeight: 700, color: "#fff", letterSpacing: "-0.035em" }}>
              One request. Cross-origin answer. Zero PII leak.
            </div>
            <CleanCardFrame image="sf-concierge.png" accent={PALETTE.emerald} width={1260} />
            <CalloutPin label="AgentMesh · DeepSeek" sub="Real live table via DineBook MCP" accent={PALETTE.cyan} x={300} y={840} frame={s9.local} delay={24} />
            <CalloutPin label="sly_data firewall" sub="room=402 · folio blocked" accent={PALETTE.amber} x={1620} y={840} frame={s9.local} delay={48} align="right" />
          </div>
        </AbsoluteFill>
      )}

      {/* S10: Economics + 3 Visibility Tiers */}
      {s10.active && (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: s10.opacity }}>
          {(() => {
            const phase2 = s10.local > 320;
            if (!phase2) {
              const bar = tween(s10.local, 24, 64, 0, 1, EASE_IN_OUT);
              return (
                <div style={{ width: 1520, display: "flex", flexDirection: "column", alignItems: "center", gap: 38 }}>
                  <div style={{ textAlign: "center" }}>
                    <div style={{ fontFamily: FONT_MONO, fontSize: 17, color: PALETTE.emerald, letterSpacing: "0.14em" }}>BUILT-IN MONETIZATION</div>
                    <div style={{ fontFamily: FONT_SANS, fontSize: 70, fontWeight: 700, color: "#fff", letterSpacing: "-0.04em", marginTop: 6 }}>Cost-plus floor. Automatic splits.</div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 26, width: "100%" }}>
                    {[
                      { n: "1.45×", l: "COMPUTE MARGIN FLOOR", c: "#fff" },
                      { n: "15%", l: "PLATFORM COMMISSION", c: PALETTE.cyan },
                      { n: "85%", l: "CREATOR NET PAYOUT", c: PALETTE.amber },
                    ].map((s) => (
                      <div key={s.l} style={{ padding: "40px 28px", borderRadius: 22, background: "rgba(10,13,26,0.86)", border: "1.5px solid rgba(255,255,255,0.16)", textAlign: "center" }}>
                        <div style={{ fontFamily: FONT_MONO, fontSize: 92, fontWeight: 700, color: s.c, lineHeight: 1 }}>{s.n}</div>
                        <div style={{ fontFamily: FONT_MONO, fontSize: 15, color: "#cbd5e1", letterSpacing: "0.09em", marginTop: 12 }}>{s.l}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{ width: "100%", height: 32, borderRadius: 999, overflow: "hidden", display: "flex", background: "rgba(255,255,255,0.1)" }}>
                    <div style={{ width: `${85 * bar}%`, background: "linear-gradient(90deg,#ff5e3a,#ffb347)" }} />
                    <div style={{ width: `${15 * bar}%`, background: "linear-gradient(90deg,#00d4ff,#5b5bff)" }} />
                  </div>
                  <div style={{ fontFamily: FONT_MONO, fontSize: 20, color: "#e2e8f0" }}>
                    1 MESH = 1,000,000 μcredits · Reserve max → Capture actual → Refund unused
                  </div>
                </div>
              );
            }
            const lf = s10.local - 320;
            return (
              <div style={{ width: 1580, display: "flex", flexDirection: "column", alignItems: "center", gap: 38 }}>
                <div style={{ fontFamily: FONT_SANS, fontSize: 68, fontWeight: 700, color: "#fff", letterSpacing: "-0.035em" }}>Ship every agent the way you want.</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 28, width: "100%" }}>
                  {[
                    { tag: "200 OPEN", title: "PUBLIC", sub: "0 MESH · Free BYOK", foot: "Open manifest · Browser runtime", color: "#38bdf8" },
                    { tag: "403 LOCKED", title: "DISCOVERABLE", sub: "Paid / Sub · Protected", foot: "Stripe webhooks · Private prompts", color: "#ffb347" },
                    { tag: "ACL GATED", title: "PRIVATE", sub: "Invited Teams Only", foot: "HMAC signed · SSRF-safe MCP", color: "#34d399" },
                  ].map((c, i) => {
                    const p = tween(lf, i * 16, 26, 0, 1, EASE_POP);
                    return (
                      <div key={c.title} style={{ height: 470, borderRadius: 26, padding: 44, background: "rgba(10,14,28,0.82)", border: `2px solid ${c.color}88`, display: "flex", flexDirection: "column", justifyContent: "space-between", transform: `translateY(${(1 - p) * 44}px)`, opacity: Math.min(1, p * 1.4) }}>
                        <div style={{ fontFamily: FONT_MONO, fontSize: 19, color: c.color, letterSpacing: "0.1em" }}>{c.tag}</div>
                        <div>
                          <div style={{ fontFamily: FONT_SANS, fontSize: 52, fontWeight: 700, color: "#fff" }}>{c.title}</div>
                          <div style={{ fontFamily: FONT_SANS, fontSize: 22, color: "#e2e8f0", marginTop: 10 }}>{c.sub}</div>
                        </div>
                        <div style={{ fontFamily: FONT_MONO, fontSize: 15, color: "#cbd5e1" }}>{c.foot}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* S11: BLENDER 5.3.1 CYCLES RTX 3050 — Shot 3: Iridescent Glass Ribbons Finale */}
      {s11.active && (
        <AbsoluteFill style={{ opacity: s11.opacity, background: "#050712" }}>
          <Sequence from={5260} durationInFrames={500} layout="none">
            <Loop durationInFrames={325}>
              <OffthreadVideo
                src={staticFile("blender-v3/shot3.mp4")}
                muted
                style={{ width: "100%", height: "100%", objectFit: "cover", opacity: 0.78 }}
              />
            </Loop>
          </Sequence>
          <AbsoluteFill style={{ background: "radial-gradient(ellipse 70% 70% at 50% 50%, rgba(5,7,18,0.18), rgba(5,7,18,0.72))", justifyContent: "center", alignItems: "center", gap: 30 }}>
            <div style={{ fontFamily: FONT_SANS, fontSize: 174, fontWeight: 700, letterSpacing: "-0.05em", lineHeight: 0.96, background: "linear-gradient(90deg,#ffffff 18%,#38bdf8 58%,#a855f7 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", filter: "drop-shadow(0 20px 60px rgba(0,0,0,0.65))" }}>
              AgentMesh
            </div>
            <div style={{ padding: "20px 58px", borderRadius: 18, background: "#ffffff", color: "#090b14", fontFamily: FONT_MONO, fontSize: 48, fontWeight: 700, boxShadow: "0 20px 70px rgba(0,212,255,0.45)" }}>
              npm start
            </div>
            <div style={{ fontFamily: FONT_MONO, fontSize: 26, color: "#e2e8f0" }}>
              github.com/Saksham-Chhabra/agentmesh
            </div>
            <div style={{ fontFamily: FONT_SANS, fontSize: 24, color: "#cbd5e1" }}>
              Build once. Link anywhere.
            </div>
          </AbsoluteFill>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
