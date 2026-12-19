/**
 * Conflict hints: what likely went wrong with a Fill-Up the Economy Range
 * can't fit (ADR 0004), worded from the Conflict's direction and its most
 * likely cause. One place for the wording, so the Fill-Up ledger and the
 * after-save verdict say the same thing. Pure; runs under `node --test`.
 */
import type { Conflict, FuelEstimate } from "@octane/core";

/**
 * The likely cause as a phrase that can follow a colon. Only Tank Capacity
 * starts with a capital, as a proper term.
 */
function causePhrase({ direction, likelyCauses }: Conflict): string | null {
  switch (likelyCauses[0]) {
    case "fill_not_logged":
      return "a fill before this looks unlogged";
    case "odometer_too_high":
      return "the odometer looks too high";
    case "odometer_too_low":
      return "the odometer looks too low";
    case "wrong_full_fill":
      // Burned more than held: this Fill-Up's own Full Fill is in doubt.
      // Added more than room: the tank wasn't full after the one before it.
      return direction === "burned_more_than_held"
        ? "this doesn't look like a full tank"
        : "the fill before this doesn't look like a full tank";
    case "tank_capacity_too_small":
      return "Tank Capacity may be too small";
    default:
      return null;
  }
}

/** The Conflict on this Fill-Up, if the estimate reports one. */
export function conflictOn(
  estimate: FuelEstimate | null | undefined,
  fillUpId: string
): Conflict | null {
  return estimate?.conflicts.find((c) => c.fillUpId === fillUpId) ?? null;
}

/** The quiet ledger label, e.g. "A fill before this looks unlogged". */
export function conflictHint(conflict: Conflict): string {
  const phrase = causePhrase(conflict) ?? "something logged looks wrong";
  return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}

/** The verdict's sentence when the Fill-Up just saved has a Conflict. */
export function conflictVerdictSentence(conflict: Conflict): string {
  const phrase = causePhrase(conflict) ?? "something logged looks wrong";
  return `This Fill-Up conflicts with the ones before it: ${phrase}.`;
}
