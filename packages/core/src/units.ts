import type { DistanceUnit, FillUp, VolumeUnit } from "./types.ts";

export const LITERS_PER_GALLON = 3.785411784;
export const KM_PER_MILE = 1.609344;
export const MS_PER_HOUR = 3_600_000;
export const MS_PER_DAY = 86_400_000;

export function toLiters(amount: number, unit: VolumeUnit): number {
  return unit === "gal" ? amount * LITERS_PER_GALLON : amount;
}

export function fromLiters(liters: number, unit: VolumeUnit): number {
  return unit === "gal" ? liters / LITERS_PER_GALLON : liters;
}

export function toKilometers(distance: number, unit: DistanceUnit): number {
  return unit === "mi" ? distance * KM_PER_MILE : distance;
}

export function fromKilometers(km: number, unit: DistanceUnit): number {
  return unit === "mi" ? km / KM_PER_MILE : km;
}

export function convertDistance(
  distance: number,
  from: DistanceUnit,
  to: DistanceUnit
): number {
  return from === to ? distance : fromKilometers(toKilometers(distance, from), to);
}

export function convertVolume(amount: number, from: VolumeUnit, to: VolumeUnit): number {
  return from === to ? amount : fromLiters(toLiters(amount, from), to);
}

/** The distance and volume units a Vehicle's Fill-Ups are recorded in. */
export interface VehicleUnits {
  distanceUnit: DistanceUnit;
  volumeUnit: VolumeUnit;
}

export function unitsDiffer(a: VehicleUnits, b: VehicleUnits): boolean {
  return a.distanceUnit !== b.distanceUnit || a.volumeUnit !== b.volumeUnit;
}

/**
 * The same Fill-Up re-expressed in another Vehicle's units: odometer, fuel and
 * the per-unit Local Benchmark Price convert, the total cost stays. Fuel economy
 * and costs per distance then describe the same drive.
 */
export function convertFillUpUnits<T extends FillUp>(
  fillUp: T,
  from: VehicleUnits,
  to: VehicleUnits
): T {
  const converted: T = {
    ...fillUp,
    odometer: convertDistance(fillUp.odometer, from.distanceUnit, to.distanceUnit),
    fuelAmount: convertVolume(fillUp.fuelAmount, from.volumeUnit, to.volumeUnit),
  };
  if (typeof fillUp.localBenchmarkPrice === "number") {
    // A price per unit scales inversely to the amount: one gallon costs 3.785 litres' worth.
    converted.localBenchmarkPrice = convertVolume(
      fillUp.localBenchmarkPrice,
      to.volumeUnit,
      from.volumeUnit
    );
  }
  return converted;
}

export function convertPricePerLiter(
  pricePerLiter: number,
  targetVolumeUnit: VolumeUnit
): number {
  return targetVolumeUnit === "gal"
    ? pricePerLiter * LITERS_PER_GALLON
    : pricePerLiter;
}

export function computeEconomyMetrics(
  distanceDelta: number,
  fuelAmount: number,
  distanceUnit: DistanceUnit,
  volumeUnit: VolumeUnit
): {
  fuelEconomy: number | null;
  kmPerLiter: number | null;
  lPer100Km: number | null;
  mpg: number | null;
} {
  if (distanceDelta <= 0 || fuelAmount <= 0) {
    return { fuelEconomy: null, kmPerLiter: null, lPer100Km: null, mpg: null };
  }

  const km = toKilometers(distanceDelta, distanceUnit);
  const liters = toLiters(fuelAmount, volumeUnit);
  const miles = km / KM_PER_MILE;
  const gallons = liters / LITERS_PER_GALLON;

  const kmPerLiter = km / liters;
  const lPer100Km = (liters / km) * 100;
  const mpg = miles / gallons;

  const fuelEconomy =
    distanceUnit === "mi" && volumeUnit === "gal"
      ? mpg
      : distanceUnit === "km" && volumeUnit === "L"
        ? kmPerLiter
        : distanceDelta / fuelAmount;

  return { fuelEconomy, kmPerLiter, lPer100Km, mpg };
}

export function formatEconomyUnit(
  distanceUnit: DistanceUnit,
  volumeUnit: VolumeUnit
): string {
  if (distanceUnit === "mi" && volumeUnit === "gal") return "MPG";
  if (distanceUnit === "km" && volumeUnit === "L") return "km/L";
  return `${distanceUnit}/${volumeUnit}`;
}

export function formatElapsed(elapsedMs: number): string {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return "Just now";
  const totalMinutes = Math.floor(elapsedMs / 60_000);
  if (totalMinutes < 1) return "Just now";
  if (totalMinutes < 60) return `${totalMinutes}m`;

  const totalHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (totalHours < 24) {
    return minutes > 0 ? `${totalHours}h ${minutes}m` : `${totalHours}h`;
  }

  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days < 30) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }

  const months = Math.floor(days / 30);
  const remDays = days % 30;
  return remDays > 0 ? `${months}mo ${remDays}d` : `${months}mo`;
}

export function formatCurrency(
  amount: number,
  currency = "INR",
  decimals = 2
): string {
  const locale = currency.toUpperCase() === "INR" ? "en-IN" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(decimals)}`;
  }
}

export function formatCompactNumber(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return "0";
  if (Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(decimals)}M`;
  }
  if (Math.abs(value) >= 10_000) {
    return `${(value / 1_000).toFixed(decimals)}k`;
  }
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}
