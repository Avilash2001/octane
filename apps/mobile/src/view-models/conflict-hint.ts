/**
 * Conflict hints: what likely went wrong with a Fill-Up the Economy Range
 * can't fit (ADR 0004), worded from the Conflict's direction and its two most
 * likely causes. One place for the wording, so the Fill-Up ledger and the
 * after-save verdict say the same thing. Pure; runs under `node --test`.
 */
import type {
  Conflict,
  ConflictCause,
  ConflictDirection,
  FuelEstimate,
} from "@octane/core";

/**
 * How many causes a hint names. The engine can't always tell the top two
 * apart (a typo on the latest Fill-Up looks like a Fill-Up not logged), and
 * the less likely causes only ever come second.
 */
const CAUSES_NAMED = 2;

/**
 * A cause as a phrase that can follow a colon or "or". Only Tank Capacity
 * starts with a capital, as a proper term.
 */
function causePhrase(cause: ConflictCause, direction: ConflictDirection): string {
  switch (cause) {
    case "fill_not_logged":
      return "a Fill-Up before this looks unlogged";
    case "odometer_too_high":
      return "the odometer looks too high";
    case "odometer_too_low":
      return "the odometer looks too low";
    case "wrong_full_fill":
      // Burned more than held: this Fill-Up's own Full Fill is in doubt.
      // Added more than room: the tank wasn't full after the one before it.
      return direction === "burned_more_than_held"
        ? "this doesn't look like a full tank"
        : "the Fill-Up before this doesn't look like a full tank";
    case "tank_capacity_too_small":
      return "Tank Capacity may be too small";
  }
}

/** "a Fill-Up before this looks unlogged, or the odometer looks too high". */
function causesPhrase({ direction, likelyCauses }: Conflict): string {
  const phrases = likelyCauses
    .slice(0, CAUSES_NAMED)
    .map((cause) => causePhrase(cause, direction));
  return phrases.length > 0 ? phrases.join(", or ") : "something logged looks wrong";
}

/** The Conflict on this Fill-Up, if the estimate reports one. */
export function conflictOn(
  estimate: FuelEstimate | null | undefined,
  fillUpId: string
): Conflict | null {
  return estimate?.conflicts.find((c) => c.fillUpId === fillUpId) ?? null;
}

/** The quiet ledger label, e.g. "The odometer looks too low, or Tank Capacity may be too small". */
export function conflictHint(conflict: Conflict): string {
  const phrase = causesPhrase(conflict);
  return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}

/** The verdict's sentence when the Fill-Up just saved has a Conflict. */
export function conflictVerdictSentence(conflict: Conflict): string {
  return `This Fill-Up conflicts with the ones before it: ${causesPhrase(conflict)}.`;
}
