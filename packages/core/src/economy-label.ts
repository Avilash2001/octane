import { findModelProfile } from "./model-profiles.ts";
import type { FuelEstimate, Vehicle } from "./types.ts";
import { fromKilometers, fromLiters } from "./units.ts";

/**
 * The Economy Range as every screen words it, one stage at a time:
 * narrow "42" ± "3"; wide "30–50", "learning · 3 fills"; none "~50",
 * "claimed for this model" (the Model Profile's figure), or "--".
 */
export interface EconomyRangeLabel {
  /** "42" (narrow), "30–50" (wide), "~50" (claimed) or "--". */
  value: string;
  /** "± 3" after the unit when narrow: "42 km/L ± 3". */
  spread: string | null;
  /** "learning · 3 fills" while wide; "claimed for this model" for a claimed figure. */
  note: string | null;
  /** Greyed out: no Economy Range yet (stage none). */
  muted: boolean;
}

export const NO_ECONOMY_LABEL = "--";

/** The smallest "±" a narrow range prints. */
const MIN_SPREAD_SHOWN = 0.1;

/**
 * An economy figure: whole from `wholeFrom` up ("42"), one decimal below
 * ("8.4"). Spreads go whole from 1 ("± 3", "± 0.3").
 */
export function formatEconomyFigure(value: number, wholeFrom = 10): string {
  return value >= wholeFrom ? String(Math.round(value)) : value.toFixed(1);
}

/**
 * The claimed Fuel Economy of the Vehicle's Model Profile (stored in km/L),
 * re-expressed in the Vehicle's own distance-per-volume unit; null without
 * one. Shown only at stage none; it never feeds the estimate.
 */
export function claimedEconomyFor(vehicle: Vehicle): number | null {
  const profile = findModelProfile(vehicle.makeModel);
  if (!profile) return null;
  return (
    fromKilometers(profile.claimedEconomyKmPerLitre, vehicle.distanceUnit) /
    fromLiters(1, vehicle.volumeUnit)
  );
}

/** How a Vehicle's Economy Range reads at its stage. */
export function economyRangeLabel(
  estimate: FuelEstimate | undefined,
  claimedEconomy: number | null
): EconomyRangeLabel {
  const range = estimate?.economyRange ?? null;
  if (!estimate || estimate.stage === "none" || !range) {
    return claimedEconomy !== null && claimedEconomy > 0
      ? {
          value: `~${formatEconomyFigure(claimedEconomy)}`,
          spread: null,
          note: "claimed for this model",
          muted: true,
        }
      : { value: NO_ECONOMY_LABEL, spread: null, note: null, muted: true };
  }
  if (estimate.stage === "wide") {
    return {
      value: `${formatEconomyFigure(range.low)}–${formatEconomyFigure(range.high)}`,
      spread: null,
      note: `learning · ${estimate.windowFillCount} fills`,
      muted: false,
    };
  }
  return {
    value: formatEconomyFigure(range.middle),
    // Never "± 0.0": a spread too small to print is shown as the least one.
    spread: `± ${formatEconomyFigure(Math.max(range.halfWidth, MIN_SPREAD_SHOWN), 1)}`,
    note: null,
    muted: false,
  };
}
