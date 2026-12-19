import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeVehicleAnalytics } from "../analytics.ts";
import type { FillUp, FuelEstimate, Vehicle } from "../types.ts";
import { MS_PER_DAY } from "../units.ts";
import {
  simulateRider,
  type SimulatedRider,
  type SimulatedRiderOptions,
} from "./helpers/simulated-rider.ts";

const SCOOTER: Vehicle = {
  id: "veh-scooter",
  name: "Jupiter",
  distanceUnit: "km",
  volumeUnit: "L",
  currency: "INR",
  defaultFuelVariant: "petrol_normal",
  tankCapacity: 5,
  accentColor: "#F59E0B",
  createdAt: "2026-10-01T08:00:00.000Z",
  updatedAt: "2026-10-01T08:00:00.000Z",
};

function fill(partial: Partial<FillUp> & Pick<FillUp, "id">): FillUp {
  return {
    vehicleId: SCOOTER.id,
    fuelAmount: 3,
    totalCost: 300,
    odometer: 1000,
    fuelVariant: "petrol_normal",
    loggedAt: "2026-11-01T10:00:00.000Z",
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-01T10:00:00.000Z",
    ...partial,
  };
}

function assertClose(actual: number | undefined, expected: number, tolerance = 1e-6) {
  assert.ok(actual !== undefined, `expected ${expected}, got undefined`);
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${expected} ± ${tolerance}, got ${actual}`
  );
}

const estimateOf = (vehicle: Vehicle, fills: FillUp[]): FuelEstimate =>
  computeVehicleAnalytics(vehicle, fills).fuelEstimate;

/** The worked example: full, 150 km over three days, then 3 L added. */
const WORKED_EXAMPLE = [
  fill({ id: "f1", fuelAmount: 4.2, totalCost: 432.26, fullFill: "full" }),
  fill({
    id: "f2",
    fuelAmount: 3,
    totalCost: 308.76,
    odometer: 1150,
    fullFill: "partial",
    loggedAt: "2026-11-04T10:00:00.000Z",
  }),
];

describe("Fuel Left: the worked example", () => {
  it("holds 3–5 L after the 3 L top-up, good for the volume times the Economy Range", () => {
    const estimate = estimateOf(SCOOTER, WORKED_EXAMPLE);
    const fuelLeft = estimate.fuelLeft;
    const range = estimate.economyRange!;

    // 3–5 L burned from a full tank, so 0–2 L were left before the 3 L.
    assert.ok(fuelLeft, "has Fuel Left");
    assert.equal(fuelLeft.afterFillUpId, "f2");
    assertClose(fuelLeft.volume.low, 3, 0.03);
    assertClose(fuelLeft.volume.high, 5);
    assertClose(fuelLeft.distance.low, fuelLeft.volume.low * range.low);
    assertClose(fuelLeft.distance.high, fuelLeft.volume.high * range.high);
    assertClose(fuelLeft.emptyAtOdometer.low, 1150 + fuelLeft.distance.low);
    assertClose(fuelLeft.emptyAtOdometer.high, 1150 + fuelLeft.distance.high);
    // No gauge, so no Reserve.
    assert.equal(fuelLeft.reserveAtOdometer, null);
  });

  it("dates the tank running dry from the average distance per day: 150 km in 3 days", () => {
    const fuelLeft = estimateOf(SCOOTER, WORKED_EXAMPLE).fuelLeft!;

    assertClose(fuelLeft.distancePerDay ?? undefined, 50);
    const loggedAt = Date.parse("2026-11-04T10:00:00.000Z");
    const days = (iso: string) => (Date.parse(iso) - loggedAt) / MS_PER_DAY;
    assert.ok(fuelLeft.emptyBetween, "has a date window");
    assertClose(days(fuelLeft.emptyBetween.earliest), fuelLeft.distance.low / 50, 1e-3);
    assertClose(days(fuelLeft.emptyBetween.latest), fuelLeft.distance.high / 50, 1e-3);
  });

  it("has no date window when every Fill-Up was logged at once", () => {
    const sameMoment = WORKED_EXAMPLE.map((f) => ({ ...f, loggedAt: "2026-11-04T10:00:00.000Z" }));

    const fuelLeft = estimateOf(SCOOTER, sameMoment).fuelLeft!;

    assert.equal(fuelLeft.distancePerDay, null);
    assert.equal(fuelLeft.emptyBetween, null);
  });
});

describe("Fuel Left: when there is none", () => {
  it("no Tank Capacity means no Fuel Left, even with an Economy Range from Full Fills", () => {
    const { tankCapacity: _capacity, ...noCapacity } = SCOOTER;
    const fills = [
      fill({ id: "f1", fuelAmount: 4.2, fullFill: "full" }),
      fill({ id: "f2", fuelAmount: 3.5, odometer: 1150, fullFill: "full", loggedAt: "2026-11-04T10:00:00.000Z" }),
      fill({ id: "f3", fuelAmount: 3.3, odometer: 1290, fullFill: "full", loggedAt: "2026-11-07T10:00:00.000Z" }),
    ];

    const estimate = estimateOf(noCapacity, fills);

    assert.notEqual(estimate.stage, "none");
    assert.equal(estimate.fuelLeft, null);
  });

  it("stage none means no Fuel Left", () => {
    const estimate = estimateOf(SCOOTER, [WORKED_EXAMPLE[0]!]);

    assert.equal(estimate.stage, "none");
    assert.equal(estimate.fuelLeft, null);
  });
});

describe("Fuel Left: right after a Full Fill", () => {
  it("is near the Tank Capacity", () => {
    const fills = [
      ...WORKED_EXAMPLE,
      fill({
        id: "f3",
        fuelAmount: 3.9,
        totalCost: 401.39,
        odometer: 1310,
        fullFill: "full",
        loggedAt: "2026-11-07T10:00:00.000Z",
      }),
    ];

    const fuelLeft = estimateOf(SCOOTER, fills).fuelLeft!;

    // Within the Full Fill's tolerance (at most 3% of the tank) of the brim.
    assert.ok(fuelLeft.volume.low >= 5 * 0.97 - 1e-9, `low ${fuelLeft.volume.low}`);
    assertClose(fuelLeft.volume.high, 5);
  });
});

/** Fuel Left after every fill, checking the true level after it always lies inside. */
function assertHoldsTheTrueLevel(rider: SimulatedRider) {
  const shown: { index: number; estimate: FuelEstimate }[] = [];
  rider.fillUps.forEach((f, i) => {
    const estimate = estimateOf(rider.vehicle, rider.fillUps.slice(0, i + 1));
    const fuelLeft = estimate.fuelLeft;
    if (estimate.stage === "none") {
      assert.equal(fuelLeft, null, `fill ${i}: stage none shows no Fuel Left`);
      return;
    }
    assert.ok(fuelLeft, `fill ${i} has Fuel Left`);
    assert.equal(fuelLeft.afterFillUpId, f.id);
    const truth = rider.levelsAfter[i]!;
    const slack = 1e-6 * (rider.vehicle.tankCapacity ?? 1);
    assert.ok(
      fuelLeft.volume.low - slack <= truth && truth <= fuelLeft.volume.high + slack,
      `fill ${i}: true level ${truth} outside ${fuelLeft.volume.low}–${fuelLeft.volume.high}`
    );
    assert.ok(fuelLeft.volume.low >= 0 && fuelLeft.volume.high <= estimate.effectiveTankCapacity! + slack);
    assert.ok(fuelLeft.distance.low <= fuelLeft.distance.high);
    shown.push({ index: i, estimate });
  });
  return shown;
}

const JUPITER_GAUGE = { barsOutBelow: [0, 1.4, 2.5, 3.6, 4.6], reserveBelow: 0.8 };

describe("Fuel Left: simulated riders", () => {
  const scenarios: [string, SimulatedRiderOptions][] = [
    [
      "a full-filler",
      {
        seed: 7,
        economy: 45,
        ridingVariation: 0.12,
        tankCapacity: 5.1,
        habit: { kind: "full", refillAt: [0.15, 0.35] },
        days: 60,
        kmPerDay: 30,
        fullFillRecord: "set",
        autoStopShortfall: 0.015,
      },
    ],
    [
      "a Jupiter partial-filler with no Anchors",
      {
        seed: 2,
        economy: 45,
        ridingVariation: 0.12,
        tankCapacity: 5.1,
        habit: { kind: "partial", rupees: [200], everyDays: [3, 4] },
        days: 90,
        kmPerDay: 15,
        fullFillRecord: "unknown",
      },
    ],
    [
      "a mixed filler whose Full Fills are guessed",
      {
        seed: 5,
        economy: 18,
        ridingVariation: 0.1,
        tankCapacity: 35,
        habit: { kind: "mixed", rupees: [500, 1000], everyDays: [5, 8], fullEvery: 3 },
        days: 120,
        kmPerDay: 20,
        fullFillRecord: "unknown",
      },
    ],
    [
      "a partial-filler reading the gauge every fill",
      {
        seed: 3,
        economy: 45,
        ridingVariation: 0.12,
        tankCapacity: 5.1,
        habit: { kind: "mixed", rupees: [100, 200], everyDays: [3, 4], fullEvery: 4 },
        days: 60,
        kmPerDay: 25,
        fullFillRecord: "unknown",
        gauge: JUPITER_GAUGE,
      },
    ],
    [
      "a gallons-and-miles full-filler",
      {
        seed: 9,
        economy: 14,
        ridingVariation: 0.1,
        tankCapacity: 45,
        habit: { kind: "full", refillAt: [0.1, 0.3] },
        days: 90,
        kmPerDay: 40,
        fullFillRecord: "set",
        autoStopShortfall: 0.2,
        distanceUnit: "mi",
        volumeUnit: "gal",
      },
    ],
  ];

  for (const [name, options] of scenarios) {
    it(`${name}: the true level after each fill lies within Fuel Left`, () => {
      const rider = simulateRider(options);
      if (options.gauge) rider.vehicle.gauge = { type: "bars", barCount: 5 };

      const shown = assertHoldsTheTrueLevel(rider);

      assert.ok(shown.length >= rider.fillUps.length / 2, `${shown.length} of ${rider.fillUps.length}`);
    });
  }

  it("with a Gauge Curve, Reserve comes before empty on the odometer", () => {
    const rider = simulateRider(scenarios[3]![1]);
    rider.vehicle.gauge = { type: "bars", barCount: 5 };

    const estimate = estimateOf(rider.vehicle, rider.fillUps);
    const fuelLeft = estimate.fuelLeft!;
    const range = estimate.economyRange!;
    const reserve = estimate.gaugeCurve!.reserveBelow;
    const lastOdometer = rider.fillUps.at(-1)!.odometer;

    assert.ok(fuelLeft.reserveAtOdometer, "has a Reserve odometer");
    const atReserve = (volume: number, reserveAt: number, economy: number) =>
      lastOdometer + Math.max(0, volume - reserveAt) * economy;
    assertClose(fuelLeft.reserveAtOdometer.low, atReserve(fuelLeft.volume.low, reserve.high, range.low), 1e-6);
    assertClose(fuelLeft.reserveAtOdometer.high, atReserve(fuelLeft.volume.high, reserve.low, range.high), 1e-6);
    assert.ok(fuelLeft.reserveAtOdometer.low <= fuelLeft.emptyAtOdometer.low);
    assert.ok(fuelLeft.reserveAtOdometer.high <= fuelLeft.emptyAtOdometer.high);
  });

  it("is quick enough to re-solve on every change: a year of daily-ish fills", () => {
    const rider = simulateRider({ ...scenarios[3]![1], days: 365 });
    rider.vehicle.gauge = { type: "bars", barCount: 5 };

    const started = performance.now();
    const estimate = estimateOf(rider.vehicle, rider.fillUps);
    const elapsed = performance.now() - started;

    assert.ok(estimate.fuelLeft);
    assert.ok(elapsed < 250, `${elapsed.toFixed(0)} ms for ${rider.fillUps.length} fills`);
  });
});
