/**
 * The Scan Reader's dashboard half: finds the odometer among the other
 * numbers an instrument cluster shows (trip meters, the clock, temperature,
 * distance to empty, average economy, speed). Pure TypeScript, like the rest
 * of the Scan Reader.
 */
import type { DistanceUnit } from "@octane/core";
import { fractionOfFrame, sitsAt } from "./dashboard-layout.ts";
import type { ScanBox, ScanFrame } from "./scan-reader.ts";
import { center, digitsOf, wordsOf, type Word } from "./recognised-text.ts";

/** What a number on a cluster can be, when something beside it says so. */
type DashboardRole =
  | "odometer"
  | "trip"
  | "range"
  | "economy"
  | "temperature"
  | "speed"
  | "clock"
  | "rpm";

/** Labels written before (or above) their number. */
const LABELS: readonly [DashboardRole, RegExp][] = [
  ["odometer", /^[O0]D[O0](METER)?:?$/],
  ["trip", /^TRIP[AB12]?:?$/],
  ["range", /^(DTE|RANGE|EMPTY|TO-?EMPTY)$/],
  ["economy", /^(AVG|AVE|AVERAGE|ECO|FE|ECONOMY):?$/],
  ["temperature", /^(TEMP|OAT|OUTSIDE)$/],
];

/** Units written after their number. */
const UNITS: readonly [DashboardRole, RegExp][] = [
  ["economy", /^(KM\/L|KMPL|L\/100(KM)?|MPG)$/],
  ["speed", /^(KM\/H|KMH|MPH)$/],
  ["temperature", /^[°º][CF]?$/],
  ["clock", /^[AP]M$/],
  ["rpm", /^(RPM|R\/MIN|X1000)$/],
];

/** A word that is a number with its role written into it, e.g. "10:45" or "45.2km/L". */
const OWN_ROLES: readonly [DashboardRole, RegExp][] = [
  ["clock", /^\d{1,2}:\d{2}(:\d{2})?([AP]M)?$/],
  ["temperature", /[°º]|^-?\d+(\.\d)?[CF]$/],
  ["speed", /KM\/?H|MPH/],
  ["economy", /KM\/L|KMPL|L\/100|MPG/],
  ["rpm", /RPM/],
];

/** A label run into its number, e.g. "ODO18520" or "TRIPA:245.3". */
const LABEL_PREFIXES: readonly [DashboardRole, RegExp][] = [
  ["odometer", /^[O0]D[O0](METER)?:?(?=\d)/],
  ["trip", /^TRIP[AB12]?:?(?=\d)/],
];

/**
 * The farthest a Vehicle plausibly goes between two Fill-Ups, in its own
 * distance unit. A number farther than this above the last odometer isn't
 * trusted as the odometer without an ODO label beside it.
 */
export const ODOMETER_REACH = 5000;

function roleIn(table: readonly [DashboardRole, RegExp][], text: string): DashboardRole | null {
  const upper = text.toUpperCase().trim();
  for (const [role, pattern] of table) if (pattern.test(upper)) return role;
  return null;
}

interface DashboardNumber {
  /**
   * The whole number (an odometer's tenths, drum or decimal, are dropped);
   * null for a reading that isn't one number, like the clock.
   */
  whole: number | null;
  /** Read with a decimal fraction, as trip meters and averages are. */
  decimal: boolean;
  role: DashboardRole | null;
  /** The distance unit written after it or run into it, if any. */
  unit: DistanceUnit | null;
  word: Word;
}

function distanceUnitOf(text: string | undefined): DistanceUnit | null {
  const upper = text?.toUpperCase().trim();
  return upper === "KM" ? "km" : upper === "MI" ? "mi" : null;
}

const NUMBER = /^(\d+)(?:[.,](\d+))?$/;

type ParsedWord = Omit<DashboardNumber, "word" | "unit"> & { unit?: DistanceUnit | null };

/** The number in a word, with any role written into the word itself. */
function parseWord(word: Word): ParsedWord | null {
  const upper = word.text.toUpperCase().trim();
  const own = roleIn(OWN_ROLES, upper);
  if (own) return { whole: null, decimal: false, role: own, unit: null };
  let rest = upper;
  let role: DashboardRole | null = null;
  for (const [prefixRole, prefix] of LABEL_PREFIXES) {
    if (prefix.test(rest)) {
      rest = rest.replace(prefix, "");
      role = prefixRole;
      break;
    }
  }
  // A unit run into the number ("18520KM") says nothing about which number it is.
  const unit = distanceUnitOf(/(KM|MI)$/.exec(rest)?.[0]);
  rest = rest.replace(/(KM|MI)$/, "");
  const match = NUMBER.exec(digitsOf(rest));
  if (!match) return null;
  return { whole: Number(match[1]), decimal: match[2] !== undefined, role, unit };
}

function hasDigit(word: Word): boolean {
  return /\d/.test(word.text);
}

/** A drum odometer's tenths drum: one digit straight after a whole number. */
function isTenthsDrum(word: Word | undefined, previous: Word | undefined): boolean {
  return (
    word !== undefined &&
    previous !== undefined &&
    /^\d$/.test(digitsOf(word.text)) &&
    /^\d{3,}$/.test(digitsOf(previous.text))
  );
}

/** The nearest label before a number on its line. */
function labelBefore(before: readonly Word[]): DashboardRole | null {
  for (let i = before.length - 1; i >= 0; i--) {
    const word = before[i]!;
    const label = hasDigit(word) ? null : roleIn(LABELS, word.text);
    if (label) return label;
  }
  return null;
}

/** Every number on the cluster, each with whatever says what it is. */
function dashboardNumbers(frame: ScanFrame): {
  numbers: DashboardNumber[];
  /** Every kind of cluster reading the frame shows, labelled or not. */
  roles: Set<DashboardRole>;
} {
  const words = wordsOf(frame);
  const roles = new Set<DashboardRole>();
  // A label alone on its line names the number nearest it (stacked above it).
  const standalone: { word: Word; role: DashboardRole }[] = [];
  for (const word of words) {
    if (hasDigit(word)) continue;
    const label = roleIn(LABELS, word.text);
    const unit = roleIn(UNITS, word.text);
    if (label) roles.add(label);
    if (unit) roles.add(unit);
    const lineHasNumber = words.some((w) => w.line === word.line && hasDigit(w));
    if (label && !lineHasNumber) standalone.push({ word, role: label });
  }

  const numbers: DashboardNumber[] = [];
  for (const word of words) {
    const parsed = parseWord(word);
    if (!parsed) continue;
    if (parsed.role) roles.add(parsed.role);
    if (parsed.whole === null) {
      numbers.push({ ...parsed, unit: null, word });
      continue;
    }
    const line = words.filter((w) => w.line === word.line).sort((a, b) => a.index - b.index);
    const before = line.filter((w) => w.index < word.index);
    const after = line.filter((w) => w.index > word.index);
    if (isTenthsDrum(word, before[before.length - 1])) continue;
    // The unit comes after the number, past its tenths drum if it has one.
    const unit = after[isTenthsDrum(after[0], word) ? 1 : 0];

    const role =
      parsed.role ??
      labelBefore(before) ??
      (unit && !hasDigit(unit) ? roleIn(UNITS, unit.text) : null) ??
      nearestStandalone(word, standalone);
    numbers.push({
      ...parsed,
      role,
      unit: parsed.unit ?? (unit && !hasDigit(unit) ? distanceUnitOf(unit.text) : null),
      word,
    });
  }
  return { numbers, roles };
}

function nearestStandalone(
  word: Word,
  labels: readonly { word: Word; role: DashboardRole }[]
): DashboardRole | null {
  const at = center(word.box);
  const reach = word.box.height * 4;
  let best: { role: DashboardRole; distance: number } | null = null;
  for (const label of labels) {
    const c = center(label.word.box);
    const distance = Math.hypot(c.x - at.x, c.y - at.y);
    if (distance <= reach && (!best || distance < best.distance)) {
      best = { role: label.role, distance };
    }
  }
  return best?.role ?? null;
}

export interface DashboardFrameReading {
  /** The odometer as text the form accepts; absent when none was found. */
  odometer?: string;
  /** The odometer passed the checks: an ODO label, or a fit above the last odometer. */
  checked: boolean;
  /** The distance unit shown beside the odometer, when the dashboard shows one. */
  unit: DistanceUnit | null;
  /** Where the odometer sat, as fractions of the frame, for the Dashboard Layout. */
  box: ScanBox | null;
  /** How strongly the frame looks like an instrument cluster. */
  evidence: number;
}

/** Above the last odometer by no more than a Vehicle goes between fills. */
function fits(value: number, lastOdometer: number | null): boolean {
  return lastOdometer !== null && value > lastOdometer && value <= lastOdometer + ODOMETER_REACH;
}

/**
 * The value an odometer candidate stands for: as read, or with a tenths drum
 * that ran into it dropped, when only that fits the last odometer.
 */
function fitted(value: number, lastOdometer: number | null): number | null {
  if (fits(value, lastOdometer)) return value;
  const withoutTenths = Math.floor(value / 10);
  return fits(withoutTenths, lastOdometer) ? withoutTenths : null;
}

/**
 * Reads one frame of a Dashboard Photo for the odometer: the number by an
 * ODO label, else the one number nothing else claims that sits above the
 * last odometer within `ODOMETER_REACH`. Where several fit, the one sitting
 * where the Vehicle's Dashboard Layout says the odometer is (`odometerAt`,
 * as fractions of the frame) settles it.
 */
export function readDashboardFrame(
  frame: ScanFrame,
  lastOdometer: number | null,
  odometerAt?: ScanBox | null
): DashboardFrameReading {
  const { numbers, roles } = dashboardNumbers(frame);
  const wholeNumbers = numbers.filter(
    (n): n is DashboardNumber & { whole: number } => n.whole !== null
  );
  const result = (
    value: number | undefined,
    checked: boolean,
    from?: DashboardNumber
  ): DashboardFrameReading => ({
    ...(value === undefined ? {} : { odometer: String(value) }),
    checked,
    unit: from?.unit ?? null,
    box: value === undefined || !from ? null : fractionOfFrame(from.word.box, frame.size),
    evidence: roles.size + (checked ? 2 : 0),
  });

  // The number by an ODO label.
  const labelled = wholeNumbers.find((n) => n.role === "odometer");
  if (labelled) {
    if (lastOdometer === null) return result(labelled.whole, true, labelled);
    const value = fitted(labelled.whole, lastOdometer);
    return value === null
      ? result(labelled.whole, false, labelled)
      : result(value, true, labelled);
  }

  // Otherwise a number nothing else claims, above the last odometer.
  const unclaimed = wholeNumbers.filter((n) => n.role === null);
  const atLayout = (n: DashboardNumber) =>
    odometerAt ? sitsAt(fractionOfFrame(n.word.box, frame.size), odometerAt) : false;
  if (lastOdometer === null) {
    // Nothing to check against: the biggest whole number is a guess, the one
    // where the odometer usually sits first.
    const guess = [...unclaimed].sort(
      (a, b) =>
        Number(atLayout(b)) - Number(atLayout(a)) ||
        Number(a.decimal) - Number(b.decimal) ||
        b.whole - a.whole
    )[0];
    return result(guess?.whole, false, guess);
  }
  const fitting = unclaimed
    .map((n) => ({ n, value: fitted(n.whole, lastOdometer) }))
    .filter((f): f is { n: (typeof unclaimed)[number]; value: number } => f.value !== null);
  // Trip meters and averages carry decimals; an odometer doesn't.
  const tier = fitting.some((f) => !f.n.decimal) ? fitting.filter((f) => !f.n.decimal) : fitting;
  const values = [...new Set(tier.map((f) => f.value))].sort((a, b) => a - b);
  const numberOf = (value: number | undefined) => tier.find((f) => f.value === value)?.n;
  if (values.length === 1) return result(values[0], true, numberOf(values[0]));
  // Several fit: the one where the odometer usually sits, when only one does.
  const placed = [...new Set(tier.filter((f) => atLayout(f.n)).map((f) => f.value))];
  if (placed.length === 1) return result(placed[0], true, numberOf(placed[0]));
  // Several fit: the nearest to the last odometer is the likeliest, but unsure.
  if (values.length > 1) return result(values[0], false, numberOf(values[0]));
  // A trip meter below the last odometer is never the odometer.
  const beyond = unclaimed
    .filter((n) => n.whole > lastOdometer)
    .sort((a, b) => a.whole - b.whole)[0];
  return result(beyond?.whole, false, beyond);
}
