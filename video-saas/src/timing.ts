export interface SceneTiming {
  id: string;
  startSec: number;
  endSec: number;
  startFrame: number;
  endFrame: number;
  durationFrames: number;
  caption: string;
  audioFile: string;
  voStartFrame: number;
}

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;
export const TOTAL_SECONDS = 120;
export const TOTAL_FRAMES = TOTAL_SECONDS * FPS; // 3,600 frames

const RAW_SCENES = [
  {
    id: "s01_hook",
    startSec: 0,
    endSec: 10,
    caption: "Every website locks its AI inside a silo — agents can't talk or monetize.",
  },
  {
    id: "s02_solution",
    startSec: 10,
    endSec: 21,
    caption: "Meet AgentMesh: open multi-agent infrastructure on WWAW MVP 0.3, Neuro SAN & MCP.",
  },
  {
    id: "s03_sites",
    startSec: 21,
    endSec: 33,
    caption: "Three real apps live: AgentMesh, Palm Courtyard Hotel, and DineBook.",
  },
  {
    id: "s04_studio",
    startSec: 33,
    endSec: 47,
    caption: "Wire specialist sub-agents in Studio and publish a portable manifest with CORS.",
  },
  {
    id: "s05_modes",
    startSec: 47,
    endSec: 60,
    caption: "Public runs free in the browser. Private uses ACLs. Discoverable monetizes hosted.",
  },
  {
    id: "s06_privacy",
    startSec: 60,
    endSec: 76,
    caption: "Palm Courtyard delegates to DineBook while sly_data strips room, email & folio.",
  },
  {
    id: "s07_mcp",
    startSec: 76,
    endSec: 90,
    caption: "With origin consent, MCP create_reservation confirms the table on both sites.",
  },
  {
    id: "s08_playground",
    startSec: 90,
    endSec: 102,
    caption: "Switch Browser vs Hosted in Playground and inspect every hop in the trace.",
  },
  {
    id: "s09_pricing",
    startSec: 102,
    endSec: 113,
    caption: "Reserve-max → capture-actual → refund-unused, 1.45× floor, 85% to creators.",
  },
  {
    id: "s10_end",
    startSec: 113,
    endSec: 120,
    caption: "Publish once. Run anywhere. Start locally with npm start.",
  },
] as const;

export const SCENES: SceneTiming[] = RAW_SCENES.map((s) => ({
  ...s,
  startFrame: s.startSec * FPS,
  endFrame: s.endSec * FPS,
  durationFrames: (s.endSec - s.startSec) * FPS,
  audioFile: `audio/vo/${s.id}.mp3`,
  voStartFrame: Math.round((s.startSec + 0.32) * FPS),
}));

