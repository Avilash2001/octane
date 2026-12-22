/**
 * The demo model: Fill-Ups go in as they are typed at the pump, and out comes
 * what the page shows for each. The "Sharper with every fill." chapter plays a
 * scripted series through it, and the try-it demo adds the visitor's own.
 *
 * It does no fuel maths. The Economy Range, the Full Fill guess, every Conflict
 * and the price comparison come from packages/core, the engine the app runs
 * (ADR 0004). What it adds is the app's wording around them, which lives in the
 * app's own log-fill-up view-model; when they disagree, the app wins.
 */
import {
  compareToBenchmark,
  computeFuelEstimate,
  economyRangeLabel,
  formatCurrency,
  formatEconomyUnit,
  guessFullFill,
  pumpUnitPrice,
  type Conflict,
  type ConflictCause,
  type EconomyStage,
  type FillUp,
  type FuelEstimate,
  type FuelVariantId,
  type FullFill,
  type Vehicle,
} from "@octane/core";

/** The three numbers as typed at the pump, finished or not. */
export interface PumpNumbers {
  fuel: string;
  cost: string;
  odometer: string;
}

/** A Fill-Up as it is entered: the three numbers, and what goes with them. */
export interface PumpEntry extends PumpNumbers {
  fuelVariant: FuelVariantId;
  /** ISO timestamp. */
  loggedAt: string;
  /** The rider's own "Tank full" answer; without one the guess is used, as in the app. */
  fullFill?: FullFill;
  /** The Local Benchmark Price per litre that day, if known. */
  benchmarkPrice?: number;
}

/** An Economy Range as the app words it, and as a band to draw. */
export interface RangeReading {
  /** none: no range yet. wide: still learning. narrow: one figure and its spread. */
  stage: EconomyStage;
  /** "30–50 km/L", "42 km/L ± 3" or "No Economy Range yet". */
  text: string;
  /** The same in parts, for the big figure: "30–50", "42" or "--"… */
  value: string;
  /** …and what follows it: "km/L" or "km/L ± 3". */
  suffix: string;
  /** "± 3" alone, when narrow. */
  spread: string | null;
  /** "learning · 3 fills", while wide. */
  note: string | null;
  /** The range's two ends, or null while there is none. */
  band: { low: number; high: number } | null;
}

/** savings: below the Local Benchmark Price. premium: above it. par: the same. neutral: no pump price yet. */
export type BenchmarkTone = "savings" | "premium" | "par" | "neutral";

/** The readout pinned above the three numbers while they are typed. */
export interface LiveReadout {
  /** "₹105.41" and "/L", or "--" until fuel and cost are in. */
  pumpUnitPrice: { value: string; unit: string };
  /** The distance since the last Fill-Up, "+341 km"; "--" and a note while there is none to give. */
  interval: { value: string; note: string | null };
  /** The Local Benchmark Price and how the pump compares: "₹105.95/L", "0.5% below". */
  benchmark: { price: string; delta: string | null; tone: BenchmarkTone } | null;
}

/** The Peak-End verdict: what a sealed Fill-Up taught Octane, and what it cost against the city's price. */
export interface PeakEndVerdict {
  /** "Narrowed to 42 km/L ± 3". */
  headline: string;
  /** "Was 34–46 km/L before this Fill-Up. The tank is now known to be full." */
  caption: string | null;
  /** The sentence naming the likely causes when this Fill-Up doesn't fit the history. */
  conflict: string | null;
  /** "₹4.20 saved", "0.5% below the Local Benchmark Price"; null without a benchmark. */
  benchmark: { tone: Exclude<BenchmarkTone, "neutral">; headline: string; caption: string } | null;
}

/** What the page shows once a Fill-Up is sealed. */
export interface DemoStep {
  fillUp: FillUp;
  /** What the form showed for it before it was sealed. */
  readout: LiveReadout;
  fullFillGuess: FullFill;
  /** The Economy Range after this Fill-Up. */
  range: RangeReading;
  verdict: PeakEndVerdict;
}

/** Plays a series of Fill-Ups, oldest first: one step for each. */
export function playFillUps(vehicle: Vehicle, entries: readonly PumpEntry[]): DemoStep[] {
  const steps: DemoStep[] = [];
  for (const entry of entries) {
    const step = sealFillUp(vehicle, steps.map((s) => s.fillUp), entry);
    if (!step) throw unsealable(steps.length, entry);
    steps.push(step);
  }
  return steps;
}

/**
 * The same series as plain Fill-Ups: the history the next one is sealed onto.
 * It skips the engine, so a page can have it at no cost before anyone seals.
 */
export function logFillUps(vehicle: Vehicle, entries: readonly PumpEntry[]): FillUp[] {
  const history: FillUp[] = [];
  for (const entry of entries) {
    const fillUp = enterFillUp(vehicle, history, entry);
    if (!fillUp) throw unsealable(history.length, entry);
    history.push(fillUp);
  }
  return history;
}

const unsealable = (index: number, entry: PumpEntry) =>
  new Error(`Fill-Up ${index + 1} of the script can't be sealed: ${JSON.stringify(entry)}`);

export const PLACEHOLDER = "--";

/** The Live Readout for what has been typed so far. */
export function liveReadout(
  vehicle: Vehicle,
  previous: FillUp | null,
  typed: PumpNumbers & Pick<PumpEntry, "benchmarkPrice">,
): LiveReadout {
  const amounts = typedAmounts(typed);
  const odometer = typedNumber(typed, "odometer");
  const unitPrice = amounts && pumpUnitPrice(amounts);
  const { benchmarkPrice } = typed;
  const comparison =
    amounts && benchmarkPrice
      ? describeDelta(compareToBenchmark(amounts, benchmarkPrice).deltaPct)
      : { delta: null, tone: "neutral" as const };

  return {
    pumpUnitPrice: {
      value: unitPrice ? formatCurrency(unitPrice, vehicle.currency) : PLACEHOLDER,
      unit: `/${vehicle.volumeUnit}`,
    },
    interval: intervalReadout(vehicle, previous, odometer),
    benchmark: benchmarkPrice
      ? { price: `${formatCurrency(benchmarkPrice, vehicle.currency)}/${vehicle.volumeUnit}`, ...comparison }
      : null,
  };
}

/** What the "Tank full" toggle shows before the rider touches it: partial until both amounts are in. */
export function tankFullGuess(typed: Pick<PumpNumbers, "fuel" | "cost">): FullFill {
  const amounts = typedAmounts(typed);
  return amounts ? guessFullFill(amounts) : "partial";
}

/** An odometer reading or a distance, grouped the Indian way like the page's rupees: "13,388 km". */
export function formatDistance(distance: number, vehicle: Vehicle): string {
  return `${Math.round(distance).toLocaleString("en-IN")} ${vehicle.distanceUnit}`;
}

/** The three numbers, in the form's order and under its labels. */
export const PUMP_FIELDS = [
  { field: "fuel", label: "Fuel" },
  { field: "cost", label: "Cost" },
  { field: "odometer", label: "Odometer" },
] as const satisfies readonly { field: keyof PumpNumbers; label: string }[];

export type PumpNumberErrors = Partial<Record<keyof PumpNumbers, string>>;

/**
 * What the form says under each number that keeps the Fill-Up from being
 * sealed; empty once it can be. An empty number only counts once the visitor
 * has tried to seal, so typing never flashes "Required".
 */
export function pumpNumberErrors(
  previous: FillUp | null,
  typed: PumpNumbers,
  { submitted }: { submitted: boolean },
): PumpNumberErrors {
  const errors: PumpNumberErrors = {};
  for (const { field, label } of PUMP_FIELDS) {
    const value = READERS[field](typed[field]);
    if (typed[field].trim() === "") {
      if (submitted) errors[field] = "Required";
    } else if (value === null) errors[field] = "Numbers only";
    else if (value <= 0) errors[field] = `${label} must be more than 0`;
    else if (field === "odometer" && previous && value <= previous.odometer) {
      errors[field] = "Must be above the last odometer";
    }
  }
  return errors;
}

/** A plain number as typed, with "." or "," as the decimal point; null for anything else. */
function readNumber(text: string): number | null {
  const plain = text.trim().replace(",", ".");
  return /^-?(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : null;
}

/**
 * An odometer reading, which people also write as the page does: "13,729", or
 * "1,13,729". Here the demo is kinder than the app, which takes every comma for
 * a decimal point and turns those down.
 */
function readOdometer(text: string): number | null {
  const grouped = /^\d{1,3}(,\d{2,3})*,\d{3}(\.\d*)?$/.test(text.trim());
  return readNumber(grouped ? text.replaceAll(",", "") : text);
}

/** How each of the three is read. */
const READERS: Record<keyof PumpNumbers, (text: string) => number | null> = {
  fuel: readNumber,
  cost: readNumber,
  odometer: readOdometer,
};

/** What was typed in a field, if it is above zero; null for anything else. */
function typedNumber<Field extends keyof PumpNumbers>(typed: Pick<PumpNumbers, Field>, field: Field): number | null {
  const value = READERS[field](typed[field]);
  return value !== null && value > 0 ? value : null;
}

/** The two amounts, once both are in. */
function typedAmounts(typed: Pick<PumpNumbers, "fuel" | "cost">): Pick<FillUp, "fuelAmount" | "totalCost"> | null {
  const fuelAmount = typedNumber(typed, "fuel");
  const totalCost = typedNumber(typed, "cost");
  return fuelAmount && totalCost ? { fuelAmount, totalCost } : null;
}

function intervalReadout(vehicle: Vehicle, previous: FillUp | null, odometer: number | null): LiveReadout["interval"] {
  if (!previous) return { value: PLACEHOLDER, note: "Baseline Fill-Up" };
  if (!odometer || odometer <= previous.odometer) {
    return { value: PLACEHOLDER, note: `Last odometer ${formatDistance(previous.odometer, vehicle)}` };
  }
  return { value: `+${formatDistance(odometer - previous.odometer, vehicle)}`, note: null };
}

/** How the pump compares with the Local Benchmark Price, in words. */
function describeDelta(deltaPct: number): { delta: string; tone: Exclude<BenchmarkTone, "neutral"> } {
  if (deltaPct === 0) return { delta: "At benchmark", tone: "par" };
  return deltaPct < 0
    ? { delta: `${(-deltaPct).toFixed(1)}% below`, tone: "savings" }
    : { delta: `${deltaPct.toFixed(1)}% above`, tone: "premium" };
}

/** The entry as the Fill-Up it makes after `history`; null while its numbers don't make one. */
function enterFillUp(vehicle: Vehicle, history: readonly FillUp[], entry: PumpEntry): FillUp | null {
  const amounts = typedAmounts(entry);
  const odometer = typedNumber(entry, "odometer");
  if (!amounts || !odometer || odometer <= (history.at(-1)?.odometer ?? 0)) return null;
  return {
    id: `fill-${history.length + 1}`,
    vehicleId: vehicle.id,
    ...amounts,
    odometer,
    fuelVariant: entry.fuelVariant,
    loggedAt: entry.loggedAt,
    localBenchmarkPrice: entry.benchmarkPrice,
    fullFill: entry.fullFill ?? tankFullGuess(entry),
    createdAt: entry.loggedAt,
    updatedAt: entry.loggedAt,
  };
}

/**
 * Seals one more Fill-Up onto the Vehicle's history (oldest first). Null while
 * the numbers don't make one: all three are needed, and the odometer has to be
 * past the last Fill-Up's.
 */
export function sealFillUp(vehicle: Vehicle, history: readonly FillUp[], entry: PumpEntry): DemoStep | null {
  const fillUp = enterFillUp(vehicle, history, entry);
  if (!fillUp) return null;
  const previous = history.at(-1) ?? null;
  const before = computeFuelEstimate(vehicle, history);
  const after = computeFuelEstimate(vehicle, [...history, fillUp]);
  return {
    fillUp,
    readout: liveReadout(vehicle, previous, entry),
    fullFillGuess: tankFullGuess(entry),
    range: readRange(vehicle, after),
    verdict: {
      ...rangeVerdict(vehicle, fillUp, previous, before, after),
      benchmark: benchmarkVerdict(vehicle, fillUp),
    },
  };
}

/** How the Fill-Up moved the Economy Range, never an economy of its own. */
function rangeVerdict(
  vehicle: Vehicle,
  fillUp: FillUp,
  previous: FillUp | null,
  before: FuelEstimate,
  after: FuelEstimate,
): Omit<PeakEndVerdict, "benchmark"> {
  const found = after.conflicts.find((c) => c.fillUpId === fillUp.id);
  const conflict = found ? conflictSentence(found) : null;
  // With a Conflict something logged is wrong, so its Full Fill isn't known either.
  const tankKnownFull = !conflict && after.fullFills.some((f) => f.fillUpId === fillUp.id && f.used);
  const say = (headline: string, moved: string | null) => {
    const caption = [moved, tankKnownFull && "The tank is now known to be full."].filter(Boolean).join(" ");
    return { headline, caption: caption || null, conflict };
  };

  const was = readRange(vehicle, before);
  const now = readRange(vehicle, after);
  if (!now.band && was.band) {
    // A history that no longer fits says nothing sure about this Fill-Up's tank.
    return { headline: "No Economy Range for now", caption: `Was ${was.text} before this Fill-Up.`, conflict };
  }
  if (!now.band) {
    return say(
      now.text,
      previous
        ? "Still learning from your Fill-Ups."
        : "Baseline set. The Economy Range starts learning from your next Fill-Up.",
    );
  }
  if (!was.band) return say(`First Economy Range: ${now.text}`, "It narrows as Full Fills and Gauge Readings add up.");
  if (was.text === now.text) {
    return say(`No change: still ${now.text}`, conflict ? null : "This Fill-Up fits the range as it was.");
  }
  const growth = now.band.high - now.band.low - (was.band.high - was.band.low);
  return say(`${growth < 0 ? "Narrowed" : growth > 0 ? "Widened" : "Moved"} to ${now.text}`, `Was ${was.text} before this Fill-Up.`);
}

/** A Conflict in the app's words, naming its two likeliest causes. */
function conflictSentence({ direction, likelyCauses }: Conflict): string {
  const phrases: Record<ConflictCause, string> = {
    fill_not_logged: "a Fill-Up before this looks unlogged",
    odometer_too_high: "the odometer looks too high",
    odometer_too_low: "the odometer looks too low",
    wrong_full_fill:
      direction === "burned_more_than_held"
        ? "this doesn't look like a full tank"
        : "the Fill-Up before this doesn't look like a full tank",
    tank_capacity_too_small: "Tank Capacity may be too small",
  };
  const causes = likelyCauses.slice(0, 2).map((cause) => phrases[cause]);
  return `This Fill-Up conflicts with the ones before it: ${causes.join(", or ")}.`;
}

function benchmarkVerdict(vehicle: Vehicle, fillUp: FillUp): PeakEndVerdict["benchmark"] {
  if (!fillUp.localBenchmarkPrice) return null;
  const { deltaPct, saved } = compareToBenchmark(fillUp, fillUp.localBenchmarkPrice);
  const { delta, tone } = describeDelta(deltaPct);
  if (tone === "par") return { tone, headline: "Right on the money", caption: "At the Local Benchmark Price" };
  return {
    tone,
    headline: `${formatCurrency(Math.abs(saved), vehicle.currency)} ${tone === "savings" ? "saved" : "premium"}`,
    caption: `${delta} the Local Benchmark Price`,
  };
}

function readRange(vehicle: Vehicle, estimate: FuelEstimate): RangeReading {
  const { value, spread, note } = economyRangeLabel(estimate, null);
  const suffix = [formatEconomyUnit(vehicle.distanceUnit, vehicle.volumeUnit), spread].filter(Boolean).join(" ");
  const range = estimate.economyRange;
  return {
    stage: estimate.stage,
    text: range ? `${value} ${suffix}` : "No Economy Range yet",
    value,
    suffix,
    spread,
    note,
    band: range && { low: range.low, high: range.high },
  };
}
