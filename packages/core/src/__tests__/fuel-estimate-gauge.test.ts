import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeVehicleAnalytics } from "../analytics.ts";
import type { FillUp, FuelEstimate, Vehicle } from "../types.ts";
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
  gauge: { type: "bars", barCount: 5 },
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

describe("Fuel estimate with Gauge Readings: Reserve", () => {
  it("a Reserve reading bounds the level below the Reserve threshold, within a bar of empty", () => {
    // Full, then 150 km later a 2 L top-up on Reserve. Without the reading
    // the tank held 0–3 L before the top-up (30–75 km/L); on Reserve it held
    // at most one bar-width (1 L), so 4–5 L were burned: 30–37.5 km/L.
    const fills = [
      fill({ id: "f1", fuelAmount: 4.2, totalCost: 432.26, fullFill: "full" }),
      fill({
        id: "f2",
        fuelAmount: 2,
        totalCost: 205.84,
        odometer: 1150,
        fullFill: "partial",
        gaugeReading: "reserve",
        loggedAt: "2026-11-04T10:00:00.000Z",
      }),
    ];

    const withoutReading = computeVehicleAnalytics(
      SCOOTER,
      withoutReadings(fills)
    ).fuelEstimate;
    const estimate = computeVehicleAnalytics(SCOOTER, fills).fuelEstimate;

    assert.ok(withoutReading.economyRange!.high > 70);
    assert.ok(Math.abs(estimate.economyRange!.low - 30) < 1e-6);
    assert.ok(estimate.economyRange!.high <= 37.8, `high ${estimate.economyRange!.high}`);
  });

  it("a Reserve reading before a Full Fill measures the Reserve threshold", () => {
    // On Reserve, 4.4 L fills a 5 L tank: about 0.6 L was left, so Reserve
    // starts at 0.6 L or more. Another Full Fill at one bar takes 4 L: one
    // bar showed at 1 L, so Reserve starts at 1 L or less.
    const fills = [
      fill({ id: "f1", fuelAmount: 4.2, totalCost: 432.26, fullFill: "full", gaugeReading: 1 }),
      fill({
        id: "f2",
        fuelAmount: 4.4,
        totalCost: 452.85,
        odometer: 1150,
        fullFill: "full",
        gaugeReading: "reserve",
        loggedAt: "2026-11-04T10:00:00.000Z",
      }),
      fill({
        id: "f3",
        fuelAmount: 4,
        totalCost: 411.68,
        odometer: 1290,
        fullFill: "full",
        gaugeReading: 1,
        loggedAt: "2026-11-07T10:00:00.000Z",
      }),
    ];

    const curve = computeVehicleAnalytics(SCOOTER, fills).fuelEstimate.gaugeCurve;

    assert.ok(curve, "readings give a Gauge Curve");
    assert.equal(curve.markCount, 5);
    assert.equal(curve.markStartsAt.length, 5);
    assert.ok(curve.reserveBelow.low >= 0.6 - 0.03, `reserve from ${curve.reserveBelow.low}`);
    assert.ok(curve.reserveBelow.high <= 1 + 1e-6, `reserve to ${curve.reserveBelow.high}`);
    assert.ok(curve.markStartsAt[0]!.high <= 1 + 1e-6, `mark 1 from ${curve.markStartsAt[0]!.high}`);
  });
});

/** A Jupiter-like gauge: 5 bars over 5.1 L, the top bar draining fast, Reserve below 0.8 L. */
const JUPITER_GAUGE = { barsOutBelow: [0, 1.4, 2.5, 3.6, 4.6], reserveBelow: 0.8 };
/** Where k bars really start showing: no lower than where Reserve ends. */
const JUPITER_MARK_STARTS = [0.8, 1.4, 2.5, 3.6, 4.6];

function riderWithGauge(
  options: SimulatedRiderOptions,
  gauge: Vehicle["gauge"] = { type: "bars", barCount: 5 }
) {
  const rider = simulateRider(options);
  rider.vehicle.gauge = gauge;
  return rider;
}

const DAY_MS = 86_400_000;

/** The same Fill-Ups with no Gauge Reading. */
const withoutReadings = (fills: readonly FillUp[]) =>
  fills.map((f) => ({ ...f, gaugeReading: null }));

/** The estimate after every fill, with the day it was logged, checking it always holds the truth. */
function estimatesHoldingTheTruth(rider: SimulatedRider) {
  const firstAt = Date.parse(rider.fillUps[0]!.loggedAt);
  return rider.fillUps.map((f, i) => {
    const estimate = computeVehicleAnalytics(rider.vehicle, rider.fillUps.slice(0, i + 1)).fuelEstimate;
    const truth = rider.typicalEconomyAt(i);
    const range = estimate.economyRange;
    if (range && truth !== null) {
      const slack = 1e-9 * truth;
      assert.ok(
        range.low - slack <= truth && truth <= range.high + slack,
        `fill ${i}: ${range.low.toFixed(3)}–${range.high.toFixed(3)} misses the true ${truth.toFixed(3)}`
      );
    }
    return { day: (Date.parse(f.loggedAt) - firstAt) / DAY_MS, estimate };
  });
}

const share = (e: FuelEstimate) => e.economyRange!.halfWidth / e.economyRange!.middle;

describe("Fuel estimate with Gauge Readings: readings that can't be right", () => {
  it("leaves the gauge out rather than losing the range", () => {
    // Five bars showing, yet 4.4 L fills the 5 L tank: no Gauge Curve fits.
    const fills = [
      fill({ id: "f1", fuelAmount: 4.2, totalCost: 432.26, fullFill: "full" }),
      fill({
        id: "f2",
        fuelAmount: 4.4,
        totalCost: 452.85,
        odometer: 1150,
        fullFill: "full",
        gaugeReading: 5,
        loggedAt: "2026-11-04T10:00:00.000Z",
      }),
    ];

    const estimate = computeVehicleAnalytics(SCOOTER, fills).fuelEstimate;

    assert.equal(estimate.gaugeCurve, null);
    assert.deepEqual(
      estimate,
      computeVehicleAnalytics(SCOOTER, withoutReadings(fills)).fuelEstimate
    );
    assert.notEqual(estimate.stage, "none");
  });
});

describe("Fuel estimate with Gauge Readings: simulated riders", () => {
  it("a Jupiter partial-filler reading the gauge at every fill narrows to about ±5% in a month, always holding the truth", () => {
    // ₹200 every 3–4 days is about 25 km a day at 45 km/L. By day 30 the
    // rider has bought about 17 L, and each end of the window is known only
    // to within a gauge band (Reserve: up to a bar-width, 1 L), so ±5–6% on
    // day 30 is what the readings honestly allow; even the true Gauge Curve,
    // known exactly, gives ±3.7–4.6% there. It reaches ±5% within two months.
    for (const seed of [1, 2, 3, 4, 5]) {
      const rider = riderWithGauge({
        seed,
        economy: 45,
        ridingVariation: 0.12,
        tankCapacity: 5.1,
        habit: { kind: "partial", rupees: [200], everyDays: [3, 4] },
        days: 60,
        kmPerDay: 25,
        fullFillRecord: "unknown",
        gauge: JUPITER_GAUGE,
      });

      const atEveryFill = estimatesHoldingTheTruth(rider);

      assert.equal(atEveryFill.find((e) => e.estimate.stage !== "none")!.estimate.stage, "wide");
      const day30 = atEveryFill.find(({ day }) => day >= 30)!.estimate;
      assert.ok(share(day30) <= 0.06, `seed ${seed}: ±${(100 * share(day30)).toFixed(1)}% on day 30`);
      const last = atEveryFill.at(-1)!.estimate;
      assert.ok(share(last) <= 0.05, `seed ${seed}: ±${(100 * share(last)).toFixed(1)}% on day 60`);
      assert.equal(last.stage, "narrow");
      const blind = computeVehicleAnalytics(rider.vehicle, withoutReadings(rider.fillUps)).fuelEstimate;
      // Without readings the same history is still about ±9.6%.
      assert.ok(share(last) <= 0.55 * share(blind), `seed ${seed}: readings about halve the range`);
    }
  });

  it("readings before Full Fills recover an uneven Gauge Curve, fast top bar and all", () => {
    // A rider who fills full from anywhere between nearly empty and nearly
    // full, reading the gauge first: each reading brackets one boundary.
    const options = {
      economy: 45,
      ridingVariation: 0.12,
      tankCapacity: 5.1,
      habit: { kind: "full", refillAt: [0.05, 0.95] },
      autoStopShortfall: 0.015,
      days: 30,
      kmPerDay: 25,
      fullFillRecord: "set",
      gauge: JUPITER_GAUGE,
    } as const;

    for (const seed of [1, 2, 3, 4]) {
      const rider = riderWithGauge({ ...options, seed });
      const curve = computeVehicleAnalytics(rider.vehicle, rider.fillUps).fuelEstimate.gaugeCurve!;
      curve.markStartsAt.forEach((span, i) => {
        const truth = JUPITER_MARK_STARTS[i]!;
        assert.ok(span.low - 1e-9 <= truth && truth <= span.high + 1e-9, `seed ${seed}, mark ${i + 1}`);
      });
      assert.ok(curve.reserveBelow.low - 1e-9 <= 0.8 && 0.8 <= curve.reserveBelow.high + 1e-9);
    }

    // Nine Full Fills in: every mark's start within 0.3 L (6% of the tank)
    // of the middle of its span, and the fast top bar shows.
    const rider = riderWithGauge({ ...options, seed: 2 });
    const estimate = computeVehicleAnalytics(rider.vehicle, rider.fillUps).fuelEstimate;
    assert.equal(rider.fillUps.filter((f) => f.fullFill === "full").length, 9);
    const curve = estimate.gaugeCurve!;
    curve.markStartsAt.forEach((span, i) => {
      const middle = (span.low + span.high) / 2;
      assert.ok(Math.abs(middle - JUPITER_MARK_STARTS[i]!) <= 0.3, `mark ${i + 1}: ${middle.toFixed(2)} L`);
    });
    const [, second, third, fourth, top] = curve.fuelPerMark;
    assert.ok(top! < Math.min(second!, third!, fourth!), `top bar ${top} L`);
    // Fuel per mark adds up from mark 1's start to the brim.
    const markOne = curve.markStartsAt[0]!;
    const total = curve.fuelPerMark.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs((markOne.low + markOne.high) / 2 + total - 5.1) < 1e-9);
  });

  it("a needle gauge read in eighths narrows a car's range threefold, always holding the truth", () => {
    // The hatchback topped up ₹500 a week (it stays wide with no readings),
    // now reading a needle gauge in eighths, low-fuel light below 4 L.
    const eighth = 35 / 8;
    const rider = riderWithGauge(
      {
        seed: 11,
        economy: 18,
        ridingVariation: 0.12,
        tankCapacity: 35,
        habit: { kind: "partial", rupees: [500], everyDays: [6, 8] },
        days: 180,
        kmPerDay: 12,
        fullFillRecord: "unknown",
        gauge: {
          // The needle rounds to the nearest eighth.
          barsOutBelow: Array.from({ length: 8 }, (_, i) => (i + 0.5) * eighth),
          reserveBelow: 4,
        },
      },
      { type: "needle" }
    );
    assert.ok(rider.fillUps.some((f) => typeof f.gaugeReading === "number" && f.gaugeReading > 1));

    const atEveryFill = estimatesHoldingTheTruth(rider);

    const last = atEveryFill.at(-1)!.estimate;
    assert.equal(last.gaugeCurve?.markCount, 8);
    assert.equal(last.gaugeCurve?.markStartsAt.length, 8);
    const blind = computeVehicleAnalytics(
      rider.vehicle,
      withoutReadings(rider.fillUps)
    ).fuelEstimate;
    // About ±52% without readings; about ±15% with the needle read each week.
    assert.ok(share(last) < share(blind) / 3, `±${(100 * share(last)).toFixed(1)}%`);
  });
});

describe("Fuel estimate with Gauge Readings: unchanged without them", () => {
  const options = {
    seed: 8,
    economy: 45,
    ridingVariation: 0.12,
    tankCapacity: 5.1,
    habit: { kind: "mixed", rupees: [100, 200], everyDays: [3, 4], fullEvery: 4 },
    days: 60,
    kmPerDay: 25,
    fullFillRecord: "unknown",
    gauge: JUPITER_GAUGE,
  } as const;

  it("a Vehicle with no gauge set ignores its Fill-Ups' readings", () => {
    const rider = simulateRider(options);
    const unread = withoutReadings(rider.fillUps);

    const estimate = computeVehicleAnalytics(rider.vehicle, rider.fillUps).fuelEstimate;

    assert.equal(estimate.gaugeCurve, null);
    assert.deepEqual(estimate, computeVehicleAnalytics(rider.vehicle, unread).fuelEstimate);
  });

  it("a gauge with no readings gives what no gauge gives", () => {
    const rider = simulateRider(options);
    const unread = withoutReadings(rider.fillUps);
    const withGauge = { ...rider.vehicle, gauge: { type: "bars", barCount: 5 } as const };

    const estimate = computeVehicleAnalytics(withGauge, unread).fuelEstimate;

    assert.equal(estimate.gaugeCurve, null);
    assert.deepEqual(estimate, computeVehicleAnalytics(rider.vehicle, unread).fuelEstimate);
  });

  it("a gauge with no Tank Capacity leaves the readings out", () => {
    const rider = riderWithGauge({ ...options, enteredTankCapacity: null, fullFillRecord: "set" });
    const unread = withoutReadings(rider.fillUps);

    const estimate = computeVehicleAnalytics(rider.vehicle, rider.fillUps).fuelEstimate;

    assert.notEqual(estimate.stage, "none");
    assert.equal(estimate.gaugeCurve, null);
    assert.deepEqual(estimate, computeVehicleAnalytics(rider.vehicle, unread).fuelEstimate);
  });

  it("gives the same Gauge Curve and range however the history is ordered or re-solved", () => {
    const rider = riderWithGauge(options);
    const solve = (fills: FillUp[]) => computeVehicleAnalytics(rider.vehicle, fills).fuelEstimate;

    const original = solve(rider.fillUps);

    assert.ok(original.gaugeCurve);
    assert.deepEqual(solve(rider.fillUps), original);
    assert.deepEqual(solve([...rider.fillUps].reverse()), original);
    solve(rider.fillUps.slice(0, 10));
    assert.deepEqual(solve(rider.fillUps), original);
  });
});

describe("Fuel estimate with Gauge Readings: Conflicts", () => {
  it("a fill not logged is a Conflict on the next Fill-Up, and the range and Gauge Curve still hold the truth", () => {
    const riders = [
      ...[1, 2, 3, 4, 5].map((seed) => ({
        seed,
        habit: { kind: "full", refillAt: [0.15, 0.35] } as const,
        fullFillRecord: "set" as const,
      })),
      { seed: 1, habit: { kind: "partial", rupees: [200], everyDays: [3, 4] } as const, fullFillRecord: "unknown" as const },
    ];
    for (const { seed, habit, fullFillRecord } of riders) {
      const rider = riderWithGauge({
        seed,
        economy: 45,
        ridingVariation: 0.12,
        tankCapacity: 5.1,
        habit,
        days: 90,
        kmPerDay: 25,
        fullFillRecord,
        gauge: JUPITER_GAUGE,
      });
      const label = `${habit.kind} seed ${seed}`;
      const missed = 10;
      const logged = rider.fillUps.filter((_, i) => i !== missed);

      const estimate = computeVehicleAnalytics(rider.vehicle, logged).fuelEstimate;

      assert.deepEqual(
        estimate.conflicts.map((c) => [c.fillUpId, c.direction]),
        [[rider.fillUps[missed + 1]!.id, "burned_more_than_held"]],
        label
      );
      // The truth over the window the estimate used, the missed fill's fuel included.
      const from = rider.fillUps.indexOf(logged[logged.length - estimate.windowFillCount]!);
      const to = rider.fillUps.length - 1;
      let burned = rider.levelsAfter[from]! - rider.levelsAfter[to]!;
      for (let i = from + 1; i <= to; i++) burned += rider.fillUps[i]!.fuelAmount;
      const truth = (rider.fillUps[to]!.odometer - rider.fillUps[from]!.odometer) / burned;
      const range = estimate.economyRange;
      assert.ok(range && range.low <= truth && truth <= range.high, `${label}: range misses ${truth}`);
      const curve = estimate.gaugeCurve;
      assert.ok(curve, `${label}: keeps the gauge`);
      curve.markStartsAt.forEach((span, k) => {
        const at = JUPITER_MARK_STARTS[k]!;
        assert.ok(span.low <= at + 1e-6 && at <= span.high + 1e-6, `${label}: mark ${k + 1} at ${at} outside ${span.low}–${span.high}`);
      });
    }
  });
});
