/**
 * The simulated rider: a deterministic Fill-Up history generated from a known
 * truth (typical Fuel Economy, Riding Variation, Tank Capacity, an uneven
 * Gauge Curve and a fill habit), for scenario tests through
 * `computeVehicleAnalytics`. Same options, same history.
 *
 * Faults (a fill not logged, a mistyped odometer) can be injected by editing
 * the returned `fillUps`: `truth` keeps describing what really happened.
 */
import type { DistanceUnit, FillUp, FullFill, Vehicle, VolumeUnit } from "../../types.ts";
import { KM_PER_MILE, LITERS_PER_GALLON, MS_PER_DAY } from "../../units.ts";

export type FillHabit =
  /** Rides until the tank is down to `refillAt` (shares of capacity), then fills to full. */
  | { kind: "full"; refillAt: readonly [number, number] }
  /** Buys one of `rupees` every `everyDays` days, never to full. */
  | { kind: "partial"; rupees: readonly number[]; everyDays: readonly [number, number] }
  /** Like partial, but fills to full on every `fullEvery`-th Fill-Up. */
  | { kind: "mixed"; rupees: readonly number[]; everyDays: readonly [number, number]; fullEvery: number };

export interface SimulatedRiderOptions {
  seed: number;
  /** Typical Fuel Economy, km/L. */
  economy: number;
  /**
   * A lasting change in typical economy: from day `fromDay` on, the rider
   * gets `economy × factor` (0.85 for a 15% fall, as a worn chain might cause).
   */
  economyChange?: { fromDay: number; factor: number };
  /** Each Interval's economy strays up to this share either side of typical. */
  ridingVariation: number;
  /** The real tank, in litres. */
  tankCapacity: number;
  /** What the rider entered, in litres; null for none. Defaults to the real tank. */
  enteredTankCapacity?: number | null;
  habit: FillHabit;
  /** How long to ride, in days. */
  days: number;
  kmPerDay: number;
  /** "set": the rider marks each Fill-Up full or partial. "unknown": logged before Octane asked. */
  fullFillRecord: "set" | "unknown";
  /** Litres an auto-stop may fall short of the brim, at most. Default 0. */
  autoStopShortfall?: number;
  /**
   * The Gauge Curve: litres at which each bar goes out, lowest first (an
   * uneven gauge has uneven gaps), and Reserve below `reserveBelow`. When
   * given, every Fill-Up records the Gauge Reading before fuelling.
   */
  gauge?: { barsOutBelow: number[]; reserveBelow: number };
  pricePerLitre?: number;
  /** Units the Vehicle records in; the simulation runs in km and litres. */
  distanceUnit?: DistanceUnit;
  volumeUnit?: VolumeUnit;
  start?: string;
}

export interface SimulatedRider {
  vehicle: Vehicle;
  fillUps: FillUp[];
  /**
   * The true typical economy, in the Vehicle's unit, for the history up to and
   * including fill `index`: distance over fuel really burned across the
   * Economy Range window (the last 90 days, or 8 Fill-Ups if more).
   */
  typicalEconomyAt(index: number): number | null;
  /** True level just after each fill, in the Vehicle's volume unit. */
  levelsAfter: number[];
}

/** mulberry32: a small seeded PRNG, so every run is the same. */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round2 = (v: number) => Math.round(v * 100) / 100;
/** A pump shows what it pumped, so a fill to the brim never shows more than fits. */
const floor2 = (v: number) => Math.floor(v * 100 + 1e-9) / 100;

export function simulateRider(options: SimulatedRiderOptions): SimulatedRider {
  const rand = random(options.seed);
  const between = (lo: number, hi: number) => lo + (hi - lo) * rand();
  const price = options.pricePerLitre ?? 102.92;
  const capacity = options.tankCapacity;
  const shortfall = options.autoStopShortfall ?? 0;
  const startMs = Date.parse(options.start ?? "2026-06-01T08:00:00.000Z");
  const distanceUnit = options.distanceUnit ?? "km";
  const volumeUnit = options.volumeUnit ?? "L";
  const toVolume = (l: number) => (volumeUnit === "gal" ? l / LITERS_PER_GALLON : l);
  const toDistance = (km: number) => (distanceUnit === "mi" ? km / KM_PER_MILE : km);

  interface TrueFill {
    atMs: number;
    odometerKm: number;
    litres: number;
    cost: number;
    full: boolean;
    levelBefore: number;
    burnedSinceLast: number;
  }
  const fills: TrueFill[] = [];

  let level = capacity * between(0.15, 0.4);
  let odometer = 12000;
  let atMs = startMs;
  let burnedSinceLast = 0;
  const endMs = startMs + options.days * MS_PER_DAY;

  const typicalNow = () => {
    const change = options.economyChange;
    return change && atMs >= startMs + change.fromDay * MS_PER_DAY
      ? options.economy * change.factor
      : options.economy;
  };

  const ride = (km: number) => {
    const intervalEconomy =
      typicalNow() * (1 + between(-options.ridingVariation, options.ridingVariation));
    const distance = Math.max(1, Math.floor(Math.min(km, (level - 0.05) * intervalEconomy)));
    const burned = distance / intervalEconomy;
    level -= burned;
    burnedSinceLast += burned;
    odometer += distance;
    atMs += (distance / options.kmPerDay) * MS_PER_DAY;
  };

  const fillTo = (full: boolean, rupees: number) => {
    const levelBefore = level;
    let litres: number;
    let cost: number;
    if (full) {
      litres = floor2(capacity - levelBefore - between(0, shortfall));
      cost = round2(litres * price);
    } else {
      litres = round2(rupees / price);
      cost = rupees;
    }
    level += litres;
    fills.push({ atMs, odometerKm: odometer, litres, cost, full, levelBefore, burnedSinceLast });
    burnedSinceLast = 0;
  };

  const habit = options.habit;
  let fillNumber = 0;
  fillTo(habit.kind === "full", 0);
  if (habit.kind !== "full" && fills[0]!.litres === 0) fills.pop();
  while (atMs < endMs) {
    fillNumber++;
    if (habit.kind === "full") {
      const target = capacity * between(habit.refillAt[0], habit.refillAt[1]);
      ride(Math.max(1, (level - target) * typicalNow()));
      fillTo(true, 0);
      continue;
    }
    const days = between(habit.everyDays[0], habit.everyDays[1]);
    ride(days * options.kmPerDay * between(0.8, 1.2));
    const full = habit.kind === "mixed" && fillNumber % habit.fullEvery === 0;
    const room = capacity - level - 0.1;
    const affordable = habit.rupees.filter((r) => r / price <= room);
    if (!full && affordable.length === 0) continue; // tank too full to buy any: ride on
    const rupees = full ? 0 : affordable[Math.floor(rand() * affordable.length)]!;
    fillTo(full, rupees);
  }

  const vehicle: Vehicle = {
    id: `sim-${options.seed}`,
    name: "Simulated rider",
    distanceUnit,
    volumeUnit,
    currency: "INR",
    defaultFuelVariant: "petrol_normal",
    accentColor: "#F59E0B",
    createdAt: new Date(startMs).toISOString(),
    updatedAt: new Date(startMs).toISOString(),
  };
  const entered =
    options.enteredTankCapacity === undefined ? capacity : options.enteredTankCapacity;
  if (entered !== null) vehicle.tankCapacity = toVolume(entered);

  const gaugeReading = (litres: number) => {
    const gauge = options.gauge!;
    if (litres < gauge.reserveBelow) return "reserve" as const;
    return gauge.barsOutBelow.filter((b) => litres >= b).length;
  };

  const fillUps: FillUp[] = fills.map((f, i) => {
    const at = new Date(f.atMs).toISOString();
    const fullFill: FullFill | null =
      options.fullFillRecord === "set" ? (f.full ? "full" : "partial") : null;
    return {
      id: `sim-fill-${String(i).padStart(3, "0")}`,
      vehicleId: vehicle.id,
      fuelAmount: toVolume(f.litres),
      totalCost: f.cost,
      odometer: toDistance(f.odometerKm),
      fuelVariant: "petrol_normal",
      loggedAt: at,
      fullFill,
      gaugeReading: options.gauge ? gaugeReading(f.levelBefore) : null,
      createdAt: at,
      updatedAt: at,
    };
  });

  const typicalEconomyAt = (index: number): number | null => {
    if (index < 1) return null;
    const latest = fills[index]!.atMs;
    const inWindow = fills
      .slice(0, index + 1)
      .filter((f) => f.atMs >= latest - 90 * MS_PER_DAY).length;
    const size = Math.min(index + 1, Math.max(inWindow, 8));
    let km = 0;
    let litres = 0;
    for (let i = index + 2 - size; i <= index; i++) {
      km += fills[i]!.odometerKm - fills[i - 1]!.odometerKm;
      litres += fills[i]!.burnedSinceLast;
    }
    return toDistance(km) / toVolume(litres);
  };

  return {
    vehicle,
    fillUps,
    typicalEconomyAt,
    levelsAfter: fills.map((f) => toVolume(f.levelBefore + f.litres)),
  };
}
