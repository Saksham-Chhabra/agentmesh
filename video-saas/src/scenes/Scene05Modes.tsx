import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Coins, Globe, Lock } from "lucide-react";
import { Stage } from "../components/Stage";
import { KineticWords, SceneCrossfade, SemanticPill } from "../components/MotionPrimitives";
import { SPRING_POP, SPRING_SNAPPY, THEME } from "../theme";

const CARDS = [
  {
    key: "public",
    badge: "public",
    title: "Free & Open",
    price: "0 MESH",
    sub: "Browser Local (BYOK)",
    bullets: [
      "Raw network.json open (200 OK)",
      "Visitor's own API key in memory",
      "Zero server compute cost",
    ],
    color: THEME.sage,
    bg: THEME.sageBg,
    border: THEME.sageBorder,
    Icon: Globe,
    delay: 24,
  },
  {
    key: "private",
    badge: "private",
    title: "Team ACL-Gated",
    price: "Compute Only",
    sub: "Hidden from marketplace",
    bullets: [
      "Invite teammates by email ACL",
      "read / execute / manage scopes",
      "Instant access revocation",
    ],
    color: THEME.steel,
    bg: THEME.steelBg,
    border: THEME.steelBorder,
    Icon: Lock,
    delay: 52,
  },
  {
    key: "discoverable",
    badge: "discoverable",
    title: "Hosted & Monetized",
    price: "85% Creator",
    sub: "Pay-per-run or monthly plan",
    bullets: [
      "Protected source (403 raw JSON)",
      "Dynamic cost + 1.45× margin floor",
      "Paid even on Hosted BYOK",
    ],
    color: THEME.amber,
    bg: THEME.amberBg,
    border: THEME.amberBorder,
    Icon: Coins,
    delay: 80,
  },
] as const;

export const Scene05Modes: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const patchOpacity = interpolate(frame, [210, 232], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const bump = spring({ frame: frame - 245, fps, config: SPRING_POP });

  return (
    <SceneCrossfade durationFrames={390} fadeInFrames={12} fadeOutFrames={12}>
      <Stage accent="amber">
        <div
          style={{
            position: "absolute",
            top: 66,
            left: 0,
            right: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 16,
          }}
        >
          <SemanticPill label="VISIBILITY GOVERNS PRICING" tone="neutral" delay={4} />
          <KineticWords
            text="One network. Three ways to run."
            fontSize={66}
            delay={10}
            highlight={{ Three: THEME.amber }}
          />
        </div>

        {/* 3 Semantic Glass Cards */}
        <div
          style={{
            position: "absolute",
            top: 280,
            left: 96,
            right: 96,
            display: "flex",
            gap: 32,
          }}
        >
          {CARDS.map((c) => {
            const p = spring({ frame: frame - c.delay, fps, config: SPRING_SNAPPY });
            const pop = spring({ frame: frame - (c.delay + 8), fps, config: SPRING_POP });
            return (
              <div
                key={c.key}
                style={{
                  flex: 1,
                  padding: "36px 34px",
                  borderRadius: 22,
                  backgroundColor: c.bg,
                  border: `1px solid ${c.border}`,
                  boxShadow: `0 24px 60px -20px rgba(0,0,0,0.65), inset 0 1px 0 ${c.color}40`,
                  opacity: p,
                  transform: `translateY(${(1 - p) * 56}px)`,
                  display: "flex",
                  flexDirection: "column",
                  gap: 20,
                  minHeight: 455,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div
                    style={{
                      width: 60,
                      height: 60,
                      borderRadius: 16,
                      backgroundColor: "rgba(8,9,11,0.55)",
                      border: `1px solid ${c.border}`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      transform: `scale(${pop})`,
                    }}
                  >
                    <c.Icon size={30} color={c.color} />
                  </div>
                  <span
                    style={{
                      fontFamily: THEME.fontMono,
                      fontSize: 14,
                      color: c.color,
                      padding: "5px 14px",
                      borderRadius: 99,
                      border: `1px solid ${c.border}`,
                      backgroundColor: "rgba(8,9,11,0.45)",
                    }}
                  >
                    {c.badge}
                  </span>
                </div>

                <div>
                  <div style={{ fontSize: 32, fontWeight: 600, color: THEME.textPrimary, letterSpacing: "-0.02em" }}>
                    {c.title}
                  </div>
                  <div style={{ fontSize: 17, color: THEME.textSecondary, marginTop: 6 }}>{c.sub}</div>
                </div>

                <div
                  style={{
                    fontFamily: THEME.fontMono,
                    fontSize: 38,
                    fontWeight: 600,
                    color: c.color,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {c.price}
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 4 }}>
                  {c.bullets.map((b) => (
                    <div
                      key={b}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        fontSize: 18,
                        color: THEME.textPrimary,
                        opacity: 0.9,
                      }}
                    >
                      <span style={{ width: 6, height: 6, borderRadius: 99, backgroundColor: c.color, flexShrink: 0 }} />
                      {b}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Immutable version bump strip */}
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 126,
            display: "flex",
            justifyContent: "center",
            opacity: patchOpacity,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 20,
              padding: "16px 28px",
              borderRadius: 16,
              backgroundColor: THEME.bgSurface,
              border: `1px solid ${THEME.borderStrong}`,
              fontFamily: THEME.fontMono,
              fontSize: 18,
              boxShadow: "0 16px 40px rgba(0,0,0,0.5)",
            }}
          >
            <span style={{ color: THEME.textMuted }}>Price change → auto patch bump:</span>
            <span style={{ color: THEME.textSecondary, padding: "4px 12px", borderRadius: 8, background: "rgba(255,255,255,0.06)" }}>
              v1.0.0 (locked)
            </span>
            <span style={{ color: THEME.amber }}>→</span>
            <span
              style={{
                color: THEME.sage,
                padding: "4px 12px",
                borderRadius: 8,
                background: THEME.sageBg,
                border: `1px solid ${THEME.sageBorder}`,
                transform: `scale(${0.9 + 0.1 * bump})`,
              }}
            >
              v1.0.1 (new snapshot)
            </span>
          </div>
        </div>
      </Stage>
    </SceneCrossfade>
  );
};

