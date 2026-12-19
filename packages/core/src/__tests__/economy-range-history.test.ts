import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeEconomyRangeHistory, computeFuelEstimate } from "../fuel-estimate.ts";
import { simulateRider } from "./helpers/simulated-rider.ts";

describe("Economy Range history: the range as it stood after each Fill-Up", () => {
  const rider = simulateRider({
    seed: 3,
    economy: 45,
    ridingVariation: 0.12,
    tankCapacity: 5.1,
    habit: { kind: "mixed", rupees: [200], everyDays: [3, 4], fullEvery: 4 },
    days: 60,
    kmPerDay: 25,
    fullFillRecord: "set",
  });

  it("is one step per Fill-Up, each the engine's answer for the history up to that fill", () => {
    const history = computeEconomyRangeHistory(rider.vehicle, rider.fillUps);

    assert.equal(history.length, rider.fillUps.length);
    history.forEach((step, i) => {
      assert.equal(step.fillUpId, rider.fillUps[i]!.id);
      assert.equal(step.loggedAt, rider.fillUps[i]!.loggedAt);
      assert.deepEqual(
        step.estimate,
        computeFuelEstimate(rider.vehicle, rider.fillUps.slice(0, i + 1))
      );
    });
  });

  it("narrows as Anchors accumulate", () => {
    const history = computeEconomyRangeHistory(rider.vehicle, rider.fillUps);
    const shares = history
      .map((step) => step.estimate.economyRange)
      .filter((range) => range !== null)
      .map((range) => range.halfWidth / range.middle);

    assert.ok(shares.length >= 8, `only ${shares.length} steps have a range`);
    assert.ok(
      shares.at(-1)! < shares[0]! / 2,
      `first ±${(shares[0]! * 100).toFixed(1)}%, last ±${(shares.at(-1)! * 100).toFixed(1)}%`
    );
    assert.equal(history[0]!.estimate.stage, "none");
    assert.equal(history.at(-1)!.estimate.stage, "narrow");
  });

  it("can keep only the latest steps, still solved over the whole history before each", () => {
    const all = computeEconomyRangeHistory(rider.vehicle, rider.fillUps);
    const latest = computeEconomyRangeHistory(rider.vehicle, rider.fillUps, { maxSteps: 5 });

    assert.deepEqual(latest, all.slice(-5));
  });

  it("follows tank order, ignores deleted Fill-Ups and other Vehicles", () => {
    const shuffled = [...rider.fillUps].reverse();
    const deleted = { ...rider.fillUps[2]!, deletedAt: "2026-12-01T00:00:00.000Z" };
    const other = { ...rider.fillUps[3]!, id: "other", vehicleId: "someone-else" };
    const fills = shuffled.map((f) => (f.id === deleted.id ? deleted : f)).concat(other);

    const history = computeEconomyRangeHistory(rider.vehicle, fills);

    assert.deepEqual(
      history.map((step) => step.fillUpId),
      rider.fillUps.filter((f) => f.id !== deleted.id).map((f) => f.id)
    );
  });
});
