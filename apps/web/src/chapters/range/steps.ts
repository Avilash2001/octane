/**
 * The five steps of "Sharper with every fill.": the sample Pulsar's Fill-Ups,
 * what the demo model makes of each, and the caption beside it.
 */
import { formatCurrency } from "@octane/core";
import { commutePulsar, pulsarFillUps } from "../../content/commute-pulsar.ts";
import { formatDistance, playFillUps, type DemoStep, type RangeReading } from "../../demo/demo-model.ts";

const captions = [
  "The first Fill-Up. Octane knows nothing about this Pulsar yet, so it says so.",
  "One interval in. The range tightens, but it is still learning.",
  "A fill of XP95. Different grade, same honesty.",
  "Four fills. The span has shrunk by more than a third.",
  "Five fills, and it has earned a figure.",
];

export interface RangeStep extends DemoStep {
  caption: string;
  /** The Fill-Up's own figures as the app prints them: "9.5", "₹1,000", "11,833 km". */
  litres: string;
  cost: string;
  odometer: string;
}

export const steps: readonly RangeStep[] = playFillUps(commutePulsar, pulsarFillUps).map((step, i) => {
  const { fuelAmount, totalCost, odometer } = step.fillUp;
  return {
    ...step,
    caption: captions[i]!,
    litres: fuelAmount.toFixed(1),
    // As in the app's ledger, a whole amount drops its ".00".
    cost: formatCurrency(totalCost, commutePulsar.currency, Number.isInteger(totalCost) ? 0 : 2),
    odometer: formatDistance(odometer, commutePulsar),
  };
});

/** The Fill-Up the Peak-End verdict seals: the last one. */
export const sealed = steps.at(-1)!;

/**
 * The ends of a range, for the chapter that shows it. The motion layer reads
 * them there (the band here, the gauge dial in #77), so the page ships no
 * engine for the sequence. Neither is set while there is no range.
 */
export const rangeAttributes = ({ band }: RangeReading) => ({
  "data-range-low": band?.low,
  "data-range-high": band?.high,
});
