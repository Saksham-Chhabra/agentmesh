import React from "react";
import { THEME } from "../theme";

interface BrowserFrameProps {
  url: string;
  badgeText?: string;
  badgeColor?: string;
  accentColor?: string;
  width: number;
  height: number;
  tiltX?: number;
  tiltY?: number;
  scale?: number;
  translateX?: number;
  translateY?: number;
  opacity?: number;
  darkChrome?: boolean;
  children: React.ReactNode;
}

export const BrowserFrame: React.FC<BrowserFrameProps> = ({
  url,
  badgeText,
  badgeColor = THEME.sage,
  accentColor = "rgba(255,255,255,0.16)",
  width,
  height,
  tiltX = 0,
  tiltY = 0,
  scale = 1,
  translateX = 0,
  translateY = 0,
  opacity = 1,
  darkChrome = true,
  children,
}) => {
  const barBg = darkChrome ? "#111419" : "#ebe6dc";
  const barBorder = darkChrome ? "rgba(255,255,255,0.08)" : "rgba(28,38,35,0.12)";
  const urlBg = darkChrome ? "rgba(255,255,255,0.05)" : "rgba(28,38,35,0.07)";
  const urlInk = darkChrome ? "#aeb6c2" : "#3a4540";

  return (
    <div
      style={{
        width,
        height,
        opacity,
        transform: `perspective(1600px) translate3d(${translateX}px, ${translateY}px, 0) scale(${scale}) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`,
        transformOrigin: "center center",
        borderRadius: 18,
        overflow: "hidden",
        backgroundColor: darkChrome ? "#0b0c0e" : "#f6f3ed",
        boxShadow: `0 0 0 1px ${accentColor}, 0 24px 70px -18px rgba(0,0,0,0.78), 0 60px 130px -30px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.12)`,
        display: "flex",
        flexDirection: "column",
        willChange: "transform, opacity",
      }}
    >
      {/* Titlebar / URL Chrome */}
      <div
        style={{
          height: 44,
          flexShrink: 0,
          backgroundColor: barBg,
          borderBottom: `1px solid ${barBorder}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 16px",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ width: 11, height: 11, borderRadius: 99, background: "#e27d7d", opacity: 0.78 }} />
          <span style={{ width: 11, height: 11, borderRadius: 99, background: "#d8a75c", opacity: 0.78 }} />
          <span style={{ width: 11, height: 11, borderRadius: 99, background: "#5cd68d", opacity: 0.78 }} />
        </div>

        <div
          style={{
            flex: 1,
            maxWidth: 520,
            height: 26,
            borderRadius: 7,
            backgroundColor: urlBg,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "0 12px",
            fontFamily: THEME.fontMono,
            fontSize: 12.5,
            color: urlInk,
            letterSpacing: "0.01em",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {url}
        </div>

        <div style={{ minWidth: 110, display: "flex", justifyContent: "flex-end" }}>
          {badgeText ? (
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "3px 10px",
                borderRadius: 99,
                fontFamily: THEME.fontMono,
                fontSize: 11,
                fontWeight: 500,
                color: badgeColor,
                backgroundColor: darkChrome ? "rgba(255,255,255,0.05)" : "rgba(28,38,35,0.08)",
                border: `1px solid ${badgeColor}44`,
                whiteSpace: "nowrap",
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 99,
                  backgroundColor: badgeColor,
                }}
              />
              {badgeText}
            </div>
          ) : null}
        </div>
      </div>

      {/* Viewport */}
      <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>{children}</div>
    </div>
  );
};

