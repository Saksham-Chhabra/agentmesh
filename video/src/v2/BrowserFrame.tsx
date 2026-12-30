import React from "react";
import { Img, OffthreadVideo, staticFile } from "remotion";
import { FONT_MONO } from "./motion";

interface BrowserFrameProps {
  url: string;
  accent?: string;
  width?: number;
  height?: number;
  /** Either a static PNG capture or an MP4 screen recording inside public/captures/ */
  image?: string;
  video?: string;
  playbackRate?: number;
  trimBefore?: number;
  /** Optional inner crop / zoom for macro feature focus */
  innerScale?: number;
  innerOrigin?: string;
  innerPanY?: number;
  transform?: string;
  opacity?: number;
  blur?: number;
  children?: React.ReactNode;
  style?: React.CSSProperties;
}

/**
 * Sleek 3D floating glass browser window wrapping REAL screenshots and sped-up
 * Playwright screen recordings with colored rim glow + specular highlight.
 */
export const BrowserFrame: React.FC<BrowserFrameProps> = ({
  url,
  accent = "#5b5bff",
  width = 1280,
  height = 800,
  image,
  video,
  playbackRate = 1.6,
  trimBefore = 0,
  innerScale = 1,
  innerOrigin = "50% 50%",
  innerPanY = 0,
  transform,
  opacity = 1,
  blur = 0,
  children,
  style,
}) => {
  return (
    <div
      style={{
        width,
        height: height + 44,
        borderRadius: 22,
        background: "rgba(10, 12, 22, 0.88)",
        border: "1.5px solid rgba(255,255,255,0.22)",
        boxShadow: `0 40px 110px rgba(0,0,0,0.68), 0 0 0 1px rgba(255,255,255,0.06) inset, 0 0 90px ${accent}38`,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        transform,
        opacity,
        filter: blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : undefined,
        transformStyle: "preserve-3d",
        ...style,
      }}
    >
      {/* Sleek macOS-style minimal top chrome */}
      <div
        style={{
          height: 44,
          padding: "0 18px",
          display: "flex",
          alignItems: "center",
          gap: 14,
          background: "linear-gradient(180deg, rgba(255,255,255,0.09), rgba(255,255,255,0.02))",
          borderBottom: "1px solid rgba(255,255,255,0.1)",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", gap: 8 }}>
          <span style={{ width: 11, height: 11, borderRadius: 999, background: "#ff5f57" }} />
          <span style={{ width: 11, height: 11, borderRadius: 999, background: "#febc2e" }} />
          <span style={{ width: 11, height: 11, borderRadius: 999, background: "#28c840" }} />
        </div>
        <div
          style={{
            marginLeft: 8,
            padding: "4px 16px",
            borderRadius: 999,
            background: "rgba(0,0,0,0.36)",
            border: "1px solid rgba(255,255,255,0.1)",
            fontFamily: FONT_MONO,
            fontSize: 13,
            color: "#e2e8f0",
            letterSpacing: "0.02em",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <span style={{ width: 7, height: 7, borderRadius: 999, background: accent, boxShadow: `0 0 10px ${accent}` }} />
          {url}
        </div>
      </div>

      {/* Real app viewport */}
      <div style={{ position: "relative", flex: 1, overflow: "hidden", background: "#090b12" }}>
        <div
          style={{
            width: "100%",
            height: "100%",
            transform: `translateY(${innerPanY}px) scale(${innerScale})`,
            transformOrigin: innerOrigin,
          }}
        >
          {video ? (
            <OffthreadVideo
              src={staticFile(`captures/${video}`)}
              playbackRate={playbackRate}
              trimBefore={trimBefore}
              muted
              style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top center" }}
            />
          ) : image ? (
            <Img
              src={staticFile(`captures/${image}`)}
              style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top center" }}
            />
          ) : null}
        </div>

        {/* Soft top-left specular glass sheen */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(125deg, rgba(255,255,255,0.1) 0%, transparent 28%, transparent 78%, rgba(255,255,255,0.04) 100%)",
            pointerEvents: "none",
          }}
        />
        {children}
      </div>
    </div>
  );
};
