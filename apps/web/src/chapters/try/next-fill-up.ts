/**
 * The Fill-Up the visitor logs in "Your turn at the pump.": the sample Pulsar's
 * next one. The build renders the card from here and its script updates it from
 * here (try-fill-up.ts), so the two always say the same thing.
 */
import { BUNDLED_RATE_SHEET, matchBenchmarkCity, type FullFill } from "@octane/core";
import { commutePulsar, pulsarFillUps, pulsarNextFillUp } from "../../content/commute-pulsar.ts";
import {
  formatDistance,
  liveReadout,
  logFillUps,
  pumpNumberErrors,
  sealFillUp,
  tankFullGuess,
  type DemoStep,
  type LiveReadout,
  type PumpNumbers,
} from "../../demo/demo-model.ts";
import { RATE_KIND_LABELS } from "../prices/price-board.ts";

const history = logFillUps(commutePulsar, pulsarFillUps);
const previous = history.at(-1)!;

const benchmarkCity = matchBenchmarkCity(BUNDLED_RATE_SHEET, "Kolkata")!;
/** The real price it is compared with, in the Rate Sheet the page is built with. */
const benchmark = benchmarkCity.petrol;
/** Where that price is from: "Kolkata · PPAC". */
export const benchmarkSource = `${benchmarkCity.city} \u00b7 ${RATE_KIND_LABELS[benchmark.kind]}`;

/** What the three fields start with. */
export const { fuel, cost, odometer } = pulsarNextFillUp;

export const units = {
  fuel: commutePulsar.volumeUnit,
  cost: commutePulsar.currency,
  odometer: commutePulsar.distanceUnit,
};

/** "13,388 km" */
export const lastOdometer = formatDistance(previous.odometer, commutePulsar);

/** The Live Readout for what is typed. */
export const readoutOf = (typed: PumpNumbers): LiveReadout =>
  liveReadout(commutePulsar, previous, { ...typed, benchmarkPrice: benchmark.value });

/** Under each number that keeps it from being sealed, why; empty once it can be. */
export const errorsIn = (typed: PumpNumbers) => pumpNumberErrors(previous, typed);

/** The "Tank full" toggle: on or off, and why it is. The visitor's own answer beats the guess. */
export function tankFull(typed: PumpNumbers, answer: FullFill | null): { fullFill: FullFill; note: string } {
  if (answer) return { fullFill: answer, note: answer === "full" ? "filled until the pump stopped" : "a partial fill" };
  const fullFill = tankFullGuess(typed);
  const { fuel, cost } = errorsIn(typed);
  if (fuel || cost) return { fullFill, note: "guessed once fuel and cost are in" };
  return {
    fullFill,
    note: fullFill === "full" ? "an odd amount, so probably full" : "a round amount, so probably partial",
  };
}

/** Seals it onto the Pulsar's five Fill-Ups. Null while a number is wrong. */
export const seal = (typed: PumpNumbers, answer: FullFill | null): DemoStep | null =>
  sealFillUp(commutePulsar, history, {
    ...pulsarNextFillUp,
    ...typed,
    benchmarkPrice: benchmark.value,
    fullFill: answer ?? undefined,
  });
