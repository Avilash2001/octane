/**
 * Scan Reader: turns the text recognised in a capture's frames into Log
 * Fill-Up values (ADR 0005). Pure TypeScript with no React Native imports, so
 * it runs under `node --test`.
 *
 * A capture is a run of frames from one live camera session. Each frame is
 * read on its own, both as a pump display and as a dashboard (`dashboard.ts`),
 * and whichever it looks more like decides the photo's kind. Then each field
 * takes the value most frames agree on.
 * Values that check each other (amount ≈ fuel × price per unit, that price
 * near the Local Benchmark Price) come out `read`; a best guess that failed
 * the checks comes out `unsure`; anything else `not-found`.
 */

import type { DistanceUnit, Gauge, GaugeReading } from "@octane/core";
import { readDashboardFrame, type DashboardFrameReading } from "./dashboard.ts";
import {
  mergeDashboardLayout,
  type DashboardLayout,
  type GaugeLayout,
} from "./dashboard-layout.ts";
import { gaugeLayoutOf, readGauge } from "./gauge.ts";
import type { ScanLumaPlane } from "./luma-sampling.ts";
import { center, digitsOf, wordsOf, type Word } from "./recognised-text.ts";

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

export type { ScanLumaPlane } from "./luma-sampling.ts";

/** One camera frame (or a still photo): the text recognised in it, with boxes in frame pixels. */
export interface ScanFrame {
  /** The upright frame's size in pixels, which the text boxes are measured in. */
  size: { width: number; height: number };
  blocks: ScanTextBlock[];
  /** For gauge analysis; absent when the camera doesn't provide it. */
  luma?: ScanLumaPlane;
  /**
   * When the live camera saw it (epoch ms). A frame without one (a still, or
   * a recorded capture) is taken to follow the one before at the camera's
   * cadence, `SCAN_FRAME_INTERVAL_MS`.
   */
  atMs?: number;
}

/** What the Scan Reader knows about the Fill-Up being logged. */
export interface ScanContext {
  /**
   * The Local Benchmark Price of the selected Fuel Variant, in the Vehicle's
   * currency and volume unit; null when there's none to compare with.
   */
  benchmarkPrice: number | null;
  /**
   * The selected Vehicle's last odometer, in its distance unit; null (or
   * absent) before its first Fill-Up. A Dashboard Photo's odometer is checked
   * against it.
   */
  lastOdometer?: number | null;
  /**
   * The selected Vehicle's fuel gauge; null (or absent) when it has none set,
   * and then no Gauge Reading is suggested.
   */
  gauge?: Gauge | null;
  /** The selected Vehicle's id; absent when only that Vehicle is known. */
  vehicleId?: string | null;
  /**
   * Every Vehicle in the garage, the selected one included, for matching a
   * Dashboard Photo's odometer to the Vehicle it belongs to.
   */
  vehicles?: readonly ScanVehicle[];
  /**
   * The selected Vehicle's Dashboard Layout, learned on this phone; null (or
   * absent) before one is learned. The odometer and gauge are looked for
   * there first.
   */
  layout?: DashboardLayout | null;
}

/** What the Scan Reader knows of each Vehicle in the garage. */
export interface ScanVehicle {
  id: string;
  /** Its last odometer, in its own distance unit; null before its first Fill-Up. */
  lastOdometer: number | null;
  distanceUnit: DistanceUnit;
  /**
   * Its fuel gauge, read in place of the selected Vehicle's when the
   * odometer matches this one; null (or absent) when it has none set.
   */
  gauge?: Gauge | null;
  /** Its Dashboard Layout, used in place of the selected Vehicle's when the odometer matches it. */
  layout?: DashboardLayout | null;
}

/**
 * What a photo shows, decided from its content, not the slot it was taken
 * in; also the Log Fill-Up form's photo slot for it.
 */
export type ScanPhotoKind = "dashboard" | "pump";

/** The Scan photo slots, in the order they are taken. */
export const SCAN_PHOTO_KINDS: readonly ScanPhotoKind[] = ["dashboard", "pump"];

export type ScanField = "fuel" | "cost" | "pricePerUnit" | "odometer";

/**
 * What a Scan made of one value: read (it passed the checks), unsure (a best
 * guess that failed them) or not found.
 */
export type ScanResult<T> =
  | { status: "read"; value: T }
  | { status: "unsure"; value: T }
  | { status: "not-found" };

/** One field's outcome, with the value as text the form accepts. */
export type ScanFieldReading = ScanResult<string>;

/** The gauge's suggested Gauge Reading. */
export type ScanGaugeReading = ScanResult<GaugeReading>;

export interface ScanReading {
  kind: ScanPhotoKind | null;
  fields: Record<ScanField, ScanFieldReading>;
  /**
   * The Gauge Reading a Dashboard Photo suggests, read off the frames' luma
   * planes against the gauge of the Vehicle it belongs to (the matched one,
   * when the odometer picked another); null when that Vehicle has no gauge.
   */
  gauge: ScanGaugeReading | null;
  /**
   * The Vehicle a Dashboard Photo belongs to, only when its odometer fits
   * exactly one Vehicle and that isn't the selected one; the odometer is then
   * read against that Vehicle. Null otherwise: Octane never guesses.
   */
  matchedVehicleId: string | null;
  /**
   * The same values won the vote across the last few frames and pass the
   * checks: the camera can snap.
   */
  steady: boolean;
  /**
   * A Dashboard Photo's updated Dashboard Layout candidate for the Vehicle it
   * belongs to: where the odometer and gauge were found, laid over what its
   * layout knew. Saved only if the rider seals the odometer and Gauge Reading
   * unchanged. Null for any other photo.
   */
  layout: DashboardLayout | null;
}

/** Consecutive agreeing, checked frames that make a reading steady. */
export const STEADY_FRAMES = 3;

/**
 * A live capture keeps one frame per this many ms. ML Kit hands back its
 * latest result with every camera frame, so the same text often comes
 * again; each kept frame still counts, with the brightness of its own frame.
 */
export const SCAN_FRAME_INTERVAL_MS = 100;

/**
 * How long a bar gauge reading its last bar (or none) is watched before a
 * Dashboard Photo is steady: long enough to see a blinking last bar (Reserve)
 * both lit and dark, as cars blink it about once a second.
 */
export const GAUGE_WATCH_MS = 2000;

/** How far back a live capture's frames are kept and voted across. */
export const CAPTURE_WINDOW_MS = 3000;

/** When a capture's frame was seen: its own time, else at the camera's cadence. */
function timeOf(frames: readonly ScanFrame[], index: number): number {
  return frames[index]?.atMs ?? index * SCAN_FRAME_INTERVAL_MS;
}

/**
 * A live capture's frames with `frame` added: at most one per
 * `SCAN_FRAME_INTERVAL_MS` (an identical recognition still counts as a
 * frame), and none older than `CAPTURE_WINDOW_MS` before it.
 */
export function withFrame(frames: readonly ScanFrame[], frame: ScanFrame): ScanFrame[] {
  const last = frames[frames.length - 1];
  if (frame.atMs === undefined || last?.atMs === undefined) {
    // Untimed frames come at the camera's cadence: keep as many as the window holds.
    return [...frames, frame].slice(-(CAPTURE_WINDOW_MS / SCAN_FRAME_INTERVAL_MS + 1));
  }
  // One per interval of the clock, so a camera's own cadence doesn't skew it.
  const slot = (atMs: number) => Math.floor(atMs / SCAN_FRAME_INTERVAL_MS);
  if (slot(frame.atMs) <= slot(last.atMs)) return [...frames];
  const since = frame.atMs - CAPTURE_WINDOW_MS;
  return [...frames.filter((f) => (f.atMs ?? since) >= since), frame];
}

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

const NUMBER_PATTERN = /\d+(?:[.,]\d+)?/g;

/** Every number in the frame, each with the label nearest to it. */
function numberTokens(frame: ScanFrame): NumberToken[] {
  const words = wordsOf(frame);
  const labels = words
    .map((word) => ({ word, role: /\d/.test(word.text) ? null : labelOf(word.text) }))
    .filter((l): l is { word: Word; role: LabelRole } => l.role !== null);

  const tokens: NumberToken[] = [];
  for (const word of words) {
    const normalised = digitsOf(word.text);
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
  /** How strongly the frame looks like a pump display. */
  evidence: number;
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
  const evidence = (solved: boolean) => pumpLabels.size + (solved ? 2 : 0);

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
    return { values: valuesOf(inBand.best), checked: inBand.unique, evidence: evidence(true) };
  }
  const offBenchmark = bestOf(exact);
  if (offBenchmark) {
    return { values: valuesOf(offBenchmark.best), checked: false, evidence: evidence(true) };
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
  if (fixed) {
    return { values: valuesOf(fixed.best), checked: fixed.unique, evidence: evidence(true) };
  }

  // Nothing checks out: each labelled number is a guess.
  const guesses: PumpValues = {};
  for (const role of PUMP_ROLES) {
    const token = candidates.find((t) => t.label === role);
    if (token) guesses[role] = token.text;
  }
  return { values: guesses, checked: false, evidence: evidence(false) };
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

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/**
 * Reads one capture: the frames seen so far, oldest first. Call it again with
 * each new frame; `steady` says when to snap. Whether it's a dashboard or a
 * pump comes from what the frames show, whichever slot it was taken in.
 */
export function readScan(frames: readonly ScanFrame[], context: ScanContext): ScanReading {
  const pump = readPump(frames.map((frame) => readPumpFrame(frame, context)), context);
  const dashboardFor = (lastOdometer: number | null, layout: DashboardLayout | null | undefined) =>
    readDashboard(
      frames.map((frame) => readDashboardFrame(frame, lastOdometer, layout?.odometer))
    );
  const selected = dashboardFor(context.lastOdometer ?? null, context.layout);
  const match = matchVehicle(context, dashboardFor);
  const dashboard = match?.dashboard ?? selected;
  // The gauge and layout are the ones of the Vehicle the photo belongs to.
  const matched = match ? context.vehicles?.find((v) => v.id === match.vehicleId) : undefined;
  const gauge = match ? matched?.gauge : context.gauge;
  const layout = match ? matched?.layout : context.layout;
  const lumas = frames.map((frame) => frame.luma);
  const kind: ScanPhotoKind | null =
    pump.evidence > dashboard.evidence
      ? "pump"
      : dashboard.evidence > pump.evidence
        ? "dashboard"
        : null;
  return {
    kind,
    fields: {
      cost: kind === "dashboard" ? NOT_FOUND : pump.fields.cost,
      fuel: kind === "dashboard" ? NOT_FOUND : pump.fields.fuel,
      pricePerUnit: kind === "dashboard" ? NOT_FOUND : pump.fields.pricePerUnit,
      odometer: kind === "pump" ? NOT_FOUND : dashboard.odometer,
    },
    gauge: !gauge
      ? null
      : kind === "pump"
        ? { status: "not-found" }
        : readGauge(lumas, gauge, layout?.gauge),
    steady:
      kind === "pump"
        ? pump.steady
        : kind === "dashboard"
          ? dashboard.steady && (!gauge || gaugeSteady(frames, gauge, layout?.gauge))
          : false,
    matchedVehicleId: kind === "dashboard" ? (match?.vehicleId ?? null) : null,
    layout:
      kind === "dashboard"
        ? mergeDashboardLayout(layout, {
            ...(dashboard.box ? { odometer: dashboard.box } : {}),
            ...withGaugeLayout(gauge ? gaugeLayoutOf(lumas, gauge, layout?.gauge) : null),
          })
        : null,
  };
}

/**
 * Whether the gauge agrees across the steady frames. A last bar (or none)
 * lit might be blinking, so a bar gauge reading that is watched for
 * `GAUGE_WATCH_MS` first. A gauge no recent frame shows (no luma, or out of
 * view) doesn't hold the snap: the picker is left for the rider.
 */
function gaugeSteady(
  frames: readonly ScanFrame[],
  gauge: Gauge,
  layout: GaugeLayout | undefined
): boolean {
  const lumasOf = (from: number) => frames.slice(from).map((frame) => frame.luma);
  const latest = readGauge(lumasOf(-STEADY_FRAMES), gauge, layout);
  if (latest.status === "not-found") return true;
  const nearEmpty = latest.value === 0 || latest.value === 1 || latest.value === "reserve";
  if (gauge.type !== "bars" || !nearEmpty) return latest.status === "read";

  const now = timeOf(frames, frames.length - 1);
  if (now - timeOf(frames, 0) < GAUGE_WATCH_MS) return false;
  const watchedFrom = frames.findIndex((_, i) => timeOf(frames, i) >= now - GAUGE_WATCH_MS);
  return readGauge(lumasOf(watchedFrom), gauge, layout).status === "read";
}

function withGaugeLayout(gauge: GaugeLayout | null): { gauge?: GaugeLayout } {
  return gauge ? { gauge } : {};
}

type DashboardReading = ReturnType<typeof readDashboard>;

/**
 * The one Vehicle the odometer fits (above its last odometer, within a
 * sensible distance, in the unit the dashboard shows), when that isn't the
 * selected Vehicle. None, several, or the selected one itself match nothing.
 */
function matchVehicle(
  context: ScanContext,
  dashboardFor: (
    lastOdometer: number | null,
    layout: DashboardLayout | null | undefined
  ) => DashboardReading
): { vehicleId: string; dashboard: DashboardReading } | null {
  const fitting: { vehicleId: string; dashboard: DashboardReading }[] = [];
  for (const vehicle of context.vehicles ?? []) {
    if (vehicle.lastOdometer === null) continue;
    const dashboard = dashboardFor(vehicle.lastOdometer, vehicle.layout);
    const fits =
      dashboard.odometer.status === "read" &&
      (dashboard.unit === null || dashboard.unit === vehicle.distanceUnit);
    if (fits) fitting.push({ vehicleId: vehicle.id, dashboard });
  }
  const only = fitting.length === 1 ? fitting[0] : undefined;
  return only && only.vehicleId !== context.vehicleId ? only : null;
}

/** The odometer across a capture's frames. */
function readDashboard(readings: readonly DashboardFrameReading[]) {
  const checked = readings.filter((r) => r.checked);
  const voters = checked.length > 0 ? checked : readings;
  const voted = vote(voters.map((r) => r.odometer));
  const latest = readings.slice(-STEADY_FRAMES);
  // The unit the frames showed beside the winning odometer, the latest first.
  const unit =
    [...voters].reverse().find((r) => r.odometer === voted && r.unit !== null)?.unit ?? null;
  // Where the winning odometer sat, the latest frame first.
  const box = [...voters].reverse().find((r) => r.odometer === voted && r.box)?.box ?? null;
  return {
    evidence: sum(readings.map((r) => r.evidence)),
    unit,
    box,
    odometer:
      voted === undefined
        ? NOT_FOUND
        : ({ status: checked.length > 0 ? "read" : "unsure", value: voted } as ScanFieldReading),
    steady:
      voted !== undefined &&
      latest.length === STEADY_FRAMES &&
      latest.every((r) => r.checked && r.odometer === voted),
  };
}

/** The fuel, cost and price per unit across a capture's frames. */
function readPump(readings: readonly FrameReading[], context: ScanContext) {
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
    evidence: sum(readings.map((r) => r.evidence)),
    fields: { cost: field("cost"), fuel: field("fuel"), pricePerUnit: field("pricePerUnit") },
    steady,
  };
}
