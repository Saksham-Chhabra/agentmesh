import React from "react";
import { AbsoluteFill, Audio, staticFile } from "remotion";
import { LiquidBackdrop } from "./LiquidBackdrop";
import { Act1V2 } from "./Act1V2";
import { Act2V2 } from "./Act2V2";
import { Act3V2 } from "./Act3V2";
import { Act4V2 } from "./Act4V2";
import { Act5V2 } from "./Act5V2";

/**
 * AgentMesh v2 — True 60fps Vivid SaaS Launch Film (120.0s / 7,200 frames).
 * - Continuous overlapping 3D perspective stage (zero hard slide cuts!)
 * - Real 2x HiDPI UI captures + sped-up Playwright screen recordings
 * - Vivid flowing iridescent aurora & silk wave ribbons
 * - NO voiceover baked in (driving 124 BPM music-v2.wav ready for 3 recorded voices!)
 */
export const AgentMeshFilmV2: React.FC = () => {
  return (
    <AbsoluteFill>
      {/* Vivid flowing chapter-morphing iridescent backdrop across the ENTIRE film */}
      <LiquidBackdrop />

      {/* Driving 124 BPM SaaS electronic soundtrack (NO VO baked in) */}
      <Audio src={staticFile("audio/music-v2.wav")} volume={0.78} />

      {/* All 5 Acts mounted continuously with overlapping beat envelopes */}
      <Act1V2 />
      <Act2V2 />
      <Act3V2 />
      <Act4V2 />
      <Act5V2 />
    </AbsoluteFill>
  );
};
