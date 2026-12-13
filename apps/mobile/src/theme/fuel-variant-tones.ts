/**
 * Fuel Variant tones tuned to the Obsidian & Warm Champagne palette.
 * `@octane/core` keeps its own accent hexes for other clients; the mobile UI
 * draws ledger bars, pill dots and grade tags from this muted metallic set so
 * grades stay distinguishable without a rainbow.
 * Pure TypeScript (no React Native imports) so view-models can use it under `node --test`.
 */
import type { FuelVariantId } from "@octane/core";

const CHAMPAGNE = "#DFC07C";
const COPPER = "#E2A06E";
const ROSE = "#EE9CA4";
const STEEL = "#8DB8D6";
const TITANIUM = "#C3CFDC";
const LAVENDER = "#B3A3DB";
const SAGE = "#86C9A6";

export const FUEL_VARIANT_TONES: Readonly<Record<FuelVariantId, string>> = {
  petrol_normal: CHAMPAGNE,
  petrol_xp95: COPPER,
  petrol_xp100: ROSE,
  diesel_normal: STEEL,
  diesel_premium: TITANIUM,
  cng: LAVENDER,
  e20: SAGE,
  // Legacy / international aliases follow their closest Indian grade.
  regular_87: CHAMPAGNE,
  midgrade_89: CHAMPAGNE,
  premium_91: COPPER,
  premium_93: COPPER,
  ron_95: COPPER,
  ron_98: ROSE,
  diesel: STEEL,
  e10: SAGE,
  e85: SAGE,
};

const FALLBACK_TONE = "#A39E93";

/** Display tone for a Fuel Variant; unknown ids fall back to muted ivory. */
export function fuelVariantTone(id: string): string {
  return (FUEL_VARIANT_TONES as Record<string, string>)[id] ?? FALLBACK_TONE;
}
