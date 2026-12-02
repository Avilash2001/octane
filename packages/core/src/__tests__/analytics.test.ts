import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeFleetAnalytics,
  computeIntervals,
  computeVehicleAnalytics,
} from "../analytics.ts";
import type { FillUp, Vehicle } from "../types.ts";

const sampleVehicle: Vehicle = {
  id: "veh-1",
  name: "Civic Touring",
  distanceUnit: "km",
  volumeUnit: "L",
  currency: "USD",
  defaultFuelVariant: "regular_87",
  accentColor: "#F59E0B",
  createdAt: "2026-10-01T08:00:00.000Z",
  updatedAt: "2026-10-01T08:00:00.000Z",
};

const sampleFills: FillUp[] = [
  {
    id: "fill-1",
    vehicleId: "veh-1",
    fuelAmount: 40,
    totalCost: 36,
    odometer: 10000,
    fuelVariant: "regular_87",
    loggedAt: "2026-11-01T10:00:00.000Z",
    localBenchmarkPrice: 0.95,
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-01T10:00:00.000Z",
  },
  {
    id: "fill-2",
    vehicleId: "veh-1",
    fuelAmount: 40,
    totalCost: 38,
    odometer: 10600, // 600 km / 40 L = 15 km/L
    fuelVariant: "regular_87",
    loggedAt: "2026-11-08T10:00:00.000Z", // 7 days elapsed
    localBenchmarkPrice: 1.0,
    createdAt: "2026-11-08T10:00:00.000Z",
    updatedAt: "2026-11-08T10:00:00.000Z",
  },
  {
    id: "fill-3",
    vehicleId: "veh-1",
    fuelAmount: 35,
    totalCost: 35,
    odometer: 11160, // 560 km / 35 L = 16 km/L
    fuelVariant: "premium_91",
    loggedAt: "2026-11-18T10:00:00.000Z", // 10 days elapsed
    localBenchmarkPrice: 1.05,
    createdAt: "2026-11-18T10:00:00.000Z",
    updatedAt: "2026-11-18T10:00:00.000Z",
  },
];

describe("Octane analytics engine", () => {
  it("computes elapsed time, distance delta, fuel economy, and cost/day per interval", () => {
    const intervals = computeIntervals(sampleVehicle, sampleFills);
    assert.equal(intervals.length, 2);

    const first = intervals[0]!;
    assert.equal(first.elapsedDays, 7);
    assert.equal(first.distanceDelta, 600);
    assert.equal(first.fuelEconomy, 15);
    assert.equal(first.pricePerUnit, 0.95);
    assert.ok(Math.abs((first.costPerDay ?? 0) - 38 / 7) < 0.001);

    const second = intervals[1]!;
    assert.equal(second.elapsedDays, 10);
    assert.equal(second.distanceDelta, 560);
    assert.equal(second.fuelEconomy, 16);
  });

  it("aggregates vehicle analytics and local price savings", () => {
    const now = new Date("2026-11-20T10:00:00.000Z");
    const va = computeVehicleAnalytics(sampleVehicle, sampleFills, now);

    assert.equal(va.fillUpCount, 3);
    assert.equal(va.totalFuelAdded, 115);
    assert.equal(va.totalSpent, 109);
    assert.equal(va.totalDistanceTracked, 1160);
    assert.equal(va.averageFuelEconomy, 15.5);
    assert.equal(va.bestFuelEconomy, 16);
    assert.equal(va.averageDaysBetweenFills, 8.5);
    assert.equal(va.timeSinceLastFillMs, 2 * 86_400_000);
    assert.equal(va.variantBreakdown.length, 2);

    // Market spend: 40*0.95 + 40*1.00 + 35*1.05 = 38 + 40 + 36.75 = 114.75
    // User spend: 109 => net savings = 5.75
    assert.ok(va.localPriceInsight);
    assert.ok(Math.abs(va.localPriceInsight.netSavings - 5.75) < 0.001);
  });

  it("ignores soft-deleted records and generates fleet insights", () => {
    const deletedFill: FillUp = {
      ...sampleFills[2]!,
      id: "fill-deleted",
      deletedAt: "2026-11-19T00:00:00.000Z",
    };
    const fleet = computeFleetAnalytics({
      vehicles: [sampleVehicle],
      fillUps: [...sampleFills, deletedFill],
      activeVehicleId: "veh-1",
      now: new Date("2026-11-20T10:00:00.000Z"),
    });

    assert.equal(fleet.totalVehicles, 1);
    assert.equal(fleet.totalFillUps, 3);
    assert.ok(fleet.insights.length >= 2);
  });
});
