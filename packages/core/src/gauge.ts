import type { Gauge } from "./types.ts";

/** A needle gauge is read in eighths. */
export const NEEDLE_GAUGE_MARKS = 8;

/** How many marks a full tank shows on this gauge: the n of a Gauge Reading. */
export function gaugeMarkCount(gauge: Gauge): number {
  return gauge.type === "bars" ? gauge.barCount : NEEDLE_GAUGE_MARKS;
}
