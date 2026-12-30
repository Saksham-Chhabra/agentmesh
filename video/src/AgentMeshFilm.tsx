import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import voManifest from "./vo-manifest.json";
import { COLORS, FONT_MONO, FONT_SANS, SPEAKER_META } from "./design";
import { Act1Hook } from "./scenes/Act1Hook";
import { Act2DineBook } from "./scenes/Act2DineBook";
import { Act3StayFinder } from "./scenes/Act3StayFinder";
import { Act4Payoff } from "./scenes/Act4Payoff";
import { Act5Finale } from "./scenes/Act5Finale";

interface VoItem {
  id: string;
  speaker: "V1" | "V2" | "V3";
  startSec: number;
  durationSec: number;
  file: string;
  caption: string;
}

const VO_ITEMS = voManifest as VoItem[];

export const AgentMeshFilm: React.FC = () => {
  const frame = useCurrentFrame();
  const sec = frame / 30;
  const activeVo = VO_ITEMS.find((v, i) => {
    const nextStart = VO_ITEMS[i + 1]?.startSec ?? Number.POSITIVE_INFINITY;
    return sec >= v.startSec - 0.05 && sec < Math.min(nextStart - 0.04, v.startSec + v.durationSec + 0.35);
  });

  return (
    <AbsoluteFill style={{ background: COLORS.graphite }}>
      {/* Music bed ducked gently beneath voices */}
      <Audio src={staticFile("audio/music.wav")} volume={() => (activeVo ? 0.22 : 0.42)} />

      {/* All 22 neural voiceover cues locked to exact start frames */}
      {VO_ITEMS.map((v) => (
        <Sequence key={v.id} from={Math.round(v.startSec * 30)}>
          <Audio src={staticFile(v.file)} volume={1.0} />
        </Sequence>
      ))}

      {/* 5 Kinetic Acts — 3,720 frames = 124.0s @ 30fps */}
      <Sequence from={0} durationInFrames={540}>
        <Act1Hook />
      </Sequence>
      <Sequence from={540} durationInFrames={720}>
        <Act2DineBook />
      </Sequence>
      <Sequence from={1260} durationInFrames={720}>
        <Act3StayFinder />
      </Sequence>
      <Sequence from={1980} durationInFrames={780}>
        <Act4Payoff />
      </Sequence>
      <Sequence from={2760} durationInFrames={960}>
        <Act5Finale />
      </Sequence>

      {/* Subtle speaker pill + caption (muted playback parity) */}
      {activeVo && (
        <div
          style={{
            position: "absolute",
            bottom: 44,
            left: "50%",
            transform: "translateX(-50%)",
            display: "flex",
            alignItems: "center",
            gap: 16,
            padding: "12px 26px",
            borderRadius: 999,
            background: "rgba(11,12,14,0.82)",
            border: "1px solid rgba(255,255,255,0.14)",
            backdropFilter: "blur(10px)",
            maxWidth: 1500,
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontFamily: FONT_MONO, fontSize: 18, fontWeight: 600, color: SPEAKER_META[activeVo.speaker].color, letterSpacing: "0.08em", flexShrink: 0 }}>
            <span style={{ width: 9, height: 9, borderRadius: 999, background: SPEAKER_META[activeVo.speaker].color }} />
            {SPEAKER_META[activeVo.speaker].label}
          </span>
          <span style={{ fontFamily: FONT_SANS, fontSize: 22, color: COLORS.white, whiteSpace: "nowrap" }}>
            {activeVo.caption}
          </span>
        </div>
      )}
    </AbsoluteFill>
  );
};
