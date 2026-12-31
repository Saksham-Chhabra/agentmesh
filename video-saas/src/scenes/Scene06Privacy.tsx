import React from "react";
import { Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { Stage } from "../components/Stage";
import { BrowserFrame } from "../components/BrowserFrame";
import { KineticWords, SceneCrossfade, SemanticPill } from "../components/MotionPrimitives";
import { SPRING_POP, SPRING_SMOOTH, THEME } from "../theme";

const BLOCKED_FIELDS = [
  { key: "roomNumber", val: '"402"', delay: 148 },
  { key: "email", val: '"aarav.mehta@example.com"', delay: 168 },
  { key: "phone", val: '"+91 98450 11223"', delay: 188 },
  { key: "folioId", val: '"FOL-8841"', delay: 208 },
  { key: "paymentMethod", val: '"•••• 4242"', delay: 228 },
];

const ALLOWED_FIELDS = [
  { key: "dietary", val: '["gluten_free"]', delay: 256 },
  { key: "budget", val: '"₹2,800 for two"', delay: 274 },
  { key: "partySize", val: "2", delay: 292 },
  { key: "neighborhood", val: '"Indiranagar"', delay: 310 },
];

export const Scene06Privacy: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const leftEnter = spring({ frame: frame - 8, fps, config: SPRING_SMOOTH });
  const rightEnter = spring({ frame: frame - 90, fps, config: SPRING_SMOOTH });
  const shieldPop = spring({ frame: frame - 125, fps, config: SPRING_POP });
  const packetT = interpolate(frame, [260, 390], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const packetX = interpolate(packetT, [0, 1], [590, 1185]);

  return (
    <SceneCrossfade durationFrames={480} fadeInFrames={12} fadeOutFrames={12}>
      <Stage accent="crimson">
        {/* Header */}
        <div
          style={{
            position: "absolute",
            top: 44,
            left: 64,
            right: 64,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <KineticWords
            text="Cross-origin delegation. Zero PII leaks."
            fontSize={50}
            align="left"
            delay={4}
            highlight={{ Zero: THEME.sage, PII: THEME.crimson }}
          />
          <SemanticPill label="SLY_DATA PRIVACY FIREWALL" tone="crimson" delay={16} />
        </div>

        {/* Clean 3-column flex layout — guaranteed zero overlap, uncropped 16:10 viewports */}
        <div
          style={{
            position: "absolute",
            top: 176,
            left: 64,
            right: 64,
            display: "flex",
            alignItems: "flex-start",
            gap: 28,
            boxSizing: "border-box",
          }}
        >
          {/* Left: Palm Courtyard Hotel */}
          <div
            style={{
              width: 560,
              flexShrink: 0,
              opacity: leftEnter,
              transform: `translateX(${(1 - leftEnter) * -45}px)`,
              display: "flex",
              flexDirection: "column",
              gap: 18,
            }}
          >
            <BrowserFrame
              url="palm-courtyard  ·  :5183"
              badgeText="GUEST PORTAL"
              badgeColor={THEME.hotelGreen}
              accentColor="rgba(139,111,71,0.55)"
              width={560}
              height={394}
              darkChrome={false}
            >
              <Img
                src={staticFile("captures/hotel-dining.png")}
                style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center top" }}
              />
            </BrowserFrame>

            <div
              style={{
                padding: "18px 22px",
                borderRadius: 16,
                backgroundColor: THEME.hotelBg,
                color: THEME.hotelInk,
                border: `1px solid ${THEME.hotelBrass}88`,
                boxShadow: "0 18px 40px rgba(0,0,0,0.45)",
                opacity: interpolate(frame, [42, 68], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
                boxSizing: "border-box",
              }}
            >
              <div style={{ fontFamily: THEME.fontMono, fontSize: 12, color: THEME.hotelBrass, marginBottom: 6, fontWeight: 600 }}>
                AARAV MEHTA · ROOM 402 · FOL-8841
              </div>
              <div style={{ fontSize: 19, fontWeight: 500, lineHeight: 1.4 }}>
                “Book a quiet, gluten-free dinner tonight near the hotel.”
              </div>
            </div>
          </div>

          {/* Center: sly_data Firewall */}
          <div
            style={{
              flex: 1,
              minWidth: 0,
              display: "flex",
              flexDirection: "column",
              gap: 16,
              boxSizing: "border-box",
            }}
          >
            <div
              style={{
                padding: "18px 20px",
                borderRadius: 16,
                backgroundColor: "rgba(22, 16, 18, 0.95)",
                border: `1px solid ${THEME.crimsonBorder}`,
                boxShadow: "0 20px 50px rgba(0,0,0,0.55)",
                opacity: shieldPop,
                transform: `scale(${0.94 + 0.06 * shieldPop})`,
                boxSizing: "border-box",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 12 }}>
                <ShieldAlert size={20} color={THEME.crimson} />
                <span style={{ fontFamily: THEME.fontMono, fontSize: 14, fontWeight: 600, color: THEME.crimson }}>
                  STRIPPED · sly_data (never crosses origin)
                </span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                {BLOCKED_FIELDS.map((f) => {
                  const p = spring({ frame: frame - f.delay, fps, config: SPRING_SMOOTH });
                  return (
                    <div
                      key={f.key}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 12,
                        padding: "7px 12px",
                        borderRadius: 9,
                        backgroundColor: "rgba(226,125,125,0.09)",
                        border: "1px solid rgba(226,125,125,0.22)",
                        fontFamily: THEME.fontMono,
                        fontSize: 13.5,
                        opacity: p,
                        transform: `translateX(${(1 - p) * -14}px)`,
                      }}
                    >
                      <span style={{ color: "#e9bcbc", textDecoration: "line-through", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {f.key}: {f.val}
                      </span>
                      <span style={{ color: THEME.crimson, fontSize: 11.5, fontWeight: 700, flexShrink: 0 }}>
                        BLOCKED
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div
              style={{
                padding: "18px 20px",
                borderRadius: 16,
                backgroundColor: "rgba(13, 21, 17, 0.95)",
                border: `1px solid ${THEME.sageBorder}`,
                boxShadow: "0 20px 50px rgba(0,0,0,0.55)",
                opacity: interpolate(frame, [242, 266], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
                boxSizing: "border-box",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 12 }}>
                <ShieldCheck size={20} color={THEME.sage} />
                <span style={{ fontFamily: THEME.fontMono, fontSize: 14, fontWeight: 600, color: THEME.sage }}>
                  FORWARDED → peer:saffron_ember
                </span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                {ALLOWED_FIELDS.map((f) => {
                  const p = spring({ frame: frame - f.delay, fps, config: SPRING_SMOOTH });
                  return (
                    <div
                      key={f.key}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 12,
                        padding: "7px 12px",
                        borderRadius: 9,
                        backgroundColor: "rgba(92,214,141,0.08)",
                        border: "1px solid rgba(92,214,141,0.22)",
                        fontFamily: THEME.fontMono,
                        fontSize: 13.5,
                        opacity: p,
                      }}
                    >
                      <span style={{ color: "#cfeede", whiteSpace: "nowrap" }}>
                        {f.key}: {f.val}
                      </span>
                      <span style={{ color: THEME.sage, fontSize: 11.5, fontWeight: 700, flexShrink: 0 }}>OK</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: DineBook / Saffron & Ember */}
          <div
            style={{
              width: 560,
              flexShrink: 0,
              opacity: rightEnter,
              transform: `translateX(${(1 - rightEnter) * 45}px)`,
              display: "flex",
              flexDirection: "column",
              gap: 18,
            }}
          >
            <BrowserFrame
              url="dinebook  ·  :5181"
              badgeText="PEER ONLINE"
              badgeColor={THEME.dinebookAccent}
              accentColor="rgba(229,169,82,0.55)"
              width={560}
              height={394}
            >
              <Img
                src={staticFile("captures/dinebook-saffron.png")}
                style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center top" }}
              />
            </BrowserFrame>

            <div
              style={{
                padding: "18px 22px",
                borderRadius: 16,
                backgroundColor: THEME.dinebookBg,
                color: "#f5efe6",
                border: `1px solid ${THEME.dinebookAccent}55`,
                boxShadow: "0 18px 40px rgba(0,0,0,0.45)",
                opacity: interpolate(frame, [335, 365], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
                boxSizing: "border-box",
              }}
            >
              <div style={{ fontFamily: THEME.fontMono, fontSize: 12, color: THEME.dinebookAccent, marginBottom: 6, fontWeight: 600 }}>
                SAFFRON &amp; EMBER · 5 MIN WALK
              </div>
              <div style={{ fontSize: 19, fontWeight: 500, lineHeight: 1.4 }}>
                “Heated Garden Patio open at 7:30 PM · gluten-free hearth menu ready.”
              </div>
            </div>
          </div>
        </div>

        {/* Clean scrubbed payload packet travelling beneath the 3 columns */}
        <div
          style={{
            position: "absolute",
            left: 64,
            right: 64,
            top: 842,
            height: 4,
            borderRadius: 99,
            backgroundColor: "rgba(255,255,255,0.08)",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${packetT * 100}%`,
              borderRadius: 99,
              background: `linear-gradient(90deg, ${THEME.hotelBrass}, ${THEME.sage})`,
            }}
          />
        </div>
        {packetT > 0.02 && packetT < 0.98 && (
          <div
            style={{
              position: "absolute",
              left: packetX,
              top: 822,
              padding: "8px 16px",
              borderRadius: 99,
              backgroundColor: THEME.sage,
              color: "#08120c",
              fontFamily: THEME.fontMono,
              fontSize: 13.5,
              fontWeight: 700,
              boxShadow: `0 0 28px ${THEME.sage}`,
              zIndex: 50,
            }}
          >
            ✓ scrubbed payload
          </div>
        )}
      </Stage>
    </SceneCrossfade>
  );
};
