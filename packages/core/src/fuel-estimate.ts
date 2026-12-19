import { guessFullFill } from "./full-fill.ts";
import { parameterRange, type ParametricLimit } from "./parametric-limits.ts";
import type {
  EconomyRange,
  EconomyStage,
  FillUp,
  FuelEstimate,
  FullFillUse,
  Vehicle,
} from "./types.ts";
import { MS_PER_DAY } from "./units.ts";

/** The Economy Range covers the last 90 days of Fill-Ups... */
export const ECONOMY_WINDOW_DAYS = 90;
/** ...stretched back to at least this many Fill-Ups. */
export const ECONOMY_WINDOW_MIN_FILLS = 8;
/** Riding Variation is the smallest that fits, from 5%... */
export const RIDING_VARIATION_FLOOR = 0.05;
/** ...to 30%; a history that needs more is a Conflict, not a wider range. */
export const RIDING_VARIATION_CAP = 0.3;
/**
 * A Full Fill leaves the tank within the top δ of its capacity, because
 * auto-stop varies and pumps round. δ is the smallest share of the capacity
 * that fits, from this floor...
 */
export const FULL_FILL_TOLERANCE_FLOOR = 0.005;
/** ...up to this bound. */
export const FULL_FILL_TOLERANCE_CAP = 0.03;
/** Wide while the range's half-width is over this share of its middle. */
export const WIDE_HALF_WIDTH_SHARE = 0.15;

/** How finely the learned δ and τ are searched for. */
const LEARNING_PRECISION = 0.0005;

interface ChainFill {
  fillUp: FillUp;
  fullFill: FullFillUse | null;
}

/** One Vehicle's live Fill-Ups in tank order: odometer, then time, then id. */
function tankOrder(vehicle: Vehicle, fillUps: readonly FillUp[]): FillUp[] {
  return fillUps
    .filter((f) => f.vehicleId === vehicle.id && !f.deletedAt)
    .sort(
      (a, b) =>
        a.odometer - b.odometer ||
        Date.parse(a.loggedAt) - Date.parse(b.loggedAt) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    );
}

/** Index of the first Fill-Up in the Economy Range window. */
function windowStart(ordered: readonly FillUp[]): number {
  const latest = Math.max(...ordered.map((f) => Date.parse(f.loggedAt)));
  const cutoff = latest - ECONOMY_WINDOW_DAYS * MS_PER_DAY;
  const inWindow = ordered.filter((f) => Date.parse(f.loggedAt) >= cutoff).length;
  const size = Math.min(ordered.length, Math.max(inWindow, ECONOMY_WINDOW_MIN_FILLS));
  return ordered.length - size;
}

/**
 * The problem in the solver's terms, with volumes in units of `volumeScale`
 * and distances in units of `distanceScale` so its numbers stay near 1.
 *
 * Unknown m_i (node i + 1) is the room left in the tank after fill i: the
 * effective Tank Capacity less the level. Node 0 is a fixed zero. The
 * parameter is the window's typical fuel burned per unit of distance.
 */
interface Problem {
  nodeCount: number;
  fills: readonly { amount: number; full: boolean }[];
  distances: readonly number[]; // distances[i]: from fill i - 1 to fill i
  windowStart: number;
  /** Room in the tank after a fill can't exceed capacity − amount; null when unknown. */
  capacity: number | null;
}

function buildLimits(problem: Problem, delta: number, tau: number): ParametricLimit[] {
  const { fills, distances, capacity } = problem;
  const node = (i: number) => i + 1;
  const limits: ParametricLimit[] = [];

  // Tank order first, so a forward sweep settles a chain in one pass.
  for (let i = 0; i < fills.length; i++) {
    const { amount, full } = fills[i]!;
    // Never more than full.
    limits.push({ from: node(i), to: 0, constant: 0, slope: 0 });
    // Never less than empty before the fill, and near full after a Full Fill.
    let room = capacity === null ? Infinity : capacity - amount;
    if (full) room = Math.min(room, delta);
    if (Number.isFinite(room)) limits.push({ from: 0, to: node(i), constant: room, slope: 0 });

    if (i === 0) continue;
    const d = distances[i]!;
    if (i > problem.windowStart) {
      // burned = amount + m_i − m_{i−1}, within ±τ of typical · distance.
      limits.push({ from: node(i - 1), to: node(i), constant: -amount, slope: (1 + tau) * d });
      limits.push({ from: node(i), to: node(i - 1), constant: amount, slope: -(1 - tau) * d });
    } else {
      // Outside the window an Interval only burns something, never nothing less.
      limits.push({ from: node(i), to: node(i - 1), constant: amount, slope: 0 });
    }
  }

  // The window's total burn is its typical rate times its distance.
  const s = problem.windowStart;
  const end = fills.length - 1;
  let windowAmount = 0;
  let windowDistance = 0;
  for (let i = s + 1; i <= end; i++) {
    windowAmount += fills[i]!.amount;
    windowDistance += distances[i]!;
  }
  limits.push({ from: node(s), to: node(end), constant: -windowAmount, slope: windowDistance });
  limits.push({ from: node(end), to: node(s), constant: windowAmount, slope: -windowDistance });
  return limits;
}

/** The typical-burn interval for these δ and τ, or null when nothing fits. */
function solve(problem: Problem, delta: number, tau: number) {
  let windowAmount = 0;
  let windowDistance = 0;
  for (let i = problem.windowStart + 1; i < problem.fills.length; i++) {
    windowAmount += problem.fills[i]!.amount;
    windowDistance += problem.distances[i]!;
  }
  return parameterRange(
    problem.nodeCount,
    buildLimits(problem, delta, tau),
    windowAmount / windowDistance
  );
}

/** Smallest value in [floor, cap] for which `fits` holds, given it holds at cap. */
function smallestFitting(floor: number, cap: number, fits: (v: number) => boolean): number {
  if (fits(floor)) return floor;
  let lo = floor;
  let hi = cap;
  while (hi - lo > LEARNING_PRECISION) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

function emptyEstimate(
  windowFillCount: number,
  effectiveTankCapacity: number | null,
  fullFills: FullFillUse[]
): FuelEstimate {
  return {
    economyRange: null,
    stage: "none",
    windowFillCount,
    ridingVariation: null,
    effectiveTankCapacity,
    fullFills,
  };
}

/**
 * The fuel-estimate section of a Vehicle's analytics (ADR 0004): every typical
 * Fuel Economy consistent with its Fill-Ups and Anchors over the window, as the
 * Economy Range. A pure function of the Vehicle and its Fill-Ups, re-solved
 * from scratch on every call; nothing is stored.
 */
export function computeFuelEstimate(
  vehicle: Vehicle,
  fillUps: readonly FillUp[]
): FuelEstimate {
  const ordered = tankOrder(vehicle, fillUps);
  const largestFill = ordered.reduce((max, f) => Math.max(max, f.fuelAmount), 0);
  const entered =
    typeof vehicle.tankCapacity === "number" && vehicle.tankCapacity > 0
      ? vehicle.tankCapacity
      : null;
  const effectiveTankCapacity = entered === null ? null : Math.max(entered, largestFill);

  const chain: ChainFill[] = ordered.map((fillUp) => {
    const known = fillUp.fullFill ?? null;
    const value = known ?? guessFullFill(fillUp);
    return {
      fillUp,
      fullFill:
        value === "full"
          ? { fillUpId: fillUp.id, source: known ? "user" : "guess", used: true }
          : null,
    };
  });
  const fullFillUses = () => chain.flatMap((c) => (c.fullFill ? [c.fullFill] : []));

  if (ordered.length < 2) return emptyEstimate(ordered.length, effectiveTankCapacity, fullFillUses());
  const start = windowStart(ordered);
  const windowFillCount = ordered.length - start;

  const windowDistance = ordered[ordered.length - 1]!.odometer - ordered[start]!.odometer;
  const volumeScale = effectiveTankCapacity ?? largestFill;
  if (!(windowDistance > 0) || !(volumeScale > 0)) {
    return emptyEstimate(windowFillCount, effectiveTankCapacity, fullFillUses());
  }
  const distanceScale = windowDistance / (windowFillCount - 1);

  const problemFor = (): Problem => ({
    nodeCount: ordered.length + 1,
    fills: chain.map((c) => ({
      amount: c.fillUp.fuelAmount / volumeScale,
      full: c.fullFill?.used === true,
    })),
    distances: ordered.map((f, i) =>
      i === 0 ? 0 : Math.max(0, f.odometer - ordered[i - 1]!.odometer) / distanceScale
    ),
    windowStart: start,
    capacity: effectiveTankCapacity === null ? null : effectiveTankCapacity / volumeScale,
  });

  let problem = problemFor();
  const fitsLoosest = (p: Problem) =>
    solve(p, FULL_FILL_TOLERANCE_CAP, RIDING_VARIATION_CAP) !== null;

  // A history that doesn't fit first loses a guessed Full Fill, latest first.
  if (!fitsLoosest(problem)) {
    const guessed = chain.filter((c) => c.fullFill?.source === "guess").reverse();
    let fixed = false;
    for (const c of guessed) {
      c.fullFill!.used = false;
      if (fitsLoosest(problemFor())) {
        fixed = true;
        break;
      }
      c.fullFill!.used = true;
    }
    if (!fixed) for (const c of guessed) c.fullFill!.used = false;
    problem = problemFor();
    // Breaking the chain at a Conflict comes with the Conflict ticket; until
    // then a history that still doesn't fit gets no range.
    if (!fitsLoosest(problem)) return emptyEstimate(windowFillCount, effectiveTankCapacity, fullFillUses());
  }

  const delta = smallestFitting(FULL_FILL_TOLERANCE_FLOOR, FULL_FILL_TOLERANCE_CAP, (d) =>
    solve(problem, d, RIDING_VARIATION_CAP) !== null
  );
  const tau = smallestFitting(RIDING_VARIATION_FLOOR, RIDING_VARIATION_CAP, (t) =>
    solve(problem, delta, t) !== null
  );
  // The range allows every Interval the full Riding Variation cap. The
  // smallest τ that fits is only a lower bound on how much the rider really
  // varies, and solving at it would drop true histories from the range.
  const burn = solve(problem, delta, RIDING_VARIATION_CAP);

  const usedFullFills = chain.filter((c) => c.fullFill?.used).length;
  const anchored = effectiveTankCapacity !== null || usedFullFills >= 2;
  if (!burn || !anchored || !(burn.low > 0) || !Number.isFinite(burn.high)) {
    return { ...emptyEstimate(windowFillCount, effectiveTankCapacity, fullFillUses()), ridingVariation: tau };
  }

  // Typical burn per scaled distance → economy in the Vehicle's own units.
  const toEconomy = (b: number) => distanceScale / (b * volumeScale);
  const low = toEconomy(burn.high);
  const high = toEconomy(burn.low);
  const middle = (low + high) / 2;
  const halfWidth = (high - low) / 2;
  const economyRange: EconomyRange = { low, high, middle, halfWidth };
  const stage: EconomyStage = halfWidth > WIDE_HALF_WIDTH_SHARE * middle ? "wide" : "narrow";

  return {
    economyRange,
    stage,
    windowFillCount,
    ridingVariation: tau,
    effectiveTankCapacity,
    fullFills: fullFillUses(),
  };
}
