import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile } from "remotion";
import { z } from "zod";
import { SCENES } from "./timing";
import { Captions } from "./components/Captions";
import { Scene01Hook } from "./scenes/Scene01Hook";
import { Scene02Solution } from "./scenes/Scene02Solution";
import { Scene03Sites } from "./scenes/Scene03Sites";
import { Scene04Studio } from "./scenes/Scene04Studio";
import { Scene05Modes } from "./scenes/Scene05Modes";
import { Scene06Privacy } from "./scenes/Scene06Privacy";
import { Scene07MCP } from "./scenes/Scene07MCP";
import { Scene08Playground } from "./scenes/Scene08Playground";
import { Scene09Pricing } from "./scenes/Scene09Pricing";
import { Scene10End } from "./scenes/Scene10End";

export const filmSchema = z.object({
  hasClips: z.boolean().default(false),
  includeAudio: z.boolean().default(true),
  showCaptions: z.boolean().default(true),
});

export type FilmProps = z.infer<typeof filmSchema>;

export const AgentMeshFilm: React.FC<FilmProps> = ({
  hasClips = false,
  includeAudio = true,
  showCaptions = true,
}) => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#08090b" }}>
      {/* Soundtrack Bed (ducked neatly beneath narration) */}
      {includeAudio && (
        <Audio src={staticFile("audio/music.wav")} volume={0.34} />
      )}

      {/* Scene-locked Neural Voiceover Narration */}
      {includeAudio &&
        SCENES.map((s) => (
          <Sequence key={`vo-${s.id}`} from={s.voStartFrame} durationInFrames={s.durationFrames}>
            <Audio src={staticFile(s.audioFile)} volume={1.0} />
          </Sequence>
        ))}

      {/* Visual Scenes (120.0s total = 3,600 frames @ 30fps) */}
      <Sequence from={0} durationInFrames={300}>
        <Scene01Hook />
      </Sequence>
      <Sequence from={300} durationInFrames={330}>
        <Scene02Solution hasClips={hasClips} />
      </Sequence>
      <Sequence from={630} durationInFrames={360}>
        <Scene03Sites />
      </Sequence>
      <Sequence from={990} durationInFrames={420}>
        <Scene04Studio />
      </Sequence>
      <Sequence from={1410} durationInFrames={390}>
        <Scene05Modes />
      </Sequence>
      <Sequence from={1800} durationInFrames={480}>
        <Scene06Privacy />
      </Sequence>
      <Sequence from={2280} durationInFrames={420}>
        <Scene07MCP hasClips={hasClips} />
      </Sequence>
      <Sequence from={2700} durationInFrames={360}>
        <Scene08Playground />
      </Sequence>
      <Sequence from={3060} durationInFrames={330}>
        <Scene09Pricing />
      </Sequence>
      <Sequence from={3390} durationInFrames={210}>
        <Scene10End />
      </Sequence>

      {/* Synced Captions for Muted Autoplay */}
      {showCaptions && <Captions />}
    </AbsoluteFill>
  );
};

