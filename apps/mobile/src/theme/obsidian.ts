/**
 * Dark-only Obsidian & Warm Champagne design tokens for Octane.
 * Zero runtime RN imports so pure domain/view-model tests can import via `node --test`.
 */

export const obsidian = {
  canvas: "#070709",
  canvasElevated: "#0E0E12",
  surface: "#121216",
  surfaceRaised: "#18181E",
  surfaceGlass: "rgba(22, 22, 28, 0.78)",
  hairline: "rgba(255, 255, 255, 0.08)",
  hairlineBright: "rgba(255, 255, 255, 0.16)",
  specularTop: "rgba(255, 255, 255, 0.22)",
  ivory: "#F5F1E8",
  /** Text and icons on champagne faces. */
  ink: "#0A0A0C",
  ivoryMuted: "#A39E93",
  ivorySubtle: "#6E6A61",
  champagne: "#DFC07C",
  champagneBright: "#F3D999",
  champagneShadow: "#7E6431",
  champagneSoft: "rgba(223, 192, 124, 0.13)",
  emerald: "#34D399",
  emeraldSoft: "rgba(52, 211, 153, 0.12)",
  crimson: "#F87171",
  crimsonSoft: "rgba(248, 113, 113, 0.12)",
  /** A value to check: warmer than champagne, short of an error's crimson. */
  amber: "#F5A524",
  amberSoft: "rgba(245, 165, 36, 0.12)",
  sky: "#7DD3FC",
  skySoft: "rgba(125, 211, 252, 0.12)",
} as const;

export const fonts = {
  display: "PlayfairDisplay_700Bold",
  displayItalic: "PlayfairDisplay_600SemiBold_Italic",
  sans: "PlusJakartaSans_500Medium",
  sansSemi: "PlusJakartaSans_600SemiBold",
  sansBold: "PlusJakartaSans_700Bold",
  mono: "JetBrainsMono_500Medium",
  monoBold: "JetBrainsMono_700Bold",
} as const;

export type ObsidianPalette = typeof obsidian;
export type OctaneFontFamily = (typeof fonts)[keyof typeof fonts];
