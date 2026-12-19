import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeVehicleAnalytics } from "../analytics.ts";
import type { EconomyRange, FillUp, Vehicle } from "../types.ts";
import { simulateRider, type SimulatedRider } from "./helpers/simulated-rider.ts";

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

describe("Fuel estimate: the worked example", () => {
  it("a 5 L tank filled full, 150 km ridden, then 3 L added gives 30–50 km/L", () => {
    const fills = [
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

    const estimate = computeVehicleAnalytics(SCOOTER, fills).fuelEstimate;

    // 3–5 L burned over 150 km. The Full Fill's tolerance (auto-stop varies,
    // pumps round) lifts the top a hair: 30–50.4, shown as 30–50.
    assertClose(estimate.economyRange?.low, 30);
    assertClose(estimate.economyRange?.high, 50, 0.5);
    assertClose(estimate.economyRange?.middle, 40, 0.25);
    assert.equal(estimate.stage, "wide");
    assert.equal(estimate.windowFillCount, 2);
    assert.equal(estimate.effectiveTankCapacity, 5);
    assert.deepEqual(estimate.fullFills, [
      { fillUpId: "f1", source: "user", used: true },
    ]);
  });
});

describe("Fuel estimate: against brute force on a tiny history", () => {
  it("finds the same Economy Range as a grid search over every tank level", () => {
    // Three partial fills into a 5 L tank; no Full Fill, so only the tank's
    // bounds and the ±30% Riding Variation cap limit it.
    const amounts = [2, 1.5, 2.5];
    const distances = [60, 80]; // km between fills 1→2 and 2→3
    const fills = amounts.map((fuelAmount, i) =>
      fill({
        id: `f${i}`,
        fuelAmount,
        totalCost: fuelAmount * 100,
        odometer: 1000 + distances.slice(0, i).reduce((a, b) => a + b, 0),
        loggedAt: `2026-11-0${i + 1}T10:00:00.000Z`,
        fullFill: "partial",
      })
    );

    // Room left after fill i is m_i in [0, 5 − a_i]; fill i burns
    // b_i = a_i + m_i − m_{i−1}, within ±30% of c·d_i, and b_1 + b_2 = c·(d_1 + d_2).
    const room = amounts.map((a) => 5 - a);
    const fits = (economy: number) => {
      const c = 1 / economy;
      for (let m0 = 0; m0 <= room[0]!; m0 += 0.0005) {
        const m2 = m0 + c * (distances[0]! + distances[1]!) - amounts[1]! - amounts[2]!;
        if (m2 < 0 || m2 > room[2]!) continue;
        const lo = Math.max(0, m0 + 0.7 * c * distances[0]! - amounts[1]!, m2 - 1.3 * c * distances[1]! + amounts[2]!);
        const hi = Math.min(room[1]!, m0 + 1.3 * c * distances[0]! - amounts[1]!, m2 - 0.7 * c * distances[1]! + amounts[2]!);
        if (lo <= hi) return true;
      }
      return false;
    };
    const workable: number[] = [];
    for (let economy = 10; economy <= 200; economy += 0.1) if (fits(economy)) workable.push(economy);

    const range = computeVehicleAnalytics(SCOOTER, fills).fuelEstimate.economyRange;
    assert.ok(range && workable.length > 0);
    assertClose(range.low, workable[0]!, 0.15);
    assertClose(range.high, workable.at(-1)!, 0.15);
  });
});

/** Every prefix of the history, solved as if it were the whole history so far. */
function estimatesAtEveryFill(rider: SimulatedRider) {
  return rider.fillUps.map((_, i) => ({
    index: i,
    truth: rider.typicalEconomyAt(i),
    estimate: computeVehicleAnalytics(rider.vehicle, rider.fillUps.slice(0, i + 1)).fuelEstimate,
  }));
}

function assertContainsTruthAtEveryFill(rider: SimulatedRider) {
  const atEveryFill = estimatesAtEveryFill(rider);
  for (const { index, truth, estimate } of atEveryFill) {
    const range = estimate.economyRange;
    if (!range || truth === null) continue;
    const slack = 1e-9 * truth;
    assert.ok(
      range.low - slack <= truth && truth <= range.high + slack,
      `fill ${index}: ${range.low.toFixed(3)}–${range.high.toFixed(3)} misses the true ${truth.toFixed(3)}`
    );
  }
  return atEveryFill;
}

describe("Fuel estimate: simulated riders", () => {
  it("a full-filler reaches ±3% after the second Full Fill, and the range always holds the truth", () => {
    const rider = simulateRider({
      seed: 7,
      economy: 45,
      ridingVariation: 0.12,
      tankCapacity: 5.1,
      habit: { kind: "full", refillAt: [0.15, 0.35] },
      days: 90,
      kmPerDay: 30,
      fullFillRecord: "set",
      // Auto-stop lands up to 15 ml short of the brim, and pumps round down.
      autoStopShortfall: 0.015,
    });

    const atEveryFill = assertContainsTruthAtEveryFill(rider);

    assert.ok(atEveryFill.length >= 10);
    for (const { index, estimate } of atEveryFill.slice(1)) {
      const range = estimate.economyRange;
      assert.ok(range, `fill ${index} has a range`);
      assert.ok(range.halfWidth <= 0.03 * range.middle, `fill ${index}: ±${range.halfWidth}`);
      assert.equal(estimate.stage, "narrow");
    }
  });

  it("a partial-filler with no Gauge Readings and no Full Fills stays wide, never narrowing falsely", () => {
    // A hatchback topped up ₹500 a week: each fill is a seventh of the tank.
    const rider = simulateRider({
      seed: 11,
      economy: 18,
      ridingVariation: 0.12,
      tankCapacity: 35,
      habit: { kind: "partial", rupees: [500], everyDays: [6, 8] },
      days: 180,
      kmPerDay: 12,
      fullFillRecord: "unknown",
    });

    const atEveryFill = assertContainsTruthAtEveryFill(rider);

    assert.ok(atEveryFill.length >= 20);
    for (const { index, estimate } of atEveryFill) {
      assert.deepEqual(estimate.fullFills, [], `fill ${index} has no Full Fill, guessed or set`);
      assert.notEqual(estimate.stage, "narrow", `fill ${index} narrowed`);
    }
    assert.equal(atEveryFill.at(-1)!.estimate.stage, "wide");
  });

  it("a Jupiter partial-filler starts wide and narrows honestly as fuel added outgrows the tank", () => {
    // ₹200 every 3–4 days into a 5.1 L tank, no Gauge Reading, no Full Fill:
    // the window's fuel burned is known to within one tank's room, which
    // shrinks against months of fuel added. It must never leave out the truth.
    const rider = simulateRider({
      seed: 2,
      economy: 45,
      ridingVariation: 0.12,
      tankCapacity: 5.1,
      habit: { kind: "partial", rupees: [200], everyDays: [3, 4] },
      days: 120,
      kmPerDay: 15,
      fullFillRecord: "unknown",
    });

    const atEveryFill = assertContainsTruthAtEveryFill(rider);

    const stages = atEveryFill.map(({ estimate }) => estimate.stage);
    assert.equal(stages.find((stage) => stage !== "none"), "wide");
    assert.equal(stages.at(-1), "narrow");
  });

  it("with no Tank Capacity, only Full Fills give a range, and none until two exist", () => {
    const rider = simulateRider({
      seed: 5,
      economy: 45,
      ridingVariation: 0.12,
      tankCapacity: 5.1,
      enteredTankCapacity: null,
      habit: { kind: "mixed", rupees: [100, 200], everyDays: [3, 4], fullEvery: 4 },
      days: 60,
      kmPerDay: 30,
      fullFillRecord: "set",
    });

    const atEveryFill = assertContainsTruthAtEveryFill(rider);

    const fullsSoFar = (index: number) =>
      rider.fillUps.slice(0, index + 1).filter((f) => f.fullFill === "full").length;
    const secondFull = atEveryFill.findIndex(({ index }) => fullsSoFar(index) === 2);
    assert.ok(secondFull > 2, "the second Full Fill comes after some partials");
    for (const { index, estimate } of atEveryFill.slice(0, secondFull)) {
      assert.equal(estimate.stage, "none", `fill ${index}`);
      assert.equal(estimate.economyRange, null);
      assert.equal(estimate.effectiveTankCapacity, null);
    }
    assert.notEqual(atEveryFill[secondFull]!.estimate.stage, "none");

    const partialsOnly = rider.fillUps.map((f) => ({ ...f, fullFill: "partial" as const }));
    const estimate = computeVehicleAnalytics(rider.vehicle, partialsOnly).fuelEstimate;
    assert.equal(estimate.stage, "none");
  });

  it("a fill larger than the entered capacity raises the effective capacity without breaking the solve", () => {
    const rider = simulateRider({
      seed: 3,
      economy: 45,
      ridingVariation: 0.12,
      tankCapacity: 5.1,
      enteredTankCapacity: 4.2,
      habit: { kind: "full", refillAt: [0.05, 0.15] },
      days: 60,
      kmPerDay: 30,
      fullFillRecord: "set",
    });
    const largest = Math.max(...rider.fillUps.map((f) => f.fuelAmount));
    assert.ok(largest > 4.2);

    assertContainsTruthAtEveryFill(rider);
    const estimate = computeVehicleAnalytics(rider.vehicle, rider.fillUps).fuelEstimate;
    assert.equal(estimate.effectiveTankCapacity, largest);
    assert.equal(estimate.stage, "narrow");
    assert.ok(estimate.fullFills.every((f) => f.used));
  });

  it("guesses unknown Full Fills from their amounts, and a value the user set beats the guess", () => {
    const options = {
      seed: 21,
      economy: 45,
      ridingVariation: 0.12,
      tankCapacity: 5.1,
      habit: { kind: "mixed", rupees: [100, 200], everyDays: [3, 4], fullEvery: 3 },
      days: 45,
      kmPerDay: 30,
    } as const;
    const set = simulateRider({ ...options, fullFillRecord: "set" });
    const unknown = simulateRider({ ...options, fullFillRecord: "unknown" });

    const fromSet = computeVehicleAnalytics(set.vehicle, set.fillUps).fuelEstimate;
    const fromGuess = computeVehicleAnalytics(unknown.vehicle, unknown.fillUps).fuelEstimate;
    // Pump auto-stops land on odd amounts, ₹ top-ups on round ones: the guess gets them right.
    assert.deepEqual(fromGuess.economyRange, fromSet.economyRange);
    assert.ok(fromSet.fullFills.length >= 4);
    assert.deepEqual(
      fromGuess.fullFills,
      fromSet.fullFills.map((f) => ({ ...f, source: "guess" }))
    );

    // The rider says the first odd-amount fill was partial, and a ₹200 one was full.
    const firstFull = unknown.fillUps.findIndex((f) => fromSet.fullFills[0]!.fillUpId === f.id);
    const aTopUp = unknown.fillUps.findIndex((f, i) => i > firstFull && f.totalCost === 200);
    const corrected = unknown.fillUps.map((f, i) =>
      i === firstFull ? { ...f, fullFill: "partial" as const } : i === aTopUp ? { ...f, fullFill: "full" as const } : f
    );
    const fullFills = computeVehicleAnalytics(unknown.vehicle, corrected).fuelEstimate.fullFills;
    assert.equal(fullFills.some((f) => f.fillUpId === corrected[firstFull]!.id), false);
    assert.deepEqual(
      fullFills.find((f) => f.fillUpId === corrected[aTopUp]!.id),
      { fillUpId: corrected[aTopUp]!.id, source: "user", used: true }
    );
  });

  it("gives the same answer for the same history however it is ordered, edited or deleted", () => {
    const rider = simulateRider({
      seed: 8,
      economy: 45,
      ridingVariation: 0.12,
      tankCapacity: 5.1,
      habit: { kind: "mixed", rupees: [100, 200], everyDays: [3, 4], fullEvery: 4 },
      days: 60,
      kmPerDay: 30,
      fullFillRecord: "unknown",
    });
    const solve = (fills: FillUp[]) => computeVehicleAnalytics(rider.vehicle, fills).fuelEstimate;
    const original = solve(rider.fillUps);
    assert.deepEqual(solve(rider.fillUps), original);
    assert.deepEqual(solve([...rider.fillUps].reverse()), original);

    const target = rider.fillUps[6]!;
    const others = rider.fillUps.filter((f) => f !== target);
    const softDeleted = rider.fillUps.map((f) =>
      f === target ? { ...f, deletedAt: "2026-12-01T00:00:00.000Z" } : f
    );
    assert.deepEqual(solve(softDeleted), solve(others));
    assert.notDeepEqual(solve(others), original);

    const edited = rider.fillUps.map((f) =>
      f === target ? { ...f, fuelAmount: f.fuelAmount + 0.3 } : f
    );
    const afterEdit = solve(edited);
    assert.deepEqual(solve([...edited].reverse()), afterEdit);
    // Solving other histories in between leaves no trace.
    assert.deepEqual(solve(rider.fillUps), original);
  });

  it("a gallons-and-miles Vehicle gets MPG consistent with the litres-and-km ride", () => {
    const options = {
      seed: 13,
      economy: 45,
      ridingVariation: 0.12,
      tankCapacity: 5.1,
      habit: { kind: "mixed", rupees: [100, 200], everyDays: [3, 4], fullEvery: 3 },
      days: 60,
      kmPerDay: 30,
      fullFillRecord: "set",
    } as const;
    const metric = simulateRider(options);
    const imperial = simulateRider({ ...options, distanceUnit: "mi", volumeUnit: "gal" });

    const kmPerL = computeVehicleAnalytics(metric.vehicle, metric.fillUps).fuelEstimate;
    const mpg = computeVehicleAnalytics(imperial.vehicle, imperial.fillUps).fuelEstimate;
    // 1 km/L is 2.352 MPG (US gallons).
    const MPG_PER_KM_PER_L = 3.785411784 / 1.609344;
    assert.equal(mpg.stage, kmPerL.stage);
    assert.notEqual(kmPerL.stage, "none");
    assertClose(mpg.economyRange?.low, kmPerL.economyRange!.low * MPG_PER_KM_PER_L, 1e-6);
    assertClose(mpg.economyRange?.high, kmPerL.economyRange!.high * MPG_PER_KM_PER_L, 1e-6);
    assertContainsTruthAtEveryFill(imperial);
  });
});

describe("Fuel estimate: Conflicts", () => {
  const fullFiller = (seed: number, days = 90) =>
    simulateRider({
      seed,
      economy: 45,
      ridingVariation: 0.12,
      tankCapacity: 5.1,
      habit: { kind: "full", refillAt: [0.15, 0.35] },
      days,
      kmPerDay: 30,
      fullFillRecord: "set",
      autoStopShortfall: 0.015,
    });
  const mixedFiller = (fullFillRecord: "set" | "unknown") =>
    simulateRider({
      seed: 8,
      economy: 45,
      ridingVariation: 0.12,
      tankCapacity: 5.1,
      habit: { kind: "mixed", rupees: [100, 200], everyDays: [3, 4], fullEvery: 4 },
      days: 60,
      kmPerDay: 30,
      fullFillRecord,
    });

  /** The rider's fills with some left out, as the user logged them. */
  function withMissedFills(rider: SimulatedRider, missed: readonly number[]) {
    const logged = rider.fillUps.filter((_, i) => !missed.includes(i));
    // The rider's index of each logged fill.
    const trueIndex = (j: number) => rider.fillUps.indexOf(logged[j]!);
    // What really happened between two of the rider's fills, missed ones included.
    const trueEconomy = (from: number, to: number) => {
      let burned = rider.levelsAfter[from]! - rider.levelsAfter[to]!;
      for (let i = from + 1; i <= to; i++) burned += rider.fillUps[i]!.fuelAmount;
      return (rider.fillUps[to]!.odometer - rider.fillUps[from]!.odometer) / burned;
    };
    /** The truth over the window this estimate of the first j + 1 logged fills used. */
    const truthFor = (j: number, estimate: { windowFillCount: number }) =>
      trueEconomy(trueIndex(j + 1 - estimate.windowFillCount), trueIndex(j));
    return { logged, truthFor };
  }

  function assertContains(range: EconomyRange | null, truth: number, label = "the range") {
    assert.ok(range, `${label} exists`);
    assert.ok(
      range.low <= truth && truth <= range.high,
      `${label} ${range.low.toFixed(3)}–${range.high.toFixed(3)} misses ${truth.toFixed(3)}`
    );
  }

  it("a fill not logged is a Conflict on the next Fill-Up: burned more than the tank held", () => {
    const rider = fullFiller(7);
    const missed = 12;
    const { logged, truthFor } = withMissedFills(rider, [missed]);

    const estimate = computeVehicleAnalytics(rider.vehicle, logged).fuelEstimate;

    assert.deepEqual(estimate.conflicts, [
      {
        fillUpId: rider.fillUps[missed + 1]!.id,
        direction: "burned_more_than_held",
        // Every fill here is set "full", so a wrong one is possible too.
        likelyCauses: ["fill_not_logged", "odometer_too_high", "wrong_full_fill"],
      },
    ]);
    assertContains(estimate.economyRange, truthFor(logged.length - 1, estimate));
  });

  for (const seed of [7, 11, 21]) {
    it(`an odometer typed too low is one Conflict on that Fill-Up: added more than there was room for (seed ${seed})`, () => {
      const rider = fullFiller(seed);
      const typo = 12;
      const logged = rider.fillUps.map((f, i) => (i === typo ? { ...f, odometer: f.odometer - 80 } : f));

      const estimate = computeVehicleAnalytics(rider.vehicle, logged).fuelEstimate;

      assert.deepEqual(estimate.conflicts, [
        {
          fillUpId: rider.fillUps[typo]!.id,
          direction: "added_more_than_room",
          likelyCauses: ["odometer_too_low", "wrong_full_fill", "tank_capacity_too_small"],
        },
      ]);
      assertContains(estimate.economyRange, rider.typicalEconomyAt(rider.fillUps.length - 1)!);
    });
  }

  it("an odometer typed too high is one Conflict on that Fill-Up: burned more than the tank held", () => {
    const rider = fullFiller(7);
    const typo = 12;
    const logged = rider.fillUps.map((f, i) => (i === typo ? { ...f, odometer: f.odometer + 100 } : f));

    const estimate = computeVehicleAnalytics(rider.vehicle, logged).fuelEstimate;

    assert.deepEqual(estimate.conflicts, [
      {
        fillUpId: rider.fillUps[typo]!.id,
        direction: "burned_more_than_held",
        likelyCauses: ["odometer_too_high", "fill_not_logged", "wrong_full_fill"],
      },
    ]);
    assertContains(estimate.economyRange, rider.typicalEconomyAt(rider.fillUps.length - 1)!);
  });

  for (const [seed, missed] of [[7, [5, 12]], [5, [4, 11]]] as const) {
    it(`two fills not logged in one window are two Conflicts, and the range still holds the truth (seed ${seed})`, () => {
      const rider = fullFiller(seed);
      const { logged, truthFor } = withMissedFills(rider, missed);

      const estimate = computeVehicleAnalytics(rider.vehicle, logged).fuelEstimate;

      assert.deepEqual(
        estimate.conflicts.map((c) => [c.fillUpId, c.direction]),
        missed.map((i) => [rider.fillUps[i + 1]!.id, "burned_more_than_held"])
      );
      assertContains(estimate.economyRange, truthFor(logged.length - 1, estimate));
    });
  }

  /** The first ₹100 top-up after the tenth Fill-Up: the tank is far from full after it. */
  const aTopUp = (rider: SimulatedRider) =>
    rider.fillUps.findIndex((f, i) => i > 10 && f.totalCost === 100);

  it("a wrong guessed Full Fill is treated as partial silently, with no Conflict", () => {
    const rider = mixedFiller("unknown");
    const wrong = aTopUp(rider);
    // Paid an odd amount, so it looks like the pump stopped on its own.
    const logged = rider.fillUps.map((f, i) => (i === wrong ? { ...f, totalCost: 103.37 } : f));

    const estimate = computeVehicleAnalytics(rider.vehicle, logged).fuelEstimate;

    assert.deepEqual(estimate.conflicts, []);
    assert.deepEqual(
      estimate.fullFills.find((f) => f.fillUpId === logged[wrong]!.id),
      { fillUpId: logged[wrong]!.id, source: "guess", used: false }
    );
    assertContains(estimate.economyRange, rider.typicalEconomyAt(rider.fillUps.length - 1)!);
  });

  it("a wrong Full Fill the user set is reported as a Conflict, never overridden", () => {
    const rider = mixedFiller("set");
    const wrong = aTopUp(rider);
    const logged = rider.fillUps.map((f, i) => (i === wrong ? { ...f, fullFill: "full" as const } : f));

    const estimate = computeVehicleAnalytics(rider.vehicle, logged).fuelEstimate;

    assert.deepEqual(
      estimate.fullFills.find((f) => f.fillUpId === logged[wrong]!.id),
      { fillUpId: logged[wrong]!.id, source: "user", used: true }
    );
    // Right after a real Full Fill, a "full" ₹100 top-up seems to have run 100 km on a litre.
    assert.deepEqual(estimate.conflicts, [
      {
        fillUpId: logged[wrong]!.id,
        direction: "burned_more_than_held",
        likelyCauses: ["fill_not_logged", "odometer_too_high", "wrong_full_fill"],
      },
    ]);
    assertContains(estimate.economyRange, rider.typicalEconomyAt(rider.fillUps.length - 1)!);
  });

  it("one bad entry affects the estimate only around it: after the break the range narrows normally", () => {
    const rider = fullFiller(7, 200);
    const missed = 6;
    const { logged, truthFor } = withMissedFills(rider, [missed]);

    const afterBreak = logged.slice(missed).map((_, n) => {
      const j = missed + n;
      const estimate = computeVehicleAnalytics(rider.vehicle, logged.slice(0, j + 1)).fuelEstimate;
      assertContains(estimate.economyRange, truthFor(j, estimate), `fill ${j}'s range`);
      assert.equal(estimate.stage, "narrow", `fill ${j}`);
      const range = estimate.economyRange!;
      return { estimate, share: range.halfWidth / range.middle };
    });

    const reported = afterBreak.filter(({ estimate }) => estimate.conflicts.length > 0);
    assert.ok(reported.length > 5);
    for (const { estimate } of reported) {
      assert.deepEqual(
        estimate.conflicts.map((c) => [c.fillUpId, c.direction]),
        [[logged[missed]!.id, "burned_more_than_held"]]
      );
    }
    // Up to a tank nobody logged widens the range, and new fills narrow it again...
    assert.ok(reported.at(-1)!.share < reported[0]!.share / 2);
    // ...until the bad entry leaves the window and the estimate is as if it never happened.
    const { fullFills: _, ...latest } = computeVehicleAnalytics(rider.vehicle, logged).fuelEstimate;
    const { fullFills: __, ...faultFree } = computeVehicleAnalytics(rider.vehicle, rider.fillUps).fuelEstimate;
    assert.deepEqual(latest.conflicts, []);
    assert.deepEqual(latest, faultFree);
  });

  it("a history with Conflicts gives the same answer however it is ordered", () => {
    const rider = fullFiller(7);
    const logged = rider.fillUps
      .filter((_, i) => i !== 5)
      .map((f, i) => (i === 11 ? { ...f, odometer: f.odometer - 80 } : f));
    const solve = (fills: FillUp[]) => computeVehicleAnalytics(rider.vehicle, fills).fuelEstimate;

    const estimate = solve(logged);

    assert.equal(estimate.conflicts.length, 2);
    assert.deepEqual(solve([...logged].reverse()), estimate);
    assert.deepEqual(solve([...logged.slice(7), ...logged.slice(0, 7)]), estimate);
  });

  it("an odometer typed more than a tankful too high on the latest Fill-Up is a Conflict, and the range survives", () => {
    const jupiter: Vehicle = { ...SCOOTER, tankCapacity: 5.1, gauge: { type: "bars", barCount: 5 } };
    const at = (day: number) => `2026-11-${String(day).padStart(2, "0")}T10:00:00.000Z`;
    const fills = [
      fill({ id: "f1", odometer: 1000, fuelAmount: 4.73, totalCost: 526.02, fullFill: "full", gaugeReading: "reserve", loggedAt: at(1) }),
      fill({ id: "f2", odometer: 1150, fuelAmount: 1.8, totalCost: 200, fullFill: "partial", gaugeReading: 2, loggedAt: at(4) }),
      fill({ id: "f3", odometer: 1290, fuelAmount: 2.7, totalCost: 300, fullFill: "partial", gaugeReading: 1, loggedAt: at(7) }),
      fill({ id: "f4", odometer: 1440, fuelAmount: 4.31, totalCost: 479.32, fullFill: "full", gaugeReading: 1, loggedAt: at(10) }),
    ].map((f) => ({ ...f, vehicleId: jupiter.id }));
    const before = computeVehicleAnalytics(jupiter, fills).fuelEstimate;
    assertContains(before.economyRange, 50);
    // 1590 typed as 2440: 1000 km on what a 5.1 L tank and 1.8 L could never cover.
    const typo = { ...fill({ id: "f5", odometer: 2440, fuelAmount: 1.8, totalCost: 200, fullFill: "partial", loggedAt: at(13) }), vehicleId: jupiter.id };

    const estimate = computeVehicleAnalytics(jupiter, [...fills, typo]).fuelEstimate;

    assert.deepEqual(estimate.conflicts, [
      { fillUpId: "f5", direction: "burned_more_than_held", likelyCauses: ["odometer_too_high", "fill_not_logged"] },
    ]);
    assertContains(estimate.economyRange, 50);
    assert.ok(estimate.economyRange!.halfWidth <= 0.05 * 50, `±${estimate.economyRange!.halfWidth}`);
    assert.ok(estimate.fuelLeft, "still knows the Fuel Left");
  });

  /** True economy between two of the rider's fills. */
  const trueEconomyBetween = (rider: SimulatedRider, from: number, to: number) => {
    let burned = rider.levelsAfter[from]! - rider.levelsAfter[to]!;
    for (let i = from + 1; i <= to; i++) burned += rider.fillUps[i]!.fuelAmount;
    return (rider.fillUps[to]!.odometer - rider.fillUps[from]!.odometer) / burned;
  };

  it("an odometer typed with an extra digit on the latest Fill-Up leaves that Interval out, and the rest still holds the truth", () => {
    const rider = fullFiller(7);
    const last = rider.fillUps.length - 1;
    const logged = rider.fillUps.map((f, i) => (i === last ? { ...f, odometer: f.odometer * 10 } : f));

    const estimate = computeVehicleAnalytics(rider.vehicle, logged).fuelEstimate;

    assert.deepEqual(estimate.conflicts, [
      {
        fillUpId: logged[last]!.id,
        direction: "burned_more_than_held",
        likelyCauses: ["odometer_too_high", "fill_not_logged", "wrong_full_fill"],
      },
    ]);
    // Its distance is unknown, so the range is the rest of the window's.
    assertContains(estimate.economyRange, trueEconomyBetween(rider, last + 1 - estimate.windowFillCount, last - 1));
    assert.equal(estimate.stage, "narrow");
  });

  it("an odometer typed with an extra digit on a middle Fill-Up is a Conflict on it, and the range still holds the truth", () => {
    const rider = fullFiller(7);
    const typo = 10;
    const last = rider.fillUps.length - 1;
    // Out of order now: tank order puts it last, as if it had been ridden on from the latest fill.
    const logged = rider.fillUps.map((f, i) => (i === typo ? { ...f, odometer: f.odometer * 10 } : f));

    const estimate = computeVehicleAnalytics(rider.vehicle, logged).fuelEstimate;

    const onTypo = estimate.conflicts.find((c) => c.fillUpId === logged[typo]!.id);
    assert.deepEqual(onTypo, {
      fillUpId: logged[typo]!.id,
      direction: "burned_more_than_held",
      likelyCauses: ["odometer_too_high", "fill_not_logged", "wrong_full_fill"],
    });
    assert.notEqual(estimate.stage, "none");
    // The window as the estimate saw it, up to the latest real fill.
    const windowStart = last - (estimate.windowFillCount - 1);
    assertContains(estimate.economyRange, trueEconomyBetween(rider, windowStart, last));
  });
});

