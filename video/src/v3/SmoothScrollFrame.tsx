import React from "react";
import { Img, staticFile } from "remotion";
import { FONT_MONO } from "../v2/motion";

interface SmoothScrollFrameProps {
  url: string;
  accent?: string;
  /** Full-page 2x Retina PNG inside public/captures-v3/ */
  image: string;
  /** Intrinsic image aspect ratio (width / height) of the FULL page */
  imageWidth: number;
  imageHeight: number;
  width?: number;
  height?: number;
  /** 0..1 mathematically locked scroll progress (ZERO dropped video frames!) */
  scrollProgress?: number;
  /** Optional fraction (0..1) of total scrollable height to traverse */
  maxScrollRatio?: number;
  transform?: string;
  opacity?: number;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

/**
 * Replaces laggy headless Playwright MP4 screen recordings with mathematically locked
 * 60.000fps sub-pixel GPU-style translate3d scrolling of full-page 2x Retina PNG captures!
 */
export const SmoothScrollFrame: React.FC<SmoothScrollFrameProps> = ({
  url,
  accent = "#00d4ff",
  image,
  imageWidth,
  imageHeight,
  width = 1180,
  height = 700,
  scrollProgress = 0,
  maxScrollRatio = 0.85,
  transform,
  opacity = 1,
  style,
  children,
}) => {
  const renderedImgH = (imageHeight / imageWidth) * width;
  const maxTravel = Math.max(0, renderedImgH - height) * maxScrollRatio;
  const yOffset = -scrollProgress * maxTravel;

  return (
    <div
      style={{
        width,
        height: height + 42,
        borderRadius: 20,
        background: "rgba(9, 12, 22, 0.92)",
        border: "1.5px solid rgba(255,255,255,0.2)",
        boxShadow: `0 40px 110px rgba(0,0,0,0.7), 0 0 80px ${accent}38`,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        transform,
        opacity,
        ...style,
      }}
    >
      <div
        style={{
          height: 42,
          padding: "0 16px",
          display: "flex",
          alignItems: "center",
          gap: 12,
          background: "linear-gradient(180deg, rgba(255,255,255,0.09), rgba(255,255,255,0.02))",
          borderBottom: "1px solid rgba(255,255,255,0.1)",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", gap: 7 }}>
          <span style={{ width: 10, height: 10, borderRadius: 999, background: "#ff5f57" }} />
          <span style={{ width: 10, height: 10, borderRadius: 999, background: "#febc2e" }} />
          <span style={{ width: 10, height: 10, borderRadius: 999, background: "#28c840" }} />
        </div>
        <div
          style={{
            marginLeft: 6,
            padding: "3px 14px",
            borderRadius: 999,
            background: "rgba(0,0,0,0.38)",
            border: "1px solid rgba(255,255,255,0.1)",
            fontFamily: FONT_MONO,
            fontSize: 13,
            color: "#e2e8f0",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <span style={{ width: 7, height: 7, borderRadius: 999, background: accent, boxShadow: `0 0 10px ${accent}` }} />
          {url}
        </div>
      </div>

      <div style={{ position: "relative", flex: 1, overflow: "hidden", background: "#090b12" }}>
        <Img
          src={staticFile(`captures-v3/${image}`)}
          style={{
            width: "100%",
            height: renderedImgH,
            maxWidth: "none",
            display: "block",
            transform: `translate3d(0, ${yOffset.toFixed(2)}px, 0)`,
            willChange: "transform",
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(125deg, rgba(255,255,255,0.08) 0%, transparent 28%, transparent 80%, rgba(255,255,255,0.04) 100%)",
            pointerEvents: "none",
          }}
        />
        {children}
      </div>
    </div>
  );
};
