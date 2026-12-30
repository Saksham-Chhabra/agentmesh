import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import { BrowserFrame } from "./BrowserFrame";
import { beatEnvelope, EASE_IN_OUT, FONT_MONO, FONT_SANS, PALETTE, tween } from "./motion";
import { CalloutPin, FeatureBanner } from "./Overlays";

/**
 * Act 1 (0 - 960f @ 60fps = 0:00 - 0:16)
 * All beats overlap smoothly via beatEnvelope (zero hard cuts!).
 */
export const Act1V2: React.FC = () => {
  const f = useCurrentFrame();

  // Beat 1: 3D exploding fan of all 3 real apps (0 - 205f)
  const b1 = beatEnvelope(f, 0, 205, 18, 22);
  // Beat 2: Split live-scrolling StayFinder vs DineBook + red blocked divider (195 - 455f)
  const b2 = beatEnvelope(f, 195, 455, 22, 22);
  // Beat 3: Fast 3-angle DineBook feature flash (445 - 700f)
  const b3 = beatEnvelope(f, 445, 700, 22, 22);
  // Beat 4: Rocket Z-zoom into real AgentMesh Landing hero (690 - 965f)
  const b4 = beatEnvelope(f, 690, 965, 24, 24);

  return (
    <AbsoluteFill style={{ perspective: 1900 }}>
      {/* B1: 3D Fan of All 3 Real Apps */}
      {b1.active && (
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            opacity: b1.opacity,
            filter: b1.blur > 0.3 ? `blur(${b1.blur.toFixed(1)}px)` : undefined,
          }}
        >
          {(() => {
            const fan = tween(b1.local, 10, 56, 0, 1);
            const push = tween(b1.local, 0, b1.dur, 0.92, 1.06, EASE_IN_OUT);
            return (
              <div style={{ position: "relative", width: 1920, height: 1080, transform: `scale(${push})`, transformStyle: "preserve-3d" }}>
                <BrowserFrame
                  url="localhost:5182 · StayFinder"
                  accent={PALETTE.emerald}
                  image="stayfinder-home.png"
                  width={900}
                  height={560}
                  style={{ position: "absolute", left: 80, top: 270 }}
                  transform={`translateX(${(1 - fan) * 180}px) translateZ(${-140 * fan}px) rotateY(${22 * fan}deg) rotateZ(${-4 * fan}deg)`}
                />
                <BrowserFrame
                  url="localhost:5181 · DineBook"
                  accent={PALETTE.coral}
                  image="dinebook-home.png"
                  width={900}
                  height={560}
                  style={{ position: "absolute", right: 80, top: 270 }}
                  transform={`translateX(${(fan - 1) * 180}px) translateZ(${-140 * fan}px) rotateY(${-22 * fan}deg) rotateZ(${4 * fan}deg)`}
                />
                <BrowserFrame
                  url="localhost:5173 · AgentMesh"
                  accent={PALETTE.cyan}
                  image="agentmesh-landing.png"
                  width={1060}
                  height={640}
                  style={{ position: "absolute", left: 430, top: 210 }}
                  transform={`translateZ(${80 * fan}px) rotateX(${(1 - fan) * 14 + 3}deg)`}
                />
                <div
                  style={{
                    position: "absolute",
                    top: 66,
                    left: 0,
                    right: 0,
                    textAlign: "center",
                    transform: `translateY(${(1 - fan) * 32}px)`,
                  }}
                >
                  <div
                    style={{
                      display: "inline-block",
                      fontFamily: FONT_SANS,
                      fontSize: 96,
                      fontWeight: 700,
                      letterSpacing: "-0.04em",
                      color: "#ffffff",
                      textShadow: "0 18px 60px rgba(0,0,0,0.65)",
                      lineHeight: 0.98,
                    }}
                  >
                    Your AI agents are{" "}
                    <span
                      style={{
                        background: "linear-gradient(90deg, #ff5e3a, #ffb347, #ec4899)",
                        WebkitBackgroundClip: "text",
                        WebkitTextFillColor: "transparent",
                      }}
                    >
                      trapped.
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* B2: Whip-pan split — Live StayFinder vs DineBook scrolling + bouncing signal */}
      {b2.active && (
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            opacity: b2.opacity,
            filter: b2.blur > 0.3 ? `blur(${b2.blur.toFixed(1)}px)` : undefined,
          }}
        >
          {(() => {
            const slide = tween(b2.local, 0, 44, 0, 1);
            const cyc = (b2.local % 90) / 90;
            const beamX = cyc < 0.55 ? 360 + (cyc / 0.55) * 580 : 940 - ((cyc - 0.55) / 0.45) * 260;
            return (
              <div style={{ position: "relative", width: 1920, height: 1080 }}>
                <div style={{ position: "absolute", top: 54, left: 0, right: 0, textAlign: "center" }}>
                  <div style={{ fontFamily: FONT_SANS, fontSize: 66, fontWeight: 700, color: "#fff", letterSpacing: "-0.035em", textShadow: "0 10px 40px rgba(0,0,0,0.6)" }}>
                    Two smart websites. Zero connection.
                  </div>
                </div>

                <Sequence from={195} durationInFrames={260} layout="none">
                  <BrowserFrame
                    url="stayfinder.local:5182"
                    accent={PALETTE.emerald}
                    video="stayfinder-browse.mp4"
                    playbackRate={1.8}
                    trimBefore={90}
                    width={830}
                    height={590}
                    style={{ position: "absolute", left: 72, top: 205 }}
                    transform={`translateX(${(1 - slide) * -220}px) perspective(1600px) rotateY(9deg)`}
                  />
                </Sequence>
                <Sequence from={195} durationInFrames={260} layout="none">
                  <BrowserFrame
                    url="dinebook.local:5181"
                    accent={PALETTE.coral}
                    video="dinebook-browse.mp4"
                    playbackRate={1.8}
                    trimBefore={90}
                    width={830}
                    height={590}
                    style={{ position: "absolute", right: 72, top: 205 }}
                    transform={`translateX(${(1 - slide) * 220}px) perspective(1600px) rotateY(-9deg)`}
                  />
                </Sequence>

                {/* Glowing vertical barrier */}
                <div
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: 170,
                    bottom: 130,
                    width: 6,
                    transform: "translateX(-50%)",
                    borderRadius: 999,
                    background: "linear-gradient(180deg, transparent, #ff5e3a, #fb7185, #ff5e3a, transparent)",
                    boxShadow: "0 0 36px #ff5e3a",
                  }}
                />
                {/* Blocked request beam */}
                <div
                  style={{
                    position: "absolute",
                    left: beamX,
                    top: 520,
                    width: 30,
                    height: 30,
                    borderRadius: 999,
                    transform: "translate(-50%, -50%)",
                    background: "#fb7185",
                    boxShadow: "0 0 32px #fb7185, 0 0 64px #ff5e3a",
                  }}
                />
                <div
                  style={{
                    position: "absolute",
                    left: "50%",
                    bottom: 72,
                    transform: "translateX(-50%)",
                    padding: "14px 32px",
                    borderRadius: 999,
                    background: "rgba(25, 10, 16, 0.92)",
                    border: "2px solid #fb7185",
                    fontFamily: FONT_MONO,
                    fontSize: 22,
                    fontWeight: 700,
                    color: "#fecdd3",
                    letterSpacing: "0.08em",
                    boxShadow: "0 18px 48px rgba(255,94,58,0.35)",
                  }}
                >
                  ✕ CROSS-ORIGIN BLOCKED · SILOED DATA
                </div>

                <CalloutPin label="Hotel rooms only" sub="Can't read menus" accent={PALETTE.emerald} x={240} y={845} frame={b2.local} delay={22} />
                <CalloutPin label="Live tables only" sub="No API to other AIs" accent={PALETTE.coral} x={1680} y={845} frame={b2.local} delay={34} align="right" />
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* B3: Fast 3-angle DineBook feature switches (every ~1.5s inside ONE beat!) */}
      {b3.active && (
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            opacity: b3.opacity,
            filter: b3.blur > 0.3 ? `blur(${b3.blur.toFixed(1)}px)` : undefined,
          }}
        >
          {(() => {
            const sub = Math.min(2, Math.floor(b3.local / 92));
            const sl = b3.local - sub * 92;
            const shots = [
              { img: "dinebook-directory.png", url: "localhost:5181/restaurants", tag: "LIVE MENUS", sub: "8 Bengaluru venues · Real INR pricing", rot: 7, scale: 1.06, oy: "40%" },
              { img: "dinebook-detail.png", url: "localhost:5181/restaurants/saffron-ember", tag: "OPEN TABLES", sub: "Ratings, seating zones & live slots", rot: -6, scale: 1.12, oy: "65%" },
              { img: "dinebook-booking.png", url: "localhost:5181/book/saffron-ember", tag: "REAL BOOKINGS", sub: "Private email & phone · Instant reserve", rot: 4, scale: 1.04, oy: "50%" },
            ][sub]!;
            const punch = tween(sl, 0, 26, 0, 1);
            return (
              <div style={{ position: "relative", width: 1920, height: 1080, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 92px" }}>
                <FeatureBanner
                  kicker={`DINEBOOK · ${sub + 1} / 3`}
                  title={shots.tag}
                  subtitle={shots.sub}
                  accent={PALETTE.amber}
                  frame={sl}
                  delay={0}
                  style={{ width: 520, zIndex: 5 }}
                />
                <BrowserFrame
                  url={shots.url}
                  accent={PALETTE.coral}
                  image={shots.img}
                  width={1140}
                  height={710}
                  innerScale={shots.scale + punch * 0.04}
                  innerOrigin={`50% ${shots.oy}`}
                  transform={`perspective(1700px) rotateY(${shots.rot * -1}deg) rotateX(${(1 - punch) * 6 + 2}deg) translateX(${(1 - punch) * 70}px)`}
                />
              </div>
            );
          })()}
        </AbsoluteFill>
      )}

      {/* B4: Rocket Z-zoom into REAL AgentMesh Landing Hero */}
      {b4.active && (
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            opacity: b4.opacity,
            filter: b4.blur > 0.3 ? `blur(${b4.blur.toFixed(1)}px)` : undefined,
          }}
        >
          {(() => {
            const z = tween(b4.local, 0, 56, 0, 1);
            const drift = tween(b4.local, 0, b4.dur, 0, 1, EASE_IN_OUT);
            return (
              <div style={{ position: "relative", width: 1920, height: 1080, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 34 }}>
                <div style={{ textAlign: "center", transform: `translateY(${(1 - z) * 32}px)` }}>
                  <div style={{ fontFamily: FONT_MONO, fontSize: 18, color: PALETTE.cyan, letterSpacing: "0.14em", marginBottom: 10 }}>
                    INTRODUCING THE CONNECTED AI WEB
                  </div>
                  <div
                    style={{
                      fontFamily: FONT_SANS,
                      fontSize: 98,
                      fontWeight: 700,
                      letterSpacing: "-0.045em",
                      lineHeight: 0.96,
                      background: "linear-gradient(90deg, #ffffff 10%, #00d4ff 55%, #a855f7 100%)",
                      WebkitBackgroundClip: "text",
                      WebkitTextFillColor: "transparent",
                    }}
                  >
                    Meet AgentMesh.
                  </div>
                </div>

                <BrowserFrame
                  url="localhost:5173 · AgentMesh Control Plane"
                  accent={PALETTE.indigo}
                  image="agentmesh-landing.png"
                  width={1260}
                  height={650}
                  innerScale={1.0 + drift * 0.08}
                  innerOrigin="68% 58%"
                  transform={`perspective(1800px) rotateX(${10 - z * 7}deg) rotateY(${-8 + drift * 12}deg) scale(${0.78 + 0.22 * z})`}
                />
                <CalloutPin
                  label="Live agent graph"
                  sub="coordinator → mcp · peer:alias"
                  accent={PALETTE.cyan}
                  x={1360}
                  y={610}
                  frame={b4.local}
                  delay={36}
                  align="right"
                />
              </div>
            );
          })()}
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
