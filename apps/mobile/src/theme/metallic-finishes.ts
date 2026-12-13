/**
 * Curated 5 metallic finishes for Vehicle Passes & Garage collector badges.
 * Pure TypeScript module with zero React Native imports for direct `node --test` execution.
 */

export type MetallicFinishId =
  | "obsidian-brass"
  | "brushed-titanium"
  | "racing-emerald"
  | "cobalt-carbon"
  | "crimson-satin";

export interface MetallicFinish {
  id: MetallicFinishId;
  label: string;
  gradientStart: string;
  gradientMid: string;
  gradientEnd: string;
  accent: string;
  glow: string;
}

export const METALLIC_FINISHES: readonly MetallicFinish[] = [
  {
    id: "obsidian-brass",
    label: "Obsidian Brass",
    gradientStart: "#221D15",
    gradientMid: "#141210",
    gradientEnd: "#0B0B0D",
    accent: "#DFC07C",
    glow: "rgba(223, 192, 124, 0.22)",
  },
  {
    id: "brushed-titanium",
    label: "Brushed Titanium",
    gradientStart: "#23262E",
    gradientMid: "#15171D",
    gradientEnd: "#0B0C10",
    accent: "#CBD5E1",
    glow: "rgba(203, 213, 225, 0.18)",
  },
  {
    id: "racing-emerald",
    label: "British Racing",
    gradientStart: "#10241E",
    gradientMid: "#0B1714",
    gradientEnd: "#080C0B",
    accent: "#34D399",
    glow: "rgba(52, 211, 153, 0.20)",
  },
  {
    id: "cobalt-carbon",
    label: "Cobalt Carbon",
    gradientStart: "#131D2E",
    gradientMid: "#0D131F",
    gradientEnd: "#090B10",
    accent: "#7DD3FC",
    glow: "rgba(125, 211, 252, 0.20)",
  },
  {
    id: "crimson-satin",
    label: "Crimson Satin",
    gradientStart: "#271419",
    gradientMid: "#170D11",
    gradientEnd: "#0B090B",
    accent: "#FDA4AF",
    glow: "rgba(253, 164, 175, 0.20)",
  },
];

const DEFAULT_FINISH = METALLIC_FINISHES[0]!;

/** Looks up a curated finish by id, falling back to Obsidian Brass. */
export function getMetallicFinish(id: MetallicFinishId): MetallicFinish {
  return METALLIC_FINISHES.find((f) => f.id === id) ?? DEFAULT_FINISH;
}

const LEGACY_FINISH_MATCHERS: readonly {
  tokens: readonly string[];
  finish: MetallicFinish;
}[] = [
  {
    tokens: ["10b981", "34d399"],
    finish: METALLIC_FINISHES[2]!,
  },
  {
    tokens: ["38bdf8", "7dd3fc"],
    finish: METALLIC_FINISHES[3]!,
  },
  {
    tokens: ["fb7185", "fda4af", "ef4444"],
    finish: METALLIC_FINISHES[4]!,
  },
  {
    tokens: ["a78bfa", "cbd5e1"],
    finish: METALLIC_FINISHES[1]!,
  },
];

/**
 * Maps legacy `Vehicle.accentColor` hex values onto one of the 5 curated
 * metallic finishes without breaking existing stored vehicles.
 */
export function resolveMetallicFinish(accentHex?: string): MetallicFinish {
  if (!accentHex) return DEFAULT_FINISH;
  const normalized = accentHex.trim().toLowerCase();
  for (const matcher of LEGACY_FINISH_MATCHERS) {
    if (matcher.tokens.some((token) => normalized.includes(token))) {
      return matcher.finish;
    }
  }
  return DEFAULT_FINISH;
}
