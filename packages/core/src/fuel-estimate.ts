import { guessFullFill } from "./full-fill.ts";
import { parameterRange, type ParametricLimit } from "./parametric-limits.ts";
import type {
  Conflict,
  ConflictCause,
  ConflictDirection,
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
/** Chains tried while breaking one history, before it counts as unexplained. */
const MAX_BREAK_ATTEMPTS = 64;
/** Which way a break fails, in the order candidates are tried on a full tie. */
const DIRECTIONS: readonly ConflictDirection[] = ["burned_more_than_held", "added_more_than_room"];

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
 * The tank-level chain in the solver's terms, with volumes in units of
 * `volumeScale` and distances in units of `distanceScale` so its numbers stay
 * near 1. The unknowns are the room left in the tank after each fill (the
 * effective Tank Capacity less the level); the parameter is the window's
 * typical fuel burned per unit of distance.
 */
interface TankChain {
  fills: readonly { amount: number; full: boolean }[];
  /** distances[i] runs from fill i − 1 to fill i; distances[0] is 0. */
  distances: readonly number[];
  /** Index of the window's first fill: its Intervals are the ones after it. */
  windowStart: number;
  /** Fuel added and distance covered over the window's Intervals. */
  windowAmount: number;
  windowDistance: number;
  /** Effective Tank Capacity; null when the Vehicle has none. */
  capacity: number | null;
  /** Where the chain is broken, ascending by Interval. */
  breaks: readonly ChainBreak[];
}

/**
 * A break in the chain at the Interval from fill `at` − 1 to fill `at`
 * (ADR 0004): the side of its Riding Variation limit that fails is dropped.
 *
 * - added_more_than_room: it burned more than its distance allows, so more
 *   was added than there was room for. Every likely cause (an odometer typed
 *   too low, a wrong "full", too small a Tank Capacity) misstates a distance
 *   or a limit, not the fuel, so no fuel goes unaccounted.
 * - burned_more_than_held: its distance needs more fuel than the tank held.
 *   A fill not logged may have let in up to a tank of fuel nobody logged, so
 *   the room after fill `at` and later is measured from a datum of its own,
 *   that much above the one before. That fuel counts towards the burn.
 */
interface ChainBreak {
  at: number;
  direction: ConflictDirection;
}

/** Node of the room left after fill i; node 0 is the fixed zero. */
const roomAfter = (i: number) => i + 1;
/** Node of the b-th break's datum (only burned_more breaks use theirs). */
const breakDatum = (chain: TankChain, b: number) => chain.fills.length + 1 + b;
const nodeCount = (chain: TankChain) => chain.fills.length + 1 + chain.breaks.length;
const letsFuelIn = (b: ChainBreak) => b.direction === "burned_more_than_held";

/**
 * The node fill i's room is measured from: zero, or the datum of the latest
 * break at or before i that let fuel in. Room is the datum's offset, so in
 * node terms an Interval's burn, unlogged fuel included, is still
 * amount + node_i − node_{i−1}.
 */
function datumOf(chain: TankChain, i: number): number {
  let datum = 0;
  chain.breaks.forEach((b, index) => {
    if (b.at <= i && letsFuelIn(b)) datum = breakDatum(chain, index);
  });
  return datum;
}

/**
 * The chain's limits up to fill `upTo` (the whole chain by default). The
 * window's total burn only binds the whole chain, so a prefix that fails
 * fails on its own Intervals.
 */
function buildLimits(
  chain: TankChain,
  fullFillTolerance: number,
  ridingVariation: number,
  upTo = chain.fills.length - 1
): ParametricLimit[] {
  const { fills, distances, capacity } = chain;
  const limits: ParametricLimit[] = [];

  // Tank order first, so a forward sweep settles a chain in one pass.
  for (let i = 0; i <= upTo; i++) {
    const { amount, full } = fills[i]!;
    const datum = datumOf(chain, i);
    // Never more than full.
    limits.push({ from: roomAfter(i), to: datum, constant: 0, slope: 0 });
    // Never less than empty before the fill, and near full after a Full Fill.
    let maxRoom = capacity === null ? Infinity : capacity - amount;
    if (full) maxRoom = Math.min(maxRoom, fullFillTolerance);
    if (Number.isFinite(maxRoom)) {
      limits.push({ from: datum, to: roomAfter(i), constant: maxRoom, slope: 0 });
    }

    if (i === 0) continue;
    const distance = distances[i]!;
    const broken = chain.breaks.findIndex((b) => b.at === i);
    const dropped = broken < 0 ? null : chain.breaks[broken]!.direction;
    const inWindow = i > chain.windowStart;
    // burned = amount + room_i − room_{i−1}, within ±τ of typical · distance.
    if (inWindow && dropped !== "added_more_than_room") {
      limits.push({
        from: roomAfter(i - 1),
        to: roomAfter(i),
        constant: -amount,
        slope: (1 + ridingVariation) * distance,
      });
    }
    // Outside the window an Interval only has to burn something.
    if (dropped !== "burned_more_than_held") {
      limits.push({
        from: roomAfter(i),
        to: roomAfter(i - 1),
        constant: amount,
        slope: inWindow ? -(1 - ridingVariation) * distance : 0,
      });
    } else {
      // Fuel nobody logged: none taken out, at most a tank put in.
      const before = datumOf(chain, i - 1);
      const datum = breakDatum(chain, broken);
      limits.push({ from: datum, to: before, constant: 0, slope: 0 });
      if (capacity !== null) limits.push({ from: before, to: datum, constant: capacity, slope: 0 });
    }
  }

  if (upTo < fills.length - 1) return limits;
  // The window's total burn is its typical rate times its distance.
  const first = roomAfter(chain.windowStart);
  const last = roomAfter(fills.length - 1);
  const { windowAmount, windowDistance } = chain;
  limits.push({ from: first, to: last, constant: -windowAmount, slope: windowDistance });
  limits.push({ from: last, to: first, constant: windowAmount, slope: -windowDistance });
  return limits;
}

/**
 * The window's typical burn per distance for these δ and τ over the chain up
 * to fill `upTo`, or null when nothing fits.
 */
function typicalBurn(
  chain: TankChain,
  fullFillTolerance: number,
  ridingVariation: number,
  upTo = chain.fills.length - 1
) {
  return parameterRange(
    nodeCount(chain),
    buildLimits(chain, fullFillTolerance, ridingVariation, upTo),
    chain.windowAmount / chain.windowDistance
  );
}

/** Whether anything fits at the caps of δ and τ, up to fill `upTo`. */
function fitsAtAll(chain: TankChain, upTo = chain.fills.length - 1): boolean {
  return typicalBurn(chain, FULL_FILL_TOLERANCE_CAP, RIDING_VARIATION_CAP, upTo) !== null;
}

const withBreak = (chain: TankChain, at: number, direction: ConflictDirection): TankChain => ({
  ...chain,
  breaks: [...chain.breaks, { at, direction }].sort((a, b) => a.at - b.at),
});

/**
 * The last fill up to which the chain fits, at most `from`; 0 when even the
 * first Interval fails. A prefix that fits keeps fitting with fewer fills, so
 * a bisection finds it.
 */
function fitsUpTo(chain: TankChain, from = chain.fills.length - 1): number {
  if (fitsAtAll(chain, from)) return from;
  let lo = 0; // fits: one fill alone has no Interval to fail
  let hi = from; // doesn't fit
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (fitsAtAll(chain, mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * Breaks a chain that doesn't fit (ADR 0004) at the first fill where it stops
 * fitting, trying first the break that lets the chain fit furthest, then the
 * one with the smallest Riding Variation, then the latest; and carries on.
 * A break that leads nowhere is undone for the next one. Returns the chain
 * unbroken when it fits, null when nothing tried within the budget fits.
 */
function breakChain(chain: TankChain): TankChain | null {
  const last = chain.fills.length - 1;
  let attempts = 0;
  const search = (tank: TankChain): TankChain | null => {
    const firstFailing = fitsUpTo(tank) + 1;
    if (firstFailing > last) return tank;
    const candidates: { chain: TankChain; at: number; reach: number; ridingVariation: number }[] = [];
    for (let at = firstFailing; at >= 1; at--) {
      if (tank.breaks.some((b) => b.at === at)) continue;
      for (const direction of DIRECTIONS) {
        // Outside the window an Interval has no upper limit to drop.
        if (direction === "added_more_than_room" && at <= tank.windowStart) continue;
        const candidate = withBreak(tank, at, direction);
        if (!fitsAtAll(candidate, firstFailing)) continue;
        const reach = fitsUpTo(candidate);
        const ridingVariation = smallestFitting(
          RIDING_VARIATION_FLOOR,
          RIDING_VARIATION_CAP,
          (t) => typicalBurn(candidate, FULL_FILL_TOLERANCE_CAP, t, reach) !== null
        );
        candidates.push({ chain: candidate, at, reach, ridingVariation });
      }
    }
    // Stable sort: on a full tie, the order they were found in (latest first).
    candidates.sort(
      (a, b) => b.reach - a.reach || a.ridingVariation - b.ridingVariation || b.at - a.at
    );
    for (const candidate of candidates) {
      if (++attempts > MAX_BREAK_ATTEMPTS) return null;
      const found = search(candidate.chain);
      if (found) return found;
    }
    return null;
  };
  return search(chain);
}

/**
 * The Conflicts a broken chain reports, in tank order. A mistyped odometer
 * makes the Interval before its Fill-Up and the one after fail opposite ways:
 * that pair is one Conflict on that Fill-Up, with the odometer first.
 */
function conflictsOf(
  tank: TankChain,
  ordered: readonly FillUp[],
  chain: readonly ChainFill[],
  capacityEntered: boolean
): Conflict[] {
  const conflicts: Conflict[] = [];
  for (let b = 0; b < tank.breaks.length; b++) {
    const { at, direction } = tank.breaks[b]!;
    const next = tank.breaks[b + 1];
    let causes = likelyCauses(direction, chain[at - 1]!, chain[at]!, capacityEntered);
    if (next && next.at === at + 1 && next.direction !== direction) {
      const odometer: ConflictCause =
        direction === "burned_more_than_held" ? "odometer_too_high" : "odometer_too_low";
      causes = [odometer, ...causes.filter((c) => c !== odometer)];
      b++;
    }
    conflicts.push({ fillUpId: ordered[at]!.id, direction, likelyCauses: causes });
  }
  return conflicts;
}

/**
 * What usually causes a Conflict this way round at the Interval from `start`
 * to `end`, most likely first. A "full" the user set pins the level after it
 * too high when wrong: the Interval it ends seems to burn too little, the one
 * it starts too much. Too small a Tank Capacity only when one was entered.
 */
function likelyCauses(
  direction: ConflictDirection,
  start: ChainFill,
  end: ChainFill,
  capacityEntered: boolean
): ConflictCause[] {
  const userFull = (c: ChainFill) => c.fullFill?.source === "user" && c.fullFill.used;
  if (direction === "burned_more_than_held") {
    const causes: ConflictCause[] = ["fill_not_logged", "odometer_too_high"];
    if (userFull(end)) causes.push("wrong_full_fill");
    return causes;
  }
  const causes: ConflictCause[] = ["odometer_too_low"];
  if (userFull(start)) causes.push("wrong_full_fill");
  if (capacityEntered) causes.push("tank_capacity_too_small");
  return causes;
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
  const start = ordered.length < 2 ? 0 : windowStart(ordered);
  const windowFillCount = ordered.length - start;
  const noRange = (ridingVariation: number | null = null): FuelEstimate => ({
    economyRange: null,
    stage: "none",
    windowFillCount,
    ridingVariation,
    effectiveTankCapacity,
    fullFills: chain.flatMap((c) => (c.fullFill ? [c.fullFill] : [])),
    conflicts: [],
  });

  if (ordered.length < 2) return noRange();
  const odometerSpan = ordered[ordered.length - 1]!.odometer - ordered[start]!.odometer;
  const volumeScale = effectiveTankCapacity ?? largestFill;
  if (!(odometerSpan > 0) || !(volumeScale > 0)) return noRange();
  const distanceScale = odometerSpan / (windowFillCount - 1);

  // The chain as it stands, in scaled units, with the Full Fills still in use.
  const currentChain = (): TankChain => {
    const fills = chain.map((c) => ({
      amount: c.fillUp.fuelAmount / volumeScale,
      full: c.fullFill?.used === true,
    }));
    const distances = ordered.map((f, i) =>
      i === 0 ? 0 : Math.max(0, f.odometer - ordered[i - 1]!.odometer) / distanceScale
    );
    let windowAmount = 0;
    let windowDistance = 0;
    for (let i = start + 1; i < fills.length; i++) {
      windowAmount += fills[i]!.amount;
      windowDistance += distances[i]!;
    }
    return {
      fills,
      distances,
      windowStart: start,
      windowAmount,
      windowDistance,
      capacity: effectiveTankCapacity === null ? null : effectiveTankCapacity / volumeScale,
      breaks: [],
    };
  };

  let tank = currentChain();
  // A history that doesn't fit first loses a guessed Full Fill, latest first.
  if (!fitsAtAll(tank)) {
    const guessed = chain.filter((c) => c.fullFill?.source === "guess").reverse();
    let fixed = false;
    for (const c of guessed) {
      c.fullFill!.used = false;
      if (fitsAtAll(currentChain())) {
        fixed = true;
        break;
      }
      c.fullFill!.used = true;
    }
    // Otherwise break the chain where it fails, reporting each break as a
    // Conflict; only when that can't explain it either, lose every guess.
    let broken = fixed ? currentChain() : breakChain(currentChain());
    if (!broken) {
      for (const c of guessed) c.fullFill!.used = false;
      broken = breakChain(currentChain());
    }
    if (!broken) return noRange();
    tank = broken;
  }
  const conflicts = conflictsOf(tank, ordered, chain, entered !== null);

  const fullFillTolerance = smallestFitting(
    FULL_FILL_TOLERANCE_FLOOR,
    FULL_FILL_TOLERANCE_CAP,
    (d) => typicalBurn(tank, d, RIDING_VARIATION_CAP) !== null
  );
  const ridingVariation = smallestFitting(
    RIDING_VARIATION_FLOOR,
    RIDING_VARIATION_CAP,
    (t) => typicalBurn(tank, fullFillTolerance, t) !== null
  );
  // The range allows every Interval the full Riding Variation cap. The
  // smallest τ that fits is only a lower bound on how much the rider really
  // varies, and solving at it would drop true histories from the range.
  const burn = typicalBurn(tank, fullFillTolerance, RIDING_VARIATION_CAP);

  const usedFullFills = chain.filter((c) => c.fullFill?.used).length;
  const anchored = effectiveTankCapacity !== null || usedFullFills >= 2;
  if (!burn || !anchored || !(burn.low > 0) || !Number.isFinite(burn.high)) {
    return { ...noRange(ridingVariation), conflicts };
  }

  // Typical burn per scaled distance → economy in the Vehicle's own units.
  const toEconomy = (b: number) => distanceScale / (b * volumeScale);
  const low = toEconomy(burn.high);
  const high = toEconomy(burn.low);
  const middle = (low + high) / 2;
  const halfWidth = (high - low) / 2;
  const economyRange: EconomyRange = { low, high, middle, halfWidth };
  const stage: EconomyStage = halfWidth > WIDE_HALF_WIDTH_SHARE * middle ? "wide" : "narrow";

  return { ...noRange(ridingVariation), economyRange, stage, conflicts };
}
