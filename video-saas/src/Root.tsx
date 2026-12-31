import React from "react";
import { Composition } from "remotion";
import { AgentMeshFilm, filmSchema } from "./AgentMeshFilm";
import { FPS, HEIGHT, TOTAL_FRAMES, WIDTH } from "./timing";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="AgentMeshFilm"
      component={AgentMeshFilm}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={WIDTH}
      height={HEIGHT}
      schema={filmSchema}
      defaultProps={{
        hasClips: true,
        includeAudio: true,
        showCaptions: true,
      }}
    />
  );
};
