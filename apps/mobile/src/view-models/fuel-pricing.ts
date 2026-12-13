/**
 * Shared pump pricing helpers for Fill-Up view-models. Pure, so it runs under
 * `node --test`.
 */
import {
  formatCurrency,
  type LocalFuelPriceQuote,
  type Vehicle,
  type VolumeUnit,
} from "@octane/core";

/** Pump Unit Price: what the driver paid per unit of fuel, or null when undefined. */
export function pumpUnitPrice(totalCost: number, fuelAmount: number): number | null {
  if (!Number.isFinite(totalCost) || !Number.isFinite(fuelAmount)) return null;
  return fuelAmount > 0 ? totalCost / fuelAmount : null;
}

/**
 * Quotes are cached per Fuel Variant and their `pricePerDisplayUnit` follows
 * whichever Vehicle refreshed them, so price explicitly in this volume unit.
 */
export function benchmarkPriceFor(
  volumeUnit: VolumeUnit,
  quote: LocalFuelPriceQuote
): number {
  return volumeUnit === "gal" ? quote.pricePerGallon : quote.pricePerLiter;
}

/**
 * The Local Benchmark Price a Vehicle's Pump Unit Price can be compared with:
 * in its volume unit, and null when the quote is in another currency.
 */
export function comparableBenchmarkPrice(
  vehicle: Pick<Vehicle, "volumeUnit" | "currency">,
  quote: LocalFuelPriceQuote | undefined
): number | null {
  if (!quote || quote.currency.toUpperCase() !== vehicle.currency.toUpperCase()) {
    return null;
  }
  const price = benchmarkPriceFor(vehicle.volumeUnit, quote);
  return price > 0 ? price : null;
}

/** Per-unit price label, e.g. "₹95.00/L". */
export function formatUnitPrice(
  price: number,
  currency: string,
  volumeUnit: VolumeUnit
): string {
  return `${formatCurrency(price, currency)}/${volumeUnit}`;
}
