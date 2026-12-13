import { obsidian } from "./obsidian";

/**
 * Dark-only Obsidian & Warm Champagne palette.
 * Maintains backward-compatible token keys for screens migrating across tickets.
 */
export const obsidianPalette = {
  ...obsidian,
  surfaceElevated: obsidian.surfaceRaised,
  surfaceMuted: obsidian.canvasElevated,
  border: obsidian.hairline,
  borderStrong: obsidian.hairlineBright,
  textPrimary: obsidian.ivory,
  textSecondary: obsidian.ivoryMuted,
  textMuted: obsidian.ivorySubtle,
  accent: obsidian.champagne,
  accentSoft: obsidian.champagneSoft,
  accentContrast: "#0A0A0C",
  danger: obsidian.crimson,
  dangerSoft: obsidian.crimsonSoft,
  tabBar: "#0B0B0E",
} as const;

export type OctanePalette = typeof obsidianPalette;

/**
 * Octane is dark-only across all OS light/dark settings.
 */
export function useOctaneColors(): OctanePalette {
  return obsidianPalette;
}
