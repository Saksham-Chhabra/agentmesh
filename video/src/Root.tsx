import { Composition } from "remotion";
import { AgentMeshFilm } from "./AgentMeshFilm";
import { AgentMeshFilmV2 } from "./v2/AgentMeshFilmV2";
import { FPS, TOTAL_FRAMES } from "./v2/motion";
import { AgentMeshFilmV3, V3_FPS, V3_FRAMES } from "./v3/AgentMeshFilmV3";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="AgentMeshLaunchV3"
        component={AgentMeshFilmV3}
        durationInFrames={V3_FRAMES}
        fps={V3_FPS}
        width={1920}
        height={1080}
      />
      <Composition
        id="AgentMeshLaunchV2"
        component={AgentMeshFilmV2}
        durationInFrames={TOTAL_FRAMES}
        fps={FPS}
        width={1920}
        height={1080}
      />
      <Composition
        id="AgentMeshLaunch"
        component={AgentMeshFilm}
        durationInFrames={3720}
        fps={30}
        width={1920}
        height={1080}
      />
    </>
  );
};
