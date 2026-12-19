import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeFleetAnalytics, computeVehicleAnalytics } from "../analytics.ts";
import type { FuelEstimate } from "../types.ts";
import { simulateRider, type SimulatedRiderOptions } from "./helpers/simulated-rider.ts";

const START = "2026-03-01T08:00:00.000Z";
const DAY_MS = 86_400_000;

/** Commutes 40 km a day on a 12 L tank and fills to full every time. */
const FULL_FILLER: SimulatedRiderOptions = {
  seed: 1,
  economy: 45,
  ridingVariation: 0.1,
  tankCapacity: 12,
  habit: { kind: "full", refillAt: [0.15, 0.35] },
  days: 330,
  kmPerDay: 40,
  fullFillRecord: "set",
  start: START,
};

/** The estimate as Octane showed it just after each Fill-Up. */
function estimatesAfterEachFill(options: SimulatedRiderOptions) {
  const rider = simulateRider(options);
  const estimates = rider.fillUps.map(
    (_, i) => computeVehicleAnalytics(rider.vehicle, rider.fillUps.slice(0, i + 1)).fuelEstimate
  );
  return { rider, estimates };
}

const dayOf = (iso: string) => (Date.parse(iso) - Date.parse(START)) / DAY_MS;

describe("Drift: a lasting fall in Fuel Economy", () => {
  it("a full-filler whose economy falls 15% on day 120 shows Drift once a whole window has passed", () => {
    const { rider, estimates } = estimatesAfterEachFill({
      ...FULL_FILLER,
      economyChange: { fromDay: 120, factor: 0.85 },
    });

    const first = estimates.findIndex((e) => e.drift !== null);
    assert.ok(first > 0, "Drift never showed");
    const drift = estimates[first]!.drift!;
    // Not before the current window has left the old economy behind.
    assert.ok(dayOf(rider.fillUps[first]!.loggedAt) > 120 + 60);
    assert.ok(dayOf(drift.since) >= 100, `since day ${dayOf(drift.since)}`);

    // The change is the truth's: this window's typical economy over the last one's.
    const boundary = rider.fillUps.findIndex((f) => f.loggedAt === drift.since);
    assert.ok(boundary > 0, "since names a Fill-Up");
    const truth = rider.typicalEconomyAt(first)! / rider.typicalEconomyAt(boundary)! - 1;
    assert.ok(
      Math.abs(drift.change - truth) < 0.03,
      `change ${drift.change.toFixed(3)} vs truth ${truth.toFixed(3)}`
    );
    assert.ok(drift.change < -0.1);
    // Wholly below: the current range's top is more than 10% under the last range's bottom.
    const current = estimates[first]!.economyRange!;
    assert.ok(current.high < 0.9 * drift.previousRange.low);
  });
});

/** Jupiter-like: 5.1 L, uneven 5-bar gauge, ₹200 every 3–4 days, readings every fill. */
const JUPITER_PARTIAL: SimulatedRiderOptions = {
  seed: 1,
  economy: 50,
  ridingVariation: 0.12,
  tankCapacity: 5.1,
  habit: { kind: "partial", rupees: [200], everyDays: [3, 4] },
  days: 300,
  kmPerDay: 25,
  fullFillRecord: "set",
  gauge: { barsOutBelow: [0.6, 1.7, 2.9, 4.0, 4.6], reserveBelow: 0.6 },
  start: START,
};

/** Buys ₹500 now and then, fills to full every fourth time, never says which. */
const MIXED_UNKNOWN: SimulatedRiderOptions = {
  seed: 1,
  economy: 18,
  ridingVariation: 0.15,
  tankCapacity: 35,
  habit: { kind: "mixed", rupees: [500, 1000], everyDays: [4, 7], fullEvery: 4 },
  days: 330,
  kmPerDay: 45,
  fullFillRecord: "unknown",
  start: START,
};

describe("Drift: a steady rider never sees it", () => {
  for (const [name, options] of [
    ["full-filler", FULL_FILLER],
    ["Jupiter partial-filler with gauge readings", JUPITER_PARTIAL],
    ["mixed filler with unknown Full Fills", MIXED_UNKNOWN],
  ] as const) {
    for (const seed of [1, 2, 3]) {
      it(`${name}, seed ${seed}: no Drift and no rise after any Fill-Up`, () => {
        const { estimates } = estimatesAfterEachFill({ ...options, seed });
        estimates.forEach((e: FuelEstimate, i) => {
          assert.equal(e.drift, null, `Drift after fill ${i}`);
          assert.equal(e.rise, null, `rise after fill ${i}`);
        });
      });
    }
  }
});

describe("Drift: only a fall wholly more than 10%", () => {
  it("no Drift while the windows' true economy differs by 10% or less", () => {
    // An 8% fall plus riding noise: some windows' true economy really differs
    // by just over 10%, and only those may show Drift.
    let checked = 0;
    for (const seed of [1, 2, 3]) {
      const { rider, estimates } = estimatesAfterEachFill({
        ...FULL_FILLER,
        seed,
        economyChange: { fromDay: 120, factor: 0.92 },
      });
      estimates.forEach((e, i) => {
        const start = i + 1 - e.windowFillCount;
        if (start + 1 < 8) return assert.equal(e.drift, null, `fill ${i}: no whole previous window`);
        const trueChange = rider.typicalEconomyAt(i)! / rider.typicalEconomyAt(start)! - 1;
        if (trueChange >= -0.1) {
          checked++;
          assert.equal(e.drift, null, `seed ${seed}, fill ${i}: Drift at a true ${trueChange}`);
        }
      });
    }
    assert.ok(checked > 40);
  });

  it("a quiet rider whose economy falls 8% never shows Drift", () => {
    for (const seed of [1, 2, 3]) {
      const { estimates } = estimatesAfterEachFill({
        ...FULL_FILLER,
        seed,
        ridingVariation: 0.05,
        economyChange: { fromDay: 120, factor: 0.92 },
      });
      estimates.forEach((e, i) => assert.equal(e.drift, null, `seed ${seed}: Drift after fill ${i}`));
    }
  });

  it("a 15% fall whose ranges overlap (partial fills, no anchors) gives no Drift", () => {
    // The hatchback topped up ₹500 a week, never full, no gauge: it stays wide.
    const { estimates } = estimatesAfterEachFill({
      seed: 11,
      economy: 18,
      ridingVariation: 0.12,
      tankCapacity: 35,
      habit: { kind: "partial", rupees: [500], everyDays: [6, 8] },
      days: 330,
      kmPerDay: 12,
      fullFillRecord: "unknown",
      start: START,
      economyChange: { fromDay: 120, factor: 0.85 },
    });
    assert.equal(estimates.at(-1)!.stage, "wide");
    estimates.forEach((e, i) => assert.equal(e.drift, null, `Drift after fill ${i}`));
  });

  it("a 15% rise gives a quiet positive note, never Drift", () => {
    const { estimates } = estimatesAfterEachFill({
      ...FULL_FILLER,
      economyChange: { fromDay: 120, factor: 1.15 },
    });
    estimates.forEach((e, i) => assert.equal(e.drift, null, `Drift after fill ${i}`));
    const rise = estimates.find((e) => e.rise !== null)?.rise;
    assert.ok(rise, "the rise never showed");
    assert.ok(rise.change > 0.1);
    assert.ok(dayOf(rise.since) >= 100);
  });
});

describe("Drift on the fleet insights card", () => {
  const cardsAfterFill = (options: SimulatedRiderOptions, index: number) => {
    const rider = simulateRider(options);
    const fillUps = rider.fillUps.slice(0, index + 1);
    return computeFleetAnalytics({
      vehicles: [rider.vehicle],
      fillUps,
      activeVehicleId: rider.vehicle.id,
      now: new Date(fillUps.at(-1)!.loggedAt),
    }).insights;
  };

  it("reads the fall, its month and what to check, right after the economy card", () => {
    // Fill 22 (28 September): this window began 2 July and runs about 13%
    // below the 90 days before it.
    const cards = cardsAfterFill({ ...FULL_FILLER, economyChange: { fromDay: 120, factor: 0.85 } }, 22);
    const index = cards.findIndex((c) => c.id === "drift");
    assert.equal(cards[index - 1]?.id, "economy-range");
    assert.deepEqual(
      { ...cards[index] },
      {
        id: "drift",
        title: "Drift",
        metric: "Down ~13%",
        detail: "Economy down ~13% since July: tyre pressure, chain or air filter worth a look",
        tone: "warning",
        category: "efficiency",
      }
    );
  });

  it("a rise gets only a quiet positive note", () => {
    // Fill 19 (24 September): about 17% above the window before 2 July.
    const cards = cardsAfterFill({ ...FULL_FILLER, economyChange: { fromDay: 120, factor: 1.15 } }, 19);
    assert.equal(cards.some((c) => c.id === "drift"), false);
    assert.deepEqual(
      { ...cards.find((c) => c.id === "economy-rise") },
      {
        id: "economy-rise",
        title: "Economy Up",
        metric: "Up ~17%",
        detail: "Economy up ~17% since July",
        tone: "positive",
        category: "efficiency",
      }
    );
  });

  it("a steady rider gets neither card", () => {
    const cards = cardsAfterFill(FULL_FILLER, 22);
    assert.ok(cards.some((c) => c.id === "economy-range"));
    assert.equal(cards.some((c) => c.id === "drift" || c.id === "economy-rise"), false);
  });
});
