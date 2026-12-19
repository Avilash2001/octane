import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeVehicleAnalytics } from "../analytics.ts";
import type { FillUp, Vehicle } from "../types.ts";
import { convertDistance, convertFillUpUnits, convertVolume } from "../units.ts";

const metricVehicle: Vehicle = {
  id: "veh-1",
  name: "Daily Creta",
  distanceUnit: "km",
  volumeUnit: "L",
  currency: "INR",
  defaultFuelVariant: "petrol_normal",
  accentColor: "#DFC07C",
  createdAt: "2026-10-01T08:00:00.000Z",
  updatedAt: "2026-10-01T08:00:00.000Z",
};

const metricFills: FillUp[] = [
  {
    id: "fill-1",
    vehicleId: "veh-1",
    fuelAmount: 40,
    totalCost: 4000,
    odometer: 10000,
    fuelVariant: "petrol_normal",
    loggedAt: "2026-11-01T10:00:00.000Z",
    localBenchmarkPrice: 102,
    fullFill: "full",
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-01T10:00:00.000Z",
  },
  {
    id: "fill-2",
    vehicleId: "veh-1",
    fuelAmount: 35,
    totalCost: 3640,
    odometer: 10455,
    fuelVariant: "petrol_normal",
    loggedAt: "2026-11-09T10:00:00.000Z",
    localBenchmarkPrice: 103,
    fullFill: "full",
    createdAt: "2026-11-09T10:00:00.000Z",
    updatedAt: "2026-11-09T10:00:00.000Z",
  },
];

const METRIC = { distanceUnit: "km", volumeUnit: "L" } as const;
const IMPERIAL = { distanceUnit: "mi", volumeUnit: "gal" } as const;

function close(actual: number | null | undefined, expected: number | null | undefined) {
  assert.ok(typeof actual === "number" && typeof expected === "number");
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≉ ${expected}`);
}

describe("unit conversion", () => {
  it("converts distance and volume both ways", () => {
    close(convertDistance(1.609344, "km", "mi"), 1);
    close(convertDistance(1, "mi", "km"), 1.609344);
    close(convertVolume(3.785411784, "L", "gal"), 1);
    close(convertVolume(1, "gal", "L"), 3.785411784);
    assert.equal(convertDistance(42, "km", "km"), 42);
    assert.equal(convertVolume(42, "gal", "gal"), 42);
  });

  it("re-expresses a Fill-Up in new units, keeping what it cost", () => {
    const converted = convertFillUpUnits(metricFills[0]!, METRIC, IMPERIAL);

    close(converted.odometer, 10000 / 1.609344);
    close(converted.fuelAmount, 40 / 3.785411784);
    // Price per gallon is price per litre times litres per gallon.
    close(converted.localBenchmarkPrice, 102 * 3.785411784);
    assert.equal(converted.totalCost, 4000);
    assert.equal(converted.id, "fill-1");
  });

  it("leaves a Fill-Up with no Local Benchmark Price without one", () => {
    const { localBenchmarkPrice: _omitted, ...withoutBenchmark } = metricFills[0]!;
    const converted = convertFillUpUnits<FillUp>(withoutBenchmark, METRIC, IMPERIAL);
    assert.equal(converted.localBenchmarkPrice, undefined);
  });

  it("keeps a Vehicle's analytics true once its Fill-Ups are converted", () => {
    const before = computeVehicleAnalytics(metricVehicle, metricFills);
    const imperialVehicle: Vehicle = { ...metricVehicle, ...IMPERIAL };
    const after = computeVehicleAnalytics(
      imperialVehicle,
      metricFills.map((f) => convertFillUpUnits(f, METRIC, IMPERIAL))
    );

    // The same drive in MPG: each end of the Economy Range re-expressed.
    const toMpg = 3.785411784 / 1.609344;
    close(after.fuelEstimate.economyRange?.low, before.fuelEstimate.economyRange!.low * toMpg);
    close(after.fuelEstimate.economyRange?.high, before.fuelEstimate.economyRange!.high * toMpg);
    close(after.totalSpent, before.totalSpent);
    close(after.totalDistanceTracked, 455 / 1.609344);
    close(after.averageCostPerDistance, before.averageCostPerDistance! * 1.609344);
    close(after.averageCostPerDay, before.averageCostPerDay);
  });
});
