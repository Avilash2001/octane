/**
 * The Fill-Up the visitor logs in "Your turn at the pump.": the sample Pulsar's
 * next one. The build renders the card from here and its script updates it from
 * here (try-fill-up.ts), so the two always say the same thing.
 */
import { BUNDLED_RATE_SHEET, matchBenchmarkCity, type FullFill } from "@octane/core";
import { commutePulsar, pulsarFillUps, pulsarNextFillUp } from "../../content/commute-pulsar.ts";
import {
  PLACEHOLDER,
  PUMP_FIELDS,
  formatDistance,
  liveReadout,
  logFillUps,
  pumpNumberErrors,
  sealFillUp,
  tankFullGuess,
  type DemoStep,
  type LiveReadout,
  type PumpNumberErrors,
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
export const startingNumbers: PumpNumbers = pulsarNextFillUp;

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

/** What is wrong with each number, if anything. One that is still empty only counts once `submitted`. */
export const errorsIn = (typed: PumpNumbers, options: { submitted: boolean }): PumpNumberErrors =>
  pumpNumberErrors(previous, typed, options);

/** The "Tank full" toggle: on or off, and why it is. The visitor's own answer beats the guess. */
export function tankFull(typed: PumpNumbers, answer: FullFill | null): { fullFill: FullFill; note: string } {
  if (answer) return { fullFill: answer, note: answer === "full" ? "filled until the pump stopped" : "a partial fill" };
  const fullFill = tankFullGuess(typed);
  const errors = errorsIn(typed, { submitted: true });
  if (errors.fuel || errors.cost) return { fullFill, note: "guessed once fuel and cost are in" };
  return {
    fullFill,
    note: fullFill === "full" ? "an odd amount, so probably full" : "a round amount, so probably partial",
  };
}

/** What a screen reader hears of the form's figures; "" for one there is nothing to say about yet. */
export type SpokenFigures = Record<"price" | "benchmark" | "interval" | "tankFull" | "errors", string>;

export function spokenFigures(
  typed: PumpNumbers,
  { answer, submitted }: { answer: FullFill | null; submitted: boolean },
): SpokenFigures {
  const { pumpUnitPrice, benchmark, interval } = readoutOf(typed);
  const { fullFill, note } = tankFull(typed, answer);
  const errors = errorsIn(typed, { submitted });
  return {
    price: pumpUnitPrice.value === PLACEHOLDER ? "" : `Pump Unit Price ${pumpUnitPrice.value}${pumpUnitPrice.unit}.`,
    benchmark: benchmark?.delta ? `Local Benchmark Price ${benchmark.price}, ${benchmark.delta}.` : "",
    interval: interval.value === PLACEHOLDER ? "" : `Interval ${interval.value}.`,
    tankFull: `Tank full ${fullFill === "full" ? "on" : "off"}, ${note}.`,
    errors: PUMP_FIELDS.filter(({ field }) => errors[field])
      .map(({ field, label }) => `${label}: ${errors[field]}.`)
      .join(" "),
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
