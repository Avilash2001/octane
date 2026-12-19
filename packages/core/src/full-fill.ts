import type { FillUp, FullFill } from "./types.ts";

/** True when `value` is a positive whole multiple of `step`, allowing only float error. */
function isMultipleOf(value: number, step: number): boolean {
  if (!Number.isFinite(value) || value <= 0) return false;
  const steps = value / step;
  return Math.abs(steps - Math.round(steps)) < 1e-6;
}

/**
 * The Full Fill guess for a Fill-Up whose Full Fill isn't known, from its
 * amounts alone. A round cost (a whole multiple of 10 in the Vehicle's
 * currency) or a round amount (a whole or half number of litres or gallons)
 * means the rider asked for that much: partial. Otherwise the pump stopped on
 * its own: full.
 *
 * It is only a guess: a Full Fill the user set always beats it, and it is
 * never written back to a stored Fill-Up (ADR 0004).
 */
export function guessFullFill(
  fillUp: Pick<FillUp, "totalCost" | "fuelAmount">
): FullFill {
  if (isMultipleOf(fillUp.totalCost, 10)) return "partial";
  if (isMultipleOf(fillUp.fuelAmount, 0.5)) return "partial";
  return "full";
}
