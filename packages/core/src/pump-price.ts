import type { FillUp } from "./types.ts";

type Paid = Pick<FillUp, "totalCost" | "fuelAmount">;

/** The Pump Unit Price: what a Fill-Up cost per unit of fuel. Null without fuel to price. */
export function pumpUnitPrice({ totalCost, fuelAmount }: Paid): number | null {
  if (!Number.isFinite(totalCost) || !Number.isFinite(fuelAmount)) return null;
  return fuelAmount > 0 ? totalCost / fuelAmount : null;
}

/** A Fill-Up against the Local Benchmark Price (both in the Vehicle's volume unit). */
export interface BenchmarkComparison {
  /** How far the Pump Unit Price is above it, to a tenth of a percent; negative when below. */
  deltaPct: number;
  /** What the Fill-Up saved against that price; negative when it cost more. */
  saved: number;
}

/** `fillUp` needs an amount of fuel above zero, and `benchmarkPrice` a price above zero. */
export function compareToBenchmark(fillUp: Paid, benchmarkPrice: number): BenchmarkComparison {
  const unitPrice = fillUp.totalCost / fillUp.fuelAmount;
  const tenths = Math.round(((unitPrice - benchmarkPrice) / benchmarkPrice) * 1000);
  return {
    // Adding 0 turns the -0 of a tiny saving into 0.
    deltaPct: tenths / 10 + 0,
    saved: (benchmarkPrice - unitPrice) * fillUp.fuelAmount,
  };
}
