import React from "react";
import { Easing, Img, OffthreadVideo, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { CheckCircle2, Shield } from "lucide-react";
import { Stage } from "../components/Stage";
import { BrowserFrame } from "../components/BrowserFrame";
import { KineticWords, SceneCrossfade, SemanticPill, VectorCursor } from "../components/MotionPrimitives";
import { SPRING_POP, SPRING_SMOOTH, THEME } from "../theme";
import type { SceneMediaProps } from "./Scene02Solution";

const DISH_GALLERY = [
  { name: "Saffron & Ember", meta: "4.7★ · ₹2,600", img: "images/saffron-ember.jpg" },
  { name: "Burma Burma", meta: "4.5★ · ₹1,700", img: "images/burma-burma.jpg" },
  { name: "The Fatty Bao", meta: "4.3★ · ₹1,800", img: "images/fatty-bao.jpg" },
  { name: "Toit", meta: "4.4★ · ₹2,200", img: "images/toit.jpg" },
];

export const Scene07MCP: React.FC<SceneMediaProps> = ({ hasClips = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({ frame: frame - 8, fps, config: SPRING_SMOOTH });
  const modalPop = spring({ frame: frame - 105, fps, config: SPRING_POP });
  const confirmed = frame >= 225;
  const confirmPop = spring({ frame: frame - 225, fps, config: SPRING_POP });

  const cursorX = interpolate(frame, [130, 198], [920, 1085], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const cursorY = interpolate(frame, [130, 198], [620, 540], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const clicking = frame > 196 && frame < 214;

  return (
    <SceneCrossfade durationFrames={420} fadeInFrames={12} fadeOutFrames={12}>
      <Stage accent="amber">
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
            text="Consent first. Then real MCP action."
            fontSize={52}
            align="left"
            delay={4}
            highlight={{ MCP: THEME.amber, real: THEME.sage }}
          />
          <SemanticPill label="POST :6101/mcp · create_reservation" tone="amber" delay={14} />
        </div>

        {/* Left: Real DineBook Tour Capture */}
        <div
          style={{
            position: "absolute",
            left: 88,
            top: 158,
            opacity: enter,
            transform: `translateY(${(1 - enter) * 45}px)`,
          }}
        >
          <BrowserFrame
            url="dinebook.local/restaurants/saffron-ember"
            badgeText="WWAW PARTNER"
            badgeColor={THEME.dinebookAccent}
            accentColor="rgba(229,169,82,0.5)"
            width={1060}
            height={680}
          >
            {hasClips ? (
              <OffthreadVideo
                src={staticFile("clips/dinebook-tour.mp4")}
                style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
              />
            ) : (
              <Img
                src={staticFile("captures/dinebook-directory.png")}
                style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
              />
            )}
          </BrowserFrame>
        </div>

        {/* Right: Connected Restaurant Photo Strip */}
        <div
          style={{
            position: "absolute",
            right: 88,
            top: 158,
            width: 630,
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 16,
          }}
        >
          {DISH_GALLERY.map((d, i) => {
            const p = spring({ frame: frame - (20 + i * 10), fps, config: SPRING_SMOOTH });
            return (
              <div
                key={d.name}
                style={{
                  position: "relative",
                  height: 158,
                  borderRadius: 16,
                  overflow: "hidden",
                  border: `1px solid ${THEME.borderStrong}`,
                  opacity: p,
                  transform: `translateY(${(1 - p) * 24}px)`,
                }}
              >
                <Img src={staticFile(d.img)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    background: "linear-gradient(180deg, transparent 35%, rgba(11,9,8,0.92) 100%)",
                    padding: 14,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "flex-end",
                  }}
                >
                  <div style={{ fontFamily: THEME.fontSerifDine, fontSize: 22, fontWeight: 600, color: "#f5efe6" }}>
                    {d.name}
                  </div>
                  <div style={{ fontFamily: THEME.fontMono, fontSize: 12, color: THEME.dinebookAccent }}>{d.meta}</div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Origin Consent + MCP Write Gate Card */}
        {!confirmed ? (
          <div
            style={{
              position: "absolute",
              right: 88,
              top: 506,
              width: 630,
              padding: "26px 28px",
              borderRadius: 20,
              backgroundColor: "rgba(18, 20, 24, 0.96)",
              backdropFilter: "blur(20px)",
              border: `1px solid ${THEME.steelBorder}`,
              boxShadow: "0 28px 70px rgba(0,0,0,0.7)",
              opacity: modalPop,
              transform: `scale(${0.9 + 0.1 * modalPop})`,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
              <Shield size={22} color={THEME.steel} />
              <span style={{ fontFamily: THEME.fontMono, fontSize: 14, color: THEME.steel, fontWeight: 600 }}>
                ORIGIN CONSENT &amp; WRITE GATE
              </span>
            </div>
            <div style={{ fontSize: 22, fontWeight: 600, color: THEME.textPrimary, marginBottom: 10 }}>
              Allow booking on DineBook (:6101)?
            </div>
            <div
              style={{
                fontFamily: THEME.fontMono,
                fontSize: 14,
                color: THEME.textSecondary,
                backgroundColor: THEME.bgCanvas,
                padding: "12px 16px",
                borderRadius: 10,
                border: `1px solid ${THEME.borderHairline}`,
                marginBottom: 18,
              }}
            >
              tool: create_reservation · writeConfirmed: true
              <br />
              idempotencyKey: idem_vh_730pm_2p
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}>
              <div
                style={{
                  padding: "10px 20px",
                  borderRadius: 10,
                  backgroundColor: "rgba(255,255,255,0.06)",
                  color: THEME.textSecondary,
                  fontSize: 16,
                  fontWeight: 500,
                }}
              >
                Cancel
              </div>
              <div
                style={{
                  padding: "10px 22px",
                  borderRadius: 10,
                  backgroundColor: clicking ? "#46b877" : THEME.sage,
                  color: "#08120c",
                  fontSize: 16,
                  fontWeight: 700,
                  transform: clicking ? "scale(0.95)" : "scale(1)",
                }}
              >
                Confirm Reservation →
              </div>
            </div>
          </div>
        ) : (
          <div
            style={{
              position: "absolute",
              right: 88,
              top: 506,
              width: 630,
              padding: "28px 30px",
              borderRadius: 20,
              backgroundColor: "rgba(12, 22, 16, 0.96)",
              border: `1px solid ${THEME.sageBorder}`,
              boxShadow: "0 28px 70px rgba(0,0,0,0.7)",
              opacity: confirmPop,
              transform: `scale(${0.92 + 0.08 * confirmPop})`,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
              <CheckCircle2 size={30} color={THEME.sage} />
              <div>
                <div style={{ fontSize: 24, fontWeight: 600, color: THEME.textPrimary }}>Reservation Confirmed</div>
                <div style={{ fontFamily: THEME.fontMono, fontSize: 13.5, color: THEME.sage }}>
                  TP-4821 · SYNCED TO BOTH SITES
                </div>
              </div>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                paddingTop: 14,
                borderTop: `1px solid ${THEME.sageBorder}`,
                fontFamily: THEME.fontMono,
                fontSize: 15,
                color: THEME.textSecondary,
              }}
            >
              <span>Saffron &amp; Ember · Patio</span>
              <span style={{ color: THEME.textPrimary }}>7:30 PM · 2 guests</span>
            </div>
            <div style={{ marginTop: 12, display: "flex", gap: 10 }}>
              <span
                style={{
                  fontFamily: THEME.fontMono,
                  fontSize: 12.5,
                  padding: "4px 12px",
                  borderRadius: 99,
                  background: THEME.hotelBg,
                  color: THEME.hotelInk,
                  fontWeight: 600,
                }}
              >
                ✓ Palm Courtyard Guest Portal
              </span>
              <span
                style={{
                  fontFamily: THEME.fontMono,
                  fontSize: 12.5,
                  padding: "4px 12px",
                  borderRadius: 99,
                  background: THEME.dinebookBg,
                  color: THEME.dinebookAccent,
                  border: `1px solid ${THEME.dinebookAccent}55`,
                }}
              >
                ✓ DineBook /profile
              </span>
            </div>
          </div>
        )}

        <VectorCursor x={cursorX} y={cursorY} clicking={clicking} opacity={frame > 125 && frame < 235 ? 1 : 0} />
      </Stage>
    </SceneCrossfade>
  );
};

