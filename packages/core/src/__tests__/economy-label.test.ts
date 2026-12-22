import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  NO_ECONOMY_LABEL,
  economyRangeLabel,
  economyShiftLabel,
  formatEconomyFigure,
} from "../economy-label.ts";
import type { FuelEstimate } from "../types.ts";

function makeEstimate(overrides: Partial<FuelEstimate>): FuelEstimate {
  return {
    stage: "none",
    economyRange: null,
    windowFillCount: 0,
    drift: null,
    rise: null,
    ...overrides,
  } as FuelEstimate;
}

describe("formatEconomyFigure", () => {
  it("rounds to whole numbers from 10 up and keeps one decimal below 10", () => {
    assert.equal(formatEconomyFigure(9.94), "9.9");
    assert.equal(formatEconomyFigure(9.96), "10");
    assert.equal(formatEconomyFigure(10), "10");
    assert.equal(formatEconomyFigure(42.4), "42");
    assert.equal(formatEconomyFigure(42.6), "43");
  });

  it("supports a custom wholeFrom threshold", () => {
    assert.equal(formatEconomyFigure(0.9, 1), "0.9");
    assert.equal(formatEconomyFigure(0.94, 1), "0.9");
    assert.equal(formatEconomyFigure(0.96, 1), "1");
    assert.equal(formatEconomyFigure(1, 1), "1");
    assert.equal(formatEconomyFigure(3.4, 1), "3");
  });
});

describe("economyRangeLabel", () => {
  it("shows '--' muted when stage is none and no claimed figure is available", () => {
    assert.deepEqual(economyRangeLabel(undefined, null), {
      value: NO_ECONOMY_LABEL,
      spread: null,
      note: null,
      muted: true,
    });
    assert.deepEqual(economyRangeLabel(makeEstimate({ stage: "none" }), 0), {
      value: NO_ECONOMY_LABEL,
      spread: null,
      note: null,
      muted: true,
    });
  });

  it("shows muted claimed figure when stage is none and claimedEconomy is positive", () => {
    assert.deepEqual(economyRangeLabel(makeEstimate({ stage: "none" }), 50.4), {
      value: "~50",
      spread: null,
      note: "claimed for this model",
      muted: true,
    });
  });

  it("formats wide stage with range and learning fill count", () => {
    const estimate = makeEstimate({
      stage: "wide",
      windowFillCount: 3,
      economyRange: { low: 30.2, middle: 40, high: 49.8, halfWidth: 9.8 },
    });
    assert.deepEqual(economyRangeLabel(estimate, 50), {
      value: "30–50",
      spread: null,
      note: "learning · 3 fills",
      muted: false,
    });
  });

  it("formats narrow stage and clamps tiny spreads to ± 0.1 (never ± 0.0)", () => {
    const normal = makeEstimate({
      stage: "narrow",
      windowFillCount: 6,
      economyRange: { low: 39, middle: 42.2, high: 45, halfWidth: 3.1 },
    });
    assert.deepEqual(economyRangeLabel(normal, null), {
      value: "42",
      spread: "± 3",
      note: null,
      muted: false,
    });

    const tiny = makeEstimate({
      stage: "narrow",
      windowFillCount: 6,
      economyRange: { low: 41.99, middle: 42, high: 42.01, halfWidth: 0.01 },
    });
    assert.deepEqual(economyRangeLabel(tiny, null), {
      value: "42",
      spread: "± 0.1",
      note: null,
      muted: false,
    });
  });
});

describe("economyShiftLabel", () => {
  it("returns null when neither drift nor rise is present", () => {
    assert.equal(economyShiftLabel(undefined), null);
    assert.equal(economyShiftLabel(makeEstimate({ drift: null, rise: null })), null);
  });

  it("formats drift warning using a mid-month timestamp", () => {
    const label = economyShiftLabel(
      makeEstimate({
        drift: { change: -0.12, since: "2026-10-15T12:00:00Z" } as FuelEstimate["drift"],
      })
    );
    assert.deepEqual(label, {
      kind: "drift",
      title: "Drift",
      tone: "warning",
      headline: "Down ~12%",
      sentence:
        "Economy down ~12% since October: tyre pressure, chain or air filter worth a look",
    });
  });

  it("formats positive rise wording using a mid-month timestamp", () => {
    const label = economyShiftLabel(
      makeEstimate({
        rise: { change: 0.08, since: "2026-05-15T12:00:00Z" } as FuelEstimate["rise"],
      })
    );
    assert.deepEqual(label, {
      kind: "rise",
      title: "Economy Up",
      tone: "positive",
      headline: "Up ~8%",
      sentence: "Economy up ~8% since May",
    });
  });
});
