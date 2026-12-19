import { guessFullFill } from "./full-fill.ts";
import { gaugeMarkCount } from "./gauge.ts";
import { limitBounds, parameterRange, type ParametricLimit } from "./parametric-limits.ts";
import type {
  EconomyRange,
  EconomyShift,
  EconomyStage,
  FillUp,
  FuelEstimate,
  FuelLeft,
  FullFillUse,
  GaugeCurve,
  GaugeReading,
  LevelSpan,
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
/**
 * Drift needs the current range wholly more than this share below the
 * previous window's; a rise, wholly more than this share above.
 */
export const DRIFT_SHARE = 0.1;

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
  /** The Gauge Readings in the solve (one per fill), or null when it leaves the gauge out. */
  gauge: TankGauge | null;
}

interface TankGauge {
  markCount: number;
  readings: readonly (GaugeReading | null)[];
}

/** Node of the room left after fill i; node 0 is the fixed zero. */
const roomAfter = (i: number) => i + 1;
/**
 * Gauge nodes follow the fills: the room above the level where k marks start
 * showing (k = 1..n), then the room above the Reserve threshold. Room is the
 * capacity less the level, so a higher level is less room.
 */
const markStartNode = (chain: TankChain, k: number) => chain.fills.length + k;
const reserveNode = (chain: TankChain) => chain.fills.length + chain.gauge!.markCount + 1;
const nodeCount = (chain: TankChain) =>
  chain.fills.length + 1 + (chain.gauge ? chain.gauge.markCount + 1 : 0);

/**
 * The Gauge Curve's limits: its boundaries in order between empty and full,
 * each within a bar-width of evenly spaced, and every Gauge Reading as an
 * Anchor on the level before its fill.
 */
function gaugeLimits(chain: TankChain): ParametricLimit[] {
  const { fills, capacity } = chain;
  const { markCount: n, readings } = chain.gauge!;
  const C = capacity!;
  const barWidth = C / n;
  const start = (k: number) => markStartNode(chain, k);
  const reserve = reserveNode(chain);
  const limits: ParametricLimit[] = [];
  const atMost = (from: number, to: number, constant: number) =>
    limits.push({ from, to, constant, slope: 0 });

  // 0 ≤ Reserve ≤ start(1) ≤ … ≤ start(n) ≤ C, as rooms C ≥ … ≥ 0.
  atMost(start(n), 0, 0);
  for (let k = 1; k < n; k++) atMost(start(k), start(k + 1), 0);
  atMost(reserve, start(1), 0);
  atMost(0, reserve, C);
  // Evenly, k marks start at (k − 1) bar-widths; each may stray one bar-width.
  for (let k = 1; k <= n; k++) {
    const lowest = Math.max(0, (k - 2) * barWidth);
    const highest = Math.min(C, k * barWidth);
    atMost(0, start(k), C - lowest);
    atMost(start(k), 0, highest - C);
  }
  // Reserve starts within a bar-width of empty.
  atMost(reserve, 0, barWidth - C);

  // The level before fill i is C − (room after it + amount).
  for (let i = 0; i < fills.length; i++) {
    const reading = readings[i];
    if (reading === null || reading === undefined) continue;
    const amount = fills[i]!.amount;
    const room = roomAfter(i);
    const levelAtLeast = (node: number) => atMost(node, room, -amount);
    const levelAtMost = (node: number) => atMost(room, node, amount);
    if (reading === "reserve") {
      levelAtMost(reserve);
    } else if (reading === 0) {
      levelAtLeast(reserve);
      levelAtMost(start(1));
    } else {
      levelAtLeast(start(reading));
      if (reading < n) levelAtMost(start(reading + 1));
    }
  }
  return limits;
}

function buildLimits(
  chain: TankChain,
  fullFillTolerance: number,
  ridingVariation: number
): ParametricLimit[] {
  const { fills, distances, capacity } = chain;
  const limits: ParametricLimit[] = [];

  // Tank order first, so a forward sweep settles a chain in one pass.
  for (let i = 0; i < fills.length; i++) {
    const { amount, full } = fills[i]!;
    // Never more than full.
    limits.push({ from: roomAfter(i), to: 0, constant: 0, slope: 0 });
    // Never less than empty before the fill, and near full after a Full Fill.
    let maxRoom = capacity === null ? Infinity : capacity - amount;
    if (full) maxRoom = Math.min(maxRoom, fullFillTolerance);
    if (Number.isFinite(maxRoom)) {
      limits.push({ from: 0, to: roomAfter(i), constant: maxRoom, slope: 0 });
    }

    if (i === 0) continue;
    const distance = distances[i]!;
    if (i > chain.windowStart) {
      // burned = amount + room_i − room_{i−1}, within ±τ of typical · distance.
      limits.push({
        from: roomAfter(i - 1),
        to: roomAfter(i),
        constant: -amount,
        slope: (1 + ridingVariation) * distance,
      });
      limits.push({
        from: roomAfter(i),
        to: roomAfter(i - 1),
        constant: amount,
        slope: -(1 - ridingVariation) * distance,
      });
    } else {
      // Outside the window an Interval only has to burn something.
      limits.push({ from: roomAfter(i), to: roomAfter(i - 1), constant: amount, slope: 0 });
    }
  }

  // The window's total burn is its typical rate times its distance.
  const first = roomAfter(chain.windowStart);
  const last = roomAfter(fills.length - 1);
  const { windowAmount, windowDistance } = chain;
  limits.push({ from: first, to: last, constant: -windowAmount, slope: windowDistance });
  limits.push({ from: last, to: first, constant: windowAmount, slope: -windowDistance });
  if (chain.gauge) limits.push(...gaugeLimits(chain));
  return limits;
}

/** The window's typical burn per distance for these δ and τ, or null when nothing fits. */
function typicalBurn(chain: TankChain, fullFillTolerance: number, ridingVariation: number) {
  return parameterRange(
    nodeCount(chain),
    buildLimits(chain, fullFillTolerance, ridingVariation),
    chain.windowAmount / chain.windowDistance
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

/**
 * The fuel-estimate section of a Vehicle's analytics (ADR 0004): every typical
 * Fuel Economy consistent with its Fill-Ups and Anchors over the window, as the
 * Economy Range. A pure function of the Vehicle and its Fill-Ups, re-solved
 * from scratch on every call; nothing is stored.
 */
export function computeFuelEstimate(
  vehicle: Vehicle,
  fillUps: readonly FillUp[],
  /** withDrift: false skips Drift and the rise, which re-solve the previous window. */
  { withDrift = true }: { withDrift?: boolean } = {}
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
    gaugeCurve: null,
    fuelLeft: null,
    drift: null,
    rise: null,
  });

  if (ordered.length < 2) return noRange();
  const odometerSpan = ordered[ordered.length - 1]!.odometer - ordered[start]!.odometer;
  const volumeScale = effectiveTankCapacity ?? largestFill;
  if (!(odometerSpan > 0) || !(volumeScale > 0)) return noRange();
  const distanceScale = odometerSpan / (windowFillCount - 1);

  // The gauge joins the solve only with a Tank Capacity to place its marks
  // in, and once there is a reading.
  const gaugeReadings = effectiveTankCapacity === null ? null : gaugeReadingsOf(vehicle, ordered);

  // The chain as it stands, in scaled units, with the Full Fills still in use.
  const currentChain = (gauge: TankGauge | null): TankChain => {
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
      gauge,
    };
  };
  const fitsAtAll = (c: TankChain) =>
    typicalBurn(c, FULL_FILL_TOLERANCE_CAP, RIDING_VARIATION_CAP) !== null;

  // A history that doesn't fit first loses a guessed Full Fill, latest first;
  // then, if its Gauge Readings are what won't fit, every reading. Singling
  // out the one wrong reading is the Conflict ticket's chain-breaking.
  const guessed = chain.filter((c) => c.fullFill?.source === "guess").reverse();
  const fitChain = (gauge: TankGauge | null): TankChain | null => {
    for (const c of guessed) c.fullFill!.used = true;
    if (fitsAtAll(currentChain(gauge))) return currentChain(gauge);
    for (const c of guessed) {
      c.fullFill!.used = false;
      if (fitsAtAll(currentChain(gauge))) return currentChain(gauge);
      c.fullFill!.used = true;
    }
    for (const c of guessed) c.fullFill!.used = false;
    return fitsAtAll(currentChain(gauge)) ? currentChain(gauge) : null;
  };
  // Breaking the chain at a Conflict comes with the Conflict ticket; until
  // then a history that still doesn't fit gets no range.
  const fitted = fitChain(gaugeReadings) ?? (gaugeReadings ? fitChain(null) : null);
  if (!fitted) return noRange();
  const tank = fitted;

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
    return noRange(ridingVariation);
  }

  // Typical burn per scaled distance → economy in the Vehicle's own units.
  const toEconomy = (b: number) => distanceScale / (b * volumeScale);
  const low = toEconomy(burn.high);
  const high = toEconomy(burn.low);
  const middle = (low + high) / 2;
  const halfWidth = (high - low) / 2;
  const economyRange: EconomyRange = { low, high, middle, halfWidth };
  const stage: EconomyStage = halfWidth > WIDE_HALF_WIDTH_SHARE * middle ? "wide" : "narrow";

  const gaugeCurve = tank.gauge
    ? learnedGaugeCurve(tank, fullFillTolerance, burn, volumeScale)
    : null;
  // Fuel Left needs a Tank Capacity: without one, nothing bounds the level from above.
  const volume = tank.capacity === null ? null : levelAfterLastFill(tank, fullFillTolerance, burn, volumeScale);
  const fuelLeft = volume && fuelLeftFrom(volume, economyRange, gaugeCurve, ordered.slice(start));
  const shifts = withDrift
    ? economyShifts(vehicle, ordered, start, economyRange)
    : null;
  return { ...noRange(ridingVariation), economyRange, stage, gaugeCurve, fuelLeft, ...shifts };
}

/** Golden-section steps when finding the most a bound on the level reaches across the typical burn. */
const LEVEL_SEARCH_STEPS = 40;

/**
 * The most a concave function reaches on [lo, hi], by golden-section search.
 * A shortest-path bound is a minimum of lines in p, so it is concave.
 */
function concaveMax(f: (p: number) => number, lo: number, hi: number): number {
  const ratio = (Math.sqrt(5) - 1) / 2;
  let a = lo;
  let b = hi;
  let c = b - ratio * (b - a);
  let d = a + ratio * (b - a);
  let fc = f(c);
  let fd = f(d);
  let best = Math.max(f(lo), f(hi), fc, fd);
  for (let step = 0; step < LEVEL_SEARCH_STEPS; step++) {
    if (fc < fd) {
      a = c;
      c = d;
      fc = fd;
      d = a + ratio * (b - a);
      fd = f(d);
      best = Math.max(best, fd);
    } else {
      b = d;
      d = c;
      fd = fc;
      c = b - ratio * (b - a);
      fc = f(c);
      best = Math.max(best, fc);
    }
  }
  return best;
}

/**
 * Every tank level just after the last fill that the history allows at any
 * typical burn in the Economy Range, in the Vehicle's volume unit.
 */
function levelAfterLastFill(
  tank: TankChain,
  fullFillTolerance: number,
  burn: { low: number; high: number },
  volumeScale: number
): LevelSpan {
  const C = tank.capacity!;
  const limits = buildLimits(tank, fullFillTolerance, RIDING_VARIATION_CAP);
  const nodes = nodeCount(tank);
  const room = roomAfter(tank.fills.length - 1);
  // Most room is the lowest level; the most x[0] − room is minus the least room.
  const mostRoom = concaveMax((p) => limitBounds(nodes, limits, p, 0, "from")[room]!, burn.low, burn.high);
  const leastRoomNegated = concaveMax((p) => limitBounds(nodes, limits, p, 0, "to")[room]!, burn.low, burn.high);
  return {
    low: Math.max(0, C - mostRoom) * volumeScale,
    high: Math.min(C, C + leastRoomNegated) * volumeScale,
  };
}

/** Shortest span of Fill-Ups that gives an average distance per day. */
const MIN_PACE_DAYS = 1;

/** Distance over days across these Fill-Ups (tank order); null when they span less than a day. */
function averageDistancePerDay(window: readonly FillUp[]): number | null {
  const times = window.map((f) => Date.parse(f.loggedAt));
  const days = (Math.max(...times) - Math.min(...times)) / MS_PER_DAY;
  const distance = window[window.length - 1]!.odometer - window[0]!.odometer;
  return days >= MIN_PACE_DAYS && distance > 0 ? distance / days : null;
}

/**
 * Fuel Left from the level after the last fill: the distance it lasts over
 * the Economy Range, the odometer for empty and (with a Gauge Curve) for
 * Reserve, and when the tank runs dry at the window's average distance per day.
 */
function fuelLeftFrom(
  volume: LevelSpan,
  economy: EconomyRange,
  gaugeCurve: GaugeCurve | null,
  window: readonly FillUp[]
): FuelLeft {
  const last = window[window.length - 1]!;
  const distance = { low: volume.low * economy.low, high: volume.high * economy.high };
  const reserve = gaugeCurve?.reserveBelow ?? null;
  const reserveAtOdometer = reserve && {
    low: last.odometer + Math.max(0, volume.low - reserve.high) * economy.low,
    high: last.odometer + Math.max(0, volume.high - reserve.low) * economy.high,
  };

  const distancePerDay = averageDistancePerDay(window);
  const lastAt = Date.parse(last.loggedAt);
  const after = (d: number) => new Date(lastAt + (d / distancePerDay!) * MS_PER_DAY).toISOString();

  return {
    afterFillUpId: last.id,
    volume,
    distance,
    emptyAtOdometer: { low: last.odometer + distance.low, high: last.odometer + distance.high },
    reserveAtOdometer,
    distancePerDay,
    emptyBetween:
      distancePerDay === null ? null : { earliest: after(distance.low), latest: after(distance.high) },
  };
}

/**
 * Drift or a rise: the current Economy Range set against the previous
 * window's, which is the estimate re-solved on the history up to the current
 * window's first Fill-Up (what Octane showed then), once that holds a whole
 * window's 8 Fill-Ups. Only a range wholly more than 10% away counts, so
 * overlapping ranges never alarm.
 */
function economyShifts(
  vehicle: Vehicle,
  ordered: readonly FillUp[],
  start: number,
  current: EconomyRange
): { drift: EconomyShift | null; rise: EconomyShift | null } | null {
  // The previous window must be a whole one: a few fills' worth of riding
  // differs from the next by chance alone.
  if (start + 1 < ECONOMY_WINDOW_MIN_FILLS) return null;
  const previous = computeFuelEstimate(vehicle, ordered.slice(0, start + 1), {
    withDrift: false,
  }).economyRange;
  if (!previous) return null;
  const shift: EconomyShift = {
    change: current.middle / previous.middle - 1,
    since: ordered[start]!.loggedAt,
    previousRange: previous,
  };
  if (current.high < (1 - DRIFT_SHARE) * previous.low) return { drift: shift, rise: null };
  if (current.low > (1 + DRIFT_SHARE) * previous.high) return { drift: null, rise: shift };
  return null;
}

/** The Vehicle's gauge with each Fill-Up's reading on it, or null without a gauge or a reading. */
function gaugeReadingsOf(vehicle: Vehicle, ordered: readonly FillUp[]): TankGauge | null {
  if (!vehicle.gauge) return null;
  const markCount = gaugeMarkCount(vehicle.gauge);
  if (!(Number.isInteger(markCount) && markCount > 0)) return null;
  const readings = ordered.map((f): GaugeReading | null => {
    const reading = f.gaugeReading ?? null;
    if (reading === "reserve") return reading;
    // A reading the gauge can't show (it was changed since) says nothing.
    return typeof reading === "number" && Number.isInteger(reading) && reading >= 0 && reading <= markCount
      ? reading
      : null;
  });
  return readings.some((r) => r !== null) ? { markCount, readings } : null;
}

/** Evenly spaced points across the typical-burn range at which the Gauge Curve's spans are read. */
const GAUGE_CURVE_SAMPLES = 9;

/**
 * Where each mark starts, and Reserve, as spans in the Vehicle's volume unit:
 * the union of what each sampled typical burn allows. A bound can peak
 * between samples, so a span may fall a little short of everything the whole
 * range allows; it never claims more than the history allows.
 */
function learnedGaugeCurve(
  tank: TankChain,
  fullFillTolerance: number,
  burn: { low: number; high: number },
  volumeScale: number
): GaugeCurve {
  const { markCount } = tank.gauge!;
  const C = tank.capacity!;
  const limits = buildLimits(tank, fullFillTolerance, RIDING_VARIATION_CAP);
  const nodes = nodeCount(tank);
  const spans = new Map<number, LevelSpan>();
  for (let s = 0; s < GAUGE_CURVE_SAMPLES; s++) {
    const p = burn.low + ((burn.high - burn.low) * s) / (GAUGE_CURVE_SAMPLES - 1);
    // Most room above a boundary is its lowest level, and the reverse.
    const mostRoom = limitBounds(nodes, limits, p, 0, "from");
    const leastRoom = limitBounds(nodes, limits, p, 0, "to");
    const read = (node: number) => {
      const low = Math.max(0, C - mostRoom[node]!) * volumeScale;
      const high = Math.min(C, C + leastRoom[node]!) * volumeScale;
      const seen = spans.get(node);
      spans.set(node, seen ? { low: Math.min(seen.low, low), high: Math.max(seen.high, high) } : { low, high });
    };
    for (let k = 1; k <= markCount; k++) read(markStartNode(tank, k));
    read(reserveNode(tank));
  }

  const markStartsAt = Array.from({ length: markCount }, (_, i) => spans.get(markStartNode(tank, i + 1))!);
  const middles = [...markStartsAt.map((s) => (s.low + s.high) / 2), C * volumeScale];
  return {
    markCount,
    markStartsAt,
    fuelPerMark: markStartsAt.map((_, i) => middles[i + 1]! - middles[i]!),
    reserveBelow: spans.get(reserveNode(tank))!,
  };
}
