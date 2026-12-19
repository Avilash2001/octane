/**
 * Scan Reader: turns the text recognised in a capture's frames into Log
 * Fill-Up values (ADR 0005). Pure TypeScript with no React Native imports, so
 * it runs under `node --test`.
 *
 * A capture is a run of frames from one live camera session. Each frame is
 * read on its own, then each field takes the value most frames agree on.
 * Values that check each other (amount ≈ fuel × price per unit, that price
 * near the Local Benchmark Price) come out `read`; a best guess that failed
 * the checks comes out `unsure`; anything else `not-found`.
 */

export interface ScanBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ScanTextElement {
  text: string;
  box: ScanBox;
}

export interface ScanTextLine {
  text: string;
  box: ScanBox;
  /** Empty when the recogniser reports whole lines only. */
  elements: ScanTextElement[];
}

export interface ScanTextBlock {
  text: string;
  box: ScanBox;
  lines: ScanTextLine[];
}

/** A frame's brightness (Y) plane, one byte per pixel, row by row. */
export interface ScanLumaPlane {
  width: number;
  height: number;
  data: Uint8Array;
}

/** One camera frame: the text recognised in it, with boxes in frame pixels. */
export interface ScanFrame {
  blocks: ScanTextBlock[];
  /** For gauge analysis; absent when the camera doesn't provide it. */
  luma?: ScanLumaPlane;
}

/** What the Scan Reader knows about the Fill-Up being logged. */
export interface ScanContext {
  /**
   * The Local Benchmark Price of the selected Fuel Variant, in the Vehicle's
   * currency and volume unit; null when there's none to compare with.
   */
  benchmarkPrice: number | null;
}

/** What a photo shows, decided from its content, not the slot it was taken in. */
export type ScanPhotoKind = "pump" | "dashboard";

export type ScanField = "fuel" | "cost" | "pricePerUnit" | "odometer";

/** One field's outcome, with the value as text the form accepts. */
export type ScanFieldReading =
  | { status: "read"; value: string }
  | { status: "unsure"; value: string }
  | { status: "not-found" };

export interface ScanReading {
  kind: ScanPhotoKind | null;
  fields: Record<ScanField, ScanFieldReading>;
  /**
   * The same values won the vote across the last few frames and pass the
   * checks: the camera can snap.
   */
  steady: boolean;
}

/** Consecutive agreeing, checked frames that make a reading steady. */
export const STEADY_FRAMES = 3;

/** How far the pump's price may sit from the Local Benchmark Price and still pass. */
const BENCHMARK_BAND = 0.2;

const NOT_FOUND: ScanFieldReading = { status: "not-found" };

type PumpRole = "cost" | "fuel" | "pricePerUnit";
type LabelRole = PumpRole | "preset";

const PUMP_ROLES: readonly PumpRole[] = ["cost", "fuel", "pricePerUnit"];

/** Pump display labels, most specific first ("₹/L" is a rate, not an amount). */
const LABELS: readonly [LabelRole, RegExp][] = [
  ["preset", /PRE[\s-]?SET/],
  ["pricePerUnit", /RATE|PRICE|\/\s*(L|LTR|LITRE|LITER|KG|GAL)\b|PER\s*(L|LITRE|LITER)\b/],
  ["fuel", /VOL|LIT(RE|ER)S?|\bLTRS?\b|QTY|QUANTITY|^L$|^KG$|^GAL$/],
  ["cost", /AMOUNT|\bAMT\b|SALE|TOTAL|RUPEES|\bINR\b|^₹$|^RS\.?$|^\$$/],
];

function labelOf(text: string): LabelRole | null {
  const upper = text.toUpperCase().trim();
  if (upper === "") return null;
  for (const [role, pattern] of LABELS) if (pattern.test(upper)) return role;
  return null;
}

/** Letters ML Kit reads in place of segment-display digits. */
const DIGIT_LOOKALIKES: Record<string, string> = {
  O: "0",
  o: "0",
  D: "0",
  Q: "0",
  I: "1",
  l: "1",
  "|": "1",
  i: "1",
  Z: "2",
  z: "2",
  S: "5",
  s: "5",
  b: "6",
  G: "6",
  B: "8",
  g: "9",
  q: "9",
};

/** Segment-display digits a single misread is likely to turn into each other. */
const CONFUSABLE_DIGITS: Record<string, string> = {
  "0": "86",
  "1": "7",
  "2": "7",
  "3": "89",
  "4": "1",
  "5": "69",
  "6": "58",
  "7": "12",
  "8": "0369",
  "9": "835",
};

interface NumberToken {
  /** Digits as read, with "." for the decimal point. */
  text: string;
  value: number;
  /** The label beside it, if any. */
  label: LabelRole | null;
}

interface Candidate {
  value: number;
  text: string;
}

/** A token's other readings: one misread digit, or a dropped decimal point. */
function correctionsOf(token: NumberToken): Candidate[] {
  const out: Candidate[] = [];
  const { text } = token;
  const [whole = "", fraction] = text.split(".");
  if (fraction === undefined) {
    for (let places = 1; places <= 3 && places < whole.length; places++) {
      const corrected = `${whole.slice(0, whole.length - places)}.${whole.slice(-places)}`;
      out.push({ value: Number(corrected), text: corrected });
    }
  }
  for (let i = 0; i < text.length; i++) {
    const alternatives = CONFUSABLE_DIGITS[text[i] ?? ""];
    if (!alternatives) continue;
    for (const digit of alternatives) {
      const corrected = `${text.slice(0, i)}${digit}${text.slice(i + 1)}`;
      out.push({ value: Number(corrected), text: corrected });
    }
  }
  return out;
}

function center(box: ScanBox): { x: number; y: number } {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

interface Word {
  text: string;
  box: ScanBox;
  line: ScanTextLine;
  index: number;
}

function wordsOf(frame: ScanFrame): Word[] {
  const words: Word[] = [];
  for (const block of frame.blocks) {
    for (const line of block.lines) {
      const elements = line.elements.length
        ? line.elements
        : [{ text: line.text, box: line.box }];
      elements.forEach((element, index) => words.push({ ...element, line, index }));
    }
  }
  return words;
}

const NUMBER_PATTERN = /\d+(?:[.,]\d+)?/g;

/** Every number in the frame, each with the label nearest to it. */
function numberTokens(frame: ScanFrame): NumberToken[] {
  const words = wordsOf(frame);
  const labels = words
    .map((word) => ({ word, role: /\d/.test(word.text) ? null : labelOf(word.text) }))
    .filter((l): l is { word: Word; role: LabelRole } => l.role !== null);

  const tokens: NumberToken[] = [];
  for (const word of words) {
    const normalised = /\d/.test(word.text)
      ? [...word.text].map((ch) => DIGIT_LOOKALIKES[ch] ?? ch).join("")
      : word.text;
    const numbers = normalised.match(NUMBER_PATTERN);
    if (!numbers) continue;
    const ownLabel = labelOf(normalised.replace(NUMBER_PATTERN, " "));
    const label = ownLabel ?? nearestLabel(word, labels);
    for (const raw of numbers) {
      const text = raw.replace(",", ".");
      tokens.push({ text, value: Number(text), label });
    }
  }
  return tokens;
}

/**
 * The label for a number: the nearest one before it on its line, else the
 * nearest one within a few text heights.
 */
function nearestLabel(
  word: Word,
  labels: readonly { word: Word; role: LabelRole }[]
): LabelRole | null {
  const sameLine = labels
    .filter((l) => l.word.line === word.line && l.word.index < word.index)
    .sort((a, b) => b.word.index - a.word.index)[0];
  if (sameLine) return sameLine.role;

  const at = center(word.box);
  const reach = word.box.height * 4;
  let best: { role: LabelRole; distance: number } | null = null;
  for (const label of labels) {
    const c = center(label.word.box);
    const distance = Math.hypot(c.x - at.x, c.y - at.y);
    if (distance <= reach && (!best || distance < best.distance)) {
      best = { role: label.role, distance };
    }
  }
  return best?.role ?? null;
}

/** amount ≈ fuel × price per unit, within the pump's rounding. */
function multipliesOut(cost: number, fuel: number, price: number): boolean {
  if (!(cost > 0 && fuel > 0 && price > 1 && cost > fuel)) return false;
  return Math.abs(cost - fuel * price) <= price * 0.006 + 0.02;
}

function nearBenchmark(price: number, benchmark: number | null): boolean {
  return benchmark === null || Math.abs(price - benchmark) / benchmark <= BENCHMARK_BAND;
}

type PumpValues = Partial<Record<PumpRole, string>>;

interface FrameReading {
  values: PumpValues;
  /** The values passed the cross-checks. */
  checked: boolean;
  /** The frame shows a pump display. */
  pump: boolean;
}

interface Solution {
  values: Record<PumpRole, Candidate>;
  score: number;
}

function labelScore(tokens: readonly NumberToken[]): number {
  let score = 0;
  tokens.forEach((token, i) => {
    const role = PUMP_ROLES[i];
    if (token.label === role) score += 2;
    else if (token.label !== null) score -= 3;
  });
  return score;
}

function sameValues(a: Solution, b: Solution): boolean {
  return PUMP_ROLES.every((role) => a.values[role].value === b.values[role].value);
}

/** The single best solution, or null when the best ones disagree. */
function bestOf(solutions: readonly Solution[]): { best: Solution; unique: boolean } | null {
  const sorted = [...solutions].sort((a, b) => b.score - a.score);
  const best = sorted[0];
  if (!best) return null;
  const unique = sorted.every((s) => s.score < best.score || sameValues(s, best));
  return { best, unique };
}

function valuesOf(solution: Solution): PumpValues {
  return {
    cost: solution.values.cost.text,
    fuel: solution.values.fuel.text,
    pricePerUnit: solution.values.pricePerUnit.text,
  };
}

/** Every way three distinct tokens can be amount, fuel and price per unit. */
function* triples(tokens: readonly NumberToken[]): Generator<[NumberToken, NumberToken, NumberToken]> {
  for (const cost of tokens) {
    for (const fuel of tokens) {
      if (fuel === cost) continue;
      for (const price of tokens) {
        if (price === cost || price === fuel) continue;
        yield [cost, fuel, price];
      }
    }
  }
}

function readPumpFrame(frame: ScanFrame, context: ScanContext): FrameReading {
  const tokens = numberTokens(frame);
  // A preset amount is what the rider asked for, not what was delivered.
  const candidates = tokens.filter((t) => t.label !== "preset");
  const pumpLabels = new Set(tokens.map((t) => t.label).filter((l) => l !== null));

  // As read: every combination that multiplies out.
  const exact: Solution[] = [];
  for (const triple of triples(candidates)) {
    const [cost, fuel, price] = triple;
    if (multipliesOut(cost.value, fuel.value, price.value)) {
      exact.push({
        values: { cost, fuel, pricePerUnit: price },
        score: labelScore(triple),
      });
    }
  }
  const benchmark = context.benchmarkPrice;
  const exactInBand = exact.filter((s) => nearBenchmark(s.values.pricePerUnit.value, benchmark));
  const inBand = bestOf(exactInBand);
  if (inBand) {
    return { values: valuesOf(inBand.best), checked: inBand.unique, pump: true };
  }
  const offBenchmark = bestOf(exact);
  if (offBenchmark) {
    return { values: valuesOf(offBenchmark.best), checked: false, pump: true };
  }

  // One misread digit or dropped decimal point: kept only when one fix fits.
  const corrected: Solution[] = [];
  for (const triple of triples(candidates)) {
    for (let i = 0; i < 3; i++) {
      for (const fix of correctionsOf(triple[i]!)) {
        const values = triple.map((t, j) => (j === i ? fix : t)) as Candidate[];
        const [cost, fuel, price] = values as [Candidate, Candidate, Candidate];
        if (
          multipliesOut(cost.value, fuel.value, price.value) &&
          nearBenchmark(price.value, benchmark)
        ) {
          corrected.push({
            values: { cost, fuel, pricePerUnit: price },
            score: labelScore(triple),
          });
        }
      }
    }
  }
  const fixed = bestOf(corrected);
  if (fixed) return { values: valuesOf(fixed.best), checked: fixed.unique, pump: true };

  // Nothing checks out: each labelled number is a guess.
  const guesses: PumpValues = {};
  for (const role of PUMP_ROLES) {
    const token = candidates.find((t) => t.label === role);
    if (token) guesses[role] = token.text;
  }
  return {
    values: guesses,
    checked: false,
    pump: Object.keys(guesses).length > 0 || pumpLabels.size >= 2,
  };
}

/** The value most readings agree on; the latest wins a tie. */
function vote(values: readonly (string | undefined)[]): string | undefined {
  const counts = new Map<string, number>();
  let winner: string | undefined;
  let winnerCount = 0;
  for (const value of values) {
    if (value === undefined) continue;
    const count = (counts.get(value) ?? 0) + 1;
    counts.set(value, count);
    if (count >= winnerCount) {
      winner = value;
      winnerCount = count;
    }
  }
  return winner;
}

function sameReading(a: PumpValues, b: PumpValues): boolean {
  return PUMP_ROLES.every((role) => a[role] === b[role]);
}

/**
 * Reads one capture: the frames seen so far, oldest first. Call it again with
 * each new frame; `steady` says when to snap.
 */
export function readScan(frames: readonly ScanFrame[], context: ScanContext): ScanReading {
  const readings = frames.map((frame) => readPumpFrame(frame, context));
  const checked = readings.filter((r) => r.checked);
  // Checked frames outvote guesses: a guess only counts when nothing checked out.
  const voters = checked.length > 0 ? checked : readings;

  const voted: PumpValues = {};
  for (const role of PUMP_ROLES) {
    const value = vote(voters.map((r) => r.values[role]));
    if (value !== undefined) voted[role] = value;
  }

  const passes =
    checked.length > 0 &&
    voted.cost !== undefined &&
    voted.fuel !== undefined &&
    voted.pricePerUnit !== undefined &&
    multipliesOut(Number(voted.cost), Number(voted.fuel), Number(voted.pricePerUnit)) &&
    nearBenchmark(Number(voted.pricePerUnit), context.benchmarkPrice);

  const latest = readings.slice(-STEADY_FRAMES);
  const steady =
    passes &&
    latest.length === STEADY_FRAMES &&
    latest.every((r) => r.checked && sameReading(r.values, voted));

  const field = (role: PumpRole): ScanFieldReading => {
    const value = voted[role];
    if (value === undefined) return NOT_FOUND;
    return { status: passes ? "read" : "unsure", value };
  };

  return {
    kind: readings.some((r) => r.pump) ? "pump" : null,
    fields: {
      cost: field("cost"),
      fuel: field("fuel"),
      pricePerUnit: field("pricePerUnit"),
      odometer: NOT_FOUND,
    },
    steady,
  };
}
