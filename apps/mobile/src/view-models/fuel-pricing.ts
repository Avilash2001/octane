/**
 * Shared pump pricing helpers for Fill-Up view-models. Pure, so it runs under
 * `node --test`.
 */
import type { LocalFuelPriceQuote, VolumeUnit } from "@octane/core";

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
