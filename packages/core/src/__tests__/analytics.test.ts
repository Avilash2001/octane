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
  name: "Daily Creta",
  distanceUnit: "km",
  volumeUnit: "L",
  currency: "INR",
  defaultFuelVariant: "petrol_normal",
  accentColor: "#F59E0B",
  createdAt: "2026-10-01T08:00:00.000Z",
  updatedAt: "2026-10-01T08:00:00.000Z",
};

const sampleFills: FillUp[] = [
  {
    id: "fill-1",
    vehicleId: "veh-1",
    fuelAmount: 40,
    totalCost: 4000,
    odometer: 10000,
    fuelVariant: "petrol_normal",
    loggedAt: "2026-11-01T10:00:00.000Z",
    localBenchmarkPrice: 103,
    fullFill: "full",
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-01T10:00:00.000Z",
  },
  {
    id: "fill-2",
    vehicleId: "veh-1",
    fuelAmount: 40,
    totalCost: 4080,
    odometer: 10600, // 600 km / 40 L = 15 km/L
    fuelVariant: "petrol_normal",
    loggedAt: "2026-11-08T10:00:00.000Z", // 7 days elapsed
    localBenchmarkPrice: 103,
    fullFill: "full",
    createdAt: "2026-11-08T10:00:00.000Z",
    updatedAt: "2026-11-08T10:00:00.000Z",
  },
  {
    id: "fill-3",
    vehicleId: "veh-1",
    fuelAmount: 35,
    totalCost: 3780,
    odometer: 11160, // 560 km / 35 L = 16 km/L
    fuelVariant: "petrol_xp95",
    loggedAt: "2026-11-18T10:00:00.000Z", // 10 days elapsed
    localBenchmarkPrice: 110,
    fullFill: "full",
    createdAt: "2026-11-18T10:00:00.000Z",
    updatedAt: "2026-11-18T10:00:00.000Z",
  },
];

/** A 5 L scooter: the ADR 0004 worked example's Vehicle. */
const SCOOTER: Vehicle = {
  ...sampleVehicle,
  id: "veh-scooter",
  name: "Jupiter",
  tankCapacity: 5,
};

/** The worked example: full with 4.2 L, 150 km ridden, then 3 L added: 30–50 km/L. */
const workedExample: FillUp[] = [
  {
    ...sampleFills[0]!,
    id: "f1",
    vehicleId: SCOOTER.id,
    fuelAmount: 4.2,
    totalCost: 432.26,
    odometer: 1000,
    fullFill: "full",
  },
  {
    ...sampleFills[1]!,
    id: "f2",
    vehicleId: SCOOTER.id,
    fuelAmount: 3,
    totalCost: 308.76,
    odometer: 1150,
    fullFill: "partial",
  },
];

function assertClose(actual: number | null | undefined, expected: number, tolerance = 1e-6) {
  assert.ok(typeof actual === "number", `expected ${expected}, got ${actual}`);
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${expected} ± ${tolerance}, got ${actual}`
  );
}

describe("Octane analytics engine (India defaults)", () => {
  it("computes elapsed time, distance delta, fuel economy, and cost/day per interval", () => {
    const intervals = computeIntervals(sampleVehicle, sampleFills);
    assert.equal(intervals.length, 2);

    const first = intervals[0]!;
    assert.equal(first.elapsedDays, 7);
    assert.equal(first.distanceDelta, 600);
    assert.equal(first.fuelEconomy, 15);
    assert.equal(first.pricePerUnit, 102);
    assert.ok(Math.abs((first.costPerDay ?? 0) - 4080 / 7) < 0.01);

    const second = intervals[1]!;
    assert.equal(second.elapsedDays, 10);
    assert.equal(second.distanceDelta, 560);
    assert.equal(second.fuelEconomy, 16);
  });

  it("aggregates vehicle analytics and INR local price savings", () => {
    const now = new Date("2026-11-20T10:00:00.000Z");
    const va = computeVehicleAnalytics(sampleVehicle, sampleFills, now);

    assert.equal(va.fillUpCount, 3);
    assert.equal(va.totalFuelAdded, 115);
    assert.equal(va.totalSpent, 11860);
    assert.equal(va.totalDistanceTracked, 1160);
    assert.equal(va.averageDaysBetweenFills, 8.5);
    assert.equal(va.timeSinceLastFillMs, 2 * 86_400_000);
    assert.deepEqual(
      va.variantBreakdown.map((v) => [v.variant, v.fillCount, v.totalFuel]),
      [
        ["petrol_normal", 2, 80],
        ["petrol_xp95", 1, 35],
      ]
    );

    // Market spend: 40*103 + 40*103 + 35*110 = 4120 + 4120 + 3850 = 12090
    // User spend: 11860 => net savings = 230
    assert.ok(va.localPriceInsight);
    assert.ok(Math.abs(va.localPriceInsight.netSavings - 230) < 0.01);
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

describe("Interval economy: only between two Full Fills", () => {
  it("is null when either end is a partial fill, keeping the distance", () => {
    const fills = sampleFills.map((f) =>
      f.id === "fill-2" ? { ...f, fullFill: "partial" as const } : f
    );
    const intervals = computeVehicleAnalytics(sampleVehicle, fills).intervals;

    // fill-1 → fill-2 ends partial; fill-2 → fill-3 starts partial.
    assert.deepEqual(
      intervals.map((iv) => [iv.fillUpId, iv.distanceDelta, iv.fuelEconomy]),
      [
        ["fill-2", 600, null],
        ["fill-3", 560, null],
      ]
    );
    for (const iv of intervals) {
      assert.equal(iv.kmPerLiter, null);
      assert.equal(iv.lPer100Km, null);
      assert.equal(iv.mpg, null);
      assert.equal(iv.costPerDistance, null);
    }
  });

  it("is null when a Full Fill is unknown and its amounts look partial", () => {
    // Round ₹4,000 and ₹4,080 read as asked-for amounts, so they are guessed partial.
    const unknown = sampleFills.map(({ fullFill: _unset, ...f }) => f);
    const intervals = computeIntervals(sampleVehicle, unknown);
    assert.deepEqual(
      intervals.map((iv) => iv.fuelEconomy),
      [null, null]
    );
  });

  it("counts a guessed Full Fill the history keeps", () => {
    // Odd pump auto-stop amounts read as full; unknown, so they're guessed.
    const fills = sampleFills.map(({ fullFill: _unset, ...f }, i) => ({
      ...f,
      fuelAmount: [40.12, 40.27, 35.04][i]!,
      totalCost: [4012.37, 4091.53, 3787.21][i]!,
    }));
    const intervals = computeVehicleAnalytics(sampleVehicle, fills).intervals;
    assertClose(intervals[0]!.fuelEconomy, 600 / 40.27);
    assertClose(intervals[1]!.fuelEconomy, 560 / 35.04);
    assertClose(intervals[0]!.costPerDistance, 4091.53 / 600);
  });
});

describe("Average economy and cost per distance come from the Economy Range", () => {
  it("cost per km is the window's average price over the range's middle", () => {
    const va = computeVehicleAnalytics(SCOOTER, workedExample);
    const range = va.fuelEstimate.economyRange;
    assert.ok(range);

    // ₹741.02 for 7.2 L across the window: ₹102.92/L.
    const windowPrice = (432.26 + 308.76) / 7.2;
    assertClose(va.averageCostPerDistance, windowPrice / range.middle);
    // ...spanning the price over each end of the range: ~₹2.04–3.43 per km.
    assertClose(va.costPerDistanceRange?.low, windowPrice / range.high);
    assertClose(va.costPerDistanceRange?.high, windowPrice / 30);
  });

  it("has no cost per km while there is no Economy Range", () => {
    const va = computeVehicleAnalytics(sampleVehicle, [sampleFills[0]!]);
    assert.equal(va.fuelEstimate.stage, "none");
    assert.equal(va.averageCostPerDistance, null);
    assert.equal(va.costPerDistanceRange, null);
  });

  it("keeps no economy figures outside the fuel estimate", () => {
    const va = computeVehicleAnalytics(sampleVehicle, sampleFills);
    for (const removed of [
      "averageFuelEconomy",
      "recentFuelEconomy",
      "economyTrendPct",
      "bestFuelEconomy",
    ]) {
      assert.equal(removed in va, false, `${removed} should be gone`);
    }
    for (const variant of va.variantBreakdown) {
      assert.equal("avgEconomy" in variant, false);
    }
  });
});

describe("Fleet insight cards use the Economy Range", () => {
  const cardsFor = (vehicle: Vehicle, fillUps: FillUp[]) =>
    computeFleetAnalytics({
      vehicles: [vehicle],
      fillUps,
      activeVehicleId: vehicle.id,
      now: new Date("2026-11-20T10:00:00.000Z"),
    }).insights;
  const economyCard = (vehicle: Vehicle, fillUps: FillUp[]) =>
    cardsFor(vehicle, fillUps).find((c) => c.id === "economy-range");

  it("a narrow range reads as a middle ± spread", () => {
    // Three Full Fills into a 50 L tank: 1,160 km on 75 L, give or take the
    // 0.25 L auto-stop tolerance at each end: 1160/75.25–1160/74.75, 15.42–15.52.
    const creta = { ...sampleVehicle, tankCapacity: 50 };
    const card = economyCard(creta, sampleFills);
    assert.deepEqual(card && { ...card }, {
      id: "economy-range",
      title: "Fuel Economy",
      metric: "15 km/L ± 0.1",
      detail: "Typical across your last 3 fills on Daily Creta.",
      tone: "positive",
      category: "efficiency",
    });
  });

  it("a wide range reads as low–high, still learning", () => {
    const card = economyCard(SCOOTER, workedExample);
    assert.equal(card?.metric, "30–50 km/L");
    assert.equal(
      card?.detail,
      "Learning · 2 fills on Jupiter. A Full Fill or a gauge reading narrows it."
    );
    assert.equal(card?.tone, "neutral");
  });

  it("with no range, shows the Model Profile's claimed economy greyed as a claim", () => {
    const jupiter = { ...SCOOTER, makeModel: "TVS Jupiter 125" };
    const card = economyCard(jupiter, [workedExample[0]!]);
    assert.equal(card?.metric, "~50 km/L");
    assert.equal(card?.detail, "Claimed for this model. Log Fill-Ups on Jupiter to learn its own.");
    assert.equal(card?.tone, "neutral");
  });

  it("with no range and no Model Profile, shows no economy card", () => {
    assert.equal(economyCard(SCOOTER, [workedExample[0]!]), undefined);
  });

  it("drops the Efficiency trend and Top Fuel Variant cards", () => {
    // Two Fuel Variants and enough Full Fills for the old trend card to fire.
    const later = sampleFills.map((f, i) => ({
      ...f,
      id: `later-${i}`,
      odometer: f.odometer + 2000,
      loggedAt: f.loggedAt.replace("2026-11", "2026-12"),
    }));
    const ids = cardsFor({ ...sampleVehicle, tankCapacity: 50 }, [...sampleFills, ...later]).map(
      (c) => c.id
    );
    assert.ok(ids.includes("economy-range"));
    for (const removed of ["economy-trend", "economy-baseline", "variant-winner"]) {
      assert.equal(ids.includes(removed), false, `${removed} should be gone`);
    }
  });
});

describe("Economy Range wording", () => {
  it("never prints a narrow range as ± 0.0", () => {
    // No Tank Capacity: Full Fills alone, so the auto-stop tolerance is 0.5% of
    // the largest fill (0.2 L): 1,160 km on 75 ± 0.4 L, a half-width of ~0.04.
    const card = computeFleetAnalytics({
      vehicles: [sampleVehicle],
      fillUps: sampleFills,
      activeVehicleId: sampleVehicle.id,
    }).insights.find((c) => c.id === "economy-range");
    assert.equal(card?.metric, "15 km/L ± 0.1");
  });
});
