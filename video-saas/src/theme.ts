export const THEME = {
  // AgentMesh exact anodized matte-graphite neutrals (from apps/web/src/index.css + LANDING_PAGE_SPEC.md)
  bgCanvas: "#08090b",
  bgRecessed: "#0c0e11",
  bgSurface: "#121418",
  bgElevated: "#171a20",
  borderHairline: "rgba(255, 255, 255, 0.08)",
  borderStrong: "rgba(255, 255, 255, 0.16)",

  textPrimary: "#f1f3f5",
  textSecondary: "#b4bac4",
  textMuted: "#8b93a1",

  // Semantic accents (1 color = 1 meaning, never reassigned)
  sage: "#5cd68d",
  sageBg: "rgba(92, 214, 141, 0.08)",
  sageBorder: "rgba(92, 214, 141, 0.28)",

  steel: "#8db3d1",
  steelBg: "rgba(141, 179, 209, 0.08)",
  steelBorder: "rgba(141, 179, 209, 0.28)",

  amber: "#d8a75c",
  amberBg: "rgba(216, 167, 92, 0.09)",
  amberBorder: "rgba(216, 167, 92, 0.30)",

  crimson: "#e27d7d",
  crimsonBg: "rgba(226, 125, 125, 0.08)",
  crimsonBorder: "rgba(226, 125, 125, 0.30)",

  // Demo Site identities (used strictly for their frames/badges)
  dinebookBg: "#110e0c",
  dinebookAccent: "#e5a952",
  dinebookTerracotta: "#c8633e",

  hotelBg: "#f6f3ed",
  hotelInk: "#1c2623",
  hotelBrass: "#8b6f47",
  hotelGreen: "#3e6b5c",

  // Typography
  fontSans: '"Instrument Sans", "Segoe UI Variable Display", "Inter", system-ui, -apple-system, sans-serif',
  fontMono: '"IBM Plex Mono", "JetBrains Mono", "Cascadia Code", ui-monospace, Menlo, monospace',
  fontSerifDine: '"Cormorant Garamond", "Georgia", serif',
  fontSerifHotel: '"Playfair Display", "Georgia", serif',
} as const;

export const SPRING_SNAPPY = { damping: 16, stiffness: 220, mass: 0.7 } as const;
export const SPRING_SMOOTH = { damping: 22, stiffness: 140, mass: 0.9 } as const;
export const SPRING_POP = { damping: 11, stiffness: 210, mass: 0.55 } as const;

