import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compareToBenchmark, pumpUnitPrice } from "../index.ts";

describe("Pump Unit Price", () => {
  it("is what the Fill-Up cost per unit of fuel", () => {
    assert.equal(pumpUnitPrice({ totalCost: 3800, fuelAmount: 40 }), 95);
  });

  it("is unknown while there is no fuel to price", () => {
    assert.equal(pumpUnitPrice({ totalCost: 500, fuelAmount: 0 }), null);
  });

  it("is unknown when an amount is not a finite number", () => {
    assert.equal(pumpUnitPrice({ totalCost: Number.NaN, fuelAmount: 10 }), null);
    assert.equal(pumpUnitPrice({ totalCost: 500, fuelAmount: Number.POSITIVE_INFINITY }), null);
  });
});

describe("a Fill-Up against the Local Benchmark Price", () => {
  it("below it: how far under, to a tenth of a percent, and what was saved", () => {
    const { deltaPct, saved } = compareToBenchmark({ totalCost: 3800, fuelAmount: 40 }, 100);
    assert.equal(deltaPct, -5);
    assert.equal(saved, 200);
  });

  it("above it: how far over, and a negative saving", () => {
    const { deltaPct, saved } = compareToBenchmark({ totalCost: 1030, fuelAmount: 10 }, 100);
    assert.equal(deltaPct, 3);
    assert.equal(saved, -30);
  });

  it("counts a difference too small to print as none", () => {
    assert.equal(compareToBenchmark({ totalCost: 1000.4, fuelAmount: 10 }, 100).deltaPct, 0);
    assert.ok(Object.is(compareToBenchmark({ totalCost: 999.6, fuelAmount: 10 }, 100).deltaPct, 0), "0, not -0");
  });
});
