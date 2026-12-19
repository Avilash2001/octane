/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeFuelEstimate,
  resolveLocalFuelPriceQuote,
  type FillUp,
  type LocalFuelPriceQuote,
  type Vehicle,
} from "@octane/core";
import { RATE_SHEET_10_DEC } from "./rate-sheet-fixture.ts";
import {
  buildLiveReadout,
  buildPeakEndVerdict,
  fillUpBefore,
  gaugeRowMarks,
  prefillFullFill,
  validateFillUpInputs,
} from "../view-models/log-fill-up-view-model.ts";

const CRETA: Vehicle = {
  id: "veh-1",
  name: "Daily Creta",
  distanceUnit: "km",
  volumeUnit: "L",
  currency: "INR",
  defaultFuelVariant: "petrol_normal",
  accentColor: "#F59E0B",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const PREVIOUS: FillUp = {
  id: "fill-1",
  vehicleId: "veh-1",
  fuelAmount: 35,
  totalCost: 3500,
  odometer: 18000,
  fuelVariant: "petrol_normal",
  loggedAt: "2026-01-10T10:00:00.000Z",
  createdAt: "2026-01-10T10:00:00.000Z",
  updatedAt: "2026-01-10T10:00:00.000Z",
};

function quote(partial: Partial<LocalFuelPriceQuote> = {}): LocalFuelPriceQuote {
  return {
    variant: "petrol_normal",
    pricePerLiter: 100,
    pricePerGallon: 378.54,
    // Deliberately stale: priced for a gallon Vehicle that refreshed last.
    pricePerDisplayUnit: 378.54,
    currency: "INR",
    regionLabel: "Bengaluru, IN",
    countryCode: "IN",
    source: "rate-sheet",
    rateKind: "manual",
    updatedAt: "2026-01-20T00:00:00.000Z",
    ...partial,
  };
}

describe("buildLiveReadout", () => {
  it("shows the Pump Unit Price once fuel and cost are valid", () => {
    const readout = buildLiveReadout({
      vehicle: CRETA,
      fuel: "40",
      cost: "3800",
      odometer: "",
      previousFillUp: PREVIOUS,
      quote: quote(),
    });
    assert.equal(readout.pumpUnitPrice.value, "₹95.00");
    assert.equal(readout.pumpUnitPrice.unit, "/L");
  });

  it("compares the Pump Unit Price against the benchmark in the Vehicle's volume unit", () => {
    const readout = buildLiveReadout({
      vehicle: CRETA,
      fuel: "40",
      cost: "3800",
      odometer: "",
      previousFillUp: PREVIOUS,
      quote: quote(),
    });
    assert.deepEqual(readout.benchmark, {
      priceLabel: "₹100.00/L",
      deltaLabel: "5.0% below",
      tone: "savings",
    });
  });

  it("flags a premium when paying above the Local Benchmark Price", () => {
    const readout = buildLiveReadout({
      vehicle: CRETA,
      fuel: "40",
      cost: "4100",
      odometer: "",
      previousFillUp: PREVIOUS,
      quote: quote(),
    });
    assert.equal(readout.benchmark?.deltaLabel, "2.5% above");
    assert.equal(readout.benchmark?.tone, "premium");
  });

  it("shows the benchmark price without a delta until the Pump Unit Price is known", () => {
    const readout = buildLiveReadout({
      vehicle: CRETA,
      fuel: "40",
      cost: "",
      odometer: "",
      previousFillUp: PREVIOUS,
      quote: quote(),
    });
    assert.deepEqual(readout.benchmark, {
      priceLabel: "₹100.00/L",
      deltaLabel: null,
      tone: "neutral",
    });
  });

  it("skips the delta when the local quote is in another currency", () => {
    const readout = buildLiveReadout({
      vehicle: CRETA,
      fuel: "40",
      cost: "3800",
      odometer: "",
      previousFillUp: PREVIOUS,
      quote: quote({ currency: "USD", pricePerLiter: 1.2 }),
    });
    assert.deepEqual(readout.benchmark, {
      priceLabel: "$1.20/L",
      deltaLabel: null,
      tone: "neutral",
    });
  });

  it("has no benchmark when no local quote is available", () => {
    const readout = buildLiveReadout({
      vehicle: CRETA,
      fuel: "40",
      cost: "3800",
      odometer: "",
      previousFillUp: PREVIOUS,
      quote: undefined,
    });
    assert.equal(readout.benchmark, null);
  });

  // Issue #20: a Delhi-area driver paying well over ₹100/L saw a ~₹95 benchmark,
  // the table's pre-May-2026 rate.
  it("benchmarks against the Benchmark City's current pump rate", () => {
    const delhiPetrol = resolveLocalFuelPriceQuote({
      variant: "petrol_normal",
      rateSheet: RATE_SHEET_10_DEC,
      countryCode: "IN",
      regionLabel: "Delhi, IN",
      volumeUnit: "L",
    });
    const readout = buildLiveReadout({
      vehicle: CRETA,
      fuel: "10",
      cost: "1080",
      odometer: "",
      previousFillUp: PREVIOUS,
      quote: delhiPetrol,
    });
    assert.deepEqual(readout.benchmark, {
      priceLabel: "₹102.12/L",
      deltaLabel: "5.8% above",
      tone: "premium",
    });
  });
});

describe("buildLiveReadout Interval", () => {
  const base = {
    vehicle: CRETA,
    fuel: "",
    cost: "",
    previousFillUp: PREVIOUS,
    quote: quote(),
  };

  it("shows the distance driven since the previous Fill-Up", () => {
    const readout = buildLiveReadout({ ...base, odometer: "18520" });
    assert.deepEqual(readout.interval, { value: "+520 km", note: null });
  });

  it("asks for an odometer above the previous reading when it is not", () => {
    const readout = buildLiveReadout({ ...base, odometer: "17990" });
    assert.deepEqual(readout.interval, {
      value: "--",
      note: "Last odometer 18,000 km",
    });
  });

  it("marks the first Fill-Up of a Vehicle as the baseline", () => {
    const readout = buildLiveReadout({
      ...base,
      odometer: "18520",
      previousFillUp: null,
    });
    assert.deepEqual(readout.interval, { value: "--", note: "Baseline Fill-Up" });
  });
});

describe("validateFillUpInputs", () => {
  it("returns the parsed Fill-Up values when every input is valid", () => {
    const result = validateFillUpInputs(
      { fuel: "40.5", cost: "3800", odometer: "18520" },
      { submitted: true }
    );
    assert.deepEqual(result.errors, {});
    assert.deepEqual(result.values, {
      fuelAmount: 40.5,
      totalCost: 3800,
      odometer: 18520,
    });
  });

  it("accepts a comma as the decimal separator", () => {
    const result = validateFillUpInputs(
      { fuel: "40,5", cost: "3800", odometer: "18520" },
      { submitted: true }
    );
    assert.equal(result.values?.fuelAmount, 40.5);
  });

  it("rejects zero and negative fuel or cost", () => {
    const result = validateFillUpInputs(
      { fuel: "0", cost: "-20", odometer: "18520" },
      { submitted: false }
    );
    assert.deepEqual(result.errors, {
      fuel: "Fuel must be more than 0",
      cost: "Cost must be more than 0",
    });
    assert.equal(result.values, null);
  });

  it("rejects non-numeric input", () => {
    const result = validateFillUpInputs(
      { fuel: "abc", cost: "12.3.4", odometer: "1e5x" },
      { submitted: false }
    );
    assert.deepEqual(result.errors, {
      fuel: "Numbers only",
      cost: "Numbers only",
      odometer: "Numbers only",
    });
  });

  it("guards an odometer at or below the previous Fill-Up when one is given", () => {
    const inputs = { fuel: "40", cost: "3800", odometer: "18000" };
    const result = validateFillUpInputs(inputs, {
      submitted: false,
      previousOdometer: 18000,
    });
    assert.deepEqual(result.errors, { odometer: "Must be above the last odometer" });
    assert.equal(result.values, null);
    assert.deepEqual(
      validateFillUpInputs(inputs, { submitted: false, previousOdometer: null }).errors,
      {}
    );
  });

  it("only flags empty inputs as required once the driver tries to seal", () => {
    const empty = { fuel: "", cost: " ", odometer: "" };
    assert.deepEqual(validateFillUpInputs(empty, { submitted: false }).errors, {});
    assert.deepEqual(validateFillUpInputs(empty, { submitted: true }).errors, {
      fuel: "Required",
      cost: "Required",
      odometer: "Required",
    });
  });
});

describe("buildPeakEndVerdict", () => {
  const sealed: FillUp = {
    ...PREVIOUS,
    id: "fill-2",
    fuelAmount: 40,
    totalCost: 3800,
    odometer: 18520,
    loggedAt: "2026-01-20T10:00:00.000Z",
    localBenchmarkPrice: 100,
  };

  // A 5 L scooter: filled full, 150 km, then 3 L (the worked example, 30–50 km/L).
  const SCOOTER: Vehicle = { ...CRETA, id: "veh-s", name: "Jupiter", tankCapacity: 5 };
  const scooterFill = (
    id: string,
    day: number,
    odometer: number,
    fuelAmount: number,
    fullFill: "full" | "partial"
  ): FillUp => ({
    ...PREVIOUS,
    id,
    vehicleId: SCOOTER.id,
    odometer,
    fuelAmount,
    totalCost: fuelAmount * 100,
    fullFill,
    loggedAt: `2026-01-${String(day).padStart(2, "0")}T10:00:00.000Z`,
  });
  const s1 = scooterFill("s1", 1, 1000, 4.2, "full");
  const s2 = scooterFill("s2", 4, 1150, 3, "partial");
  const s3 = scooterFill("s3", 8, 1300, 3.4, "full");
  const estimate = (fills: FillUp[]) => computeFuelEstimate(SCOOTER, fills);
  const verdictFor = (fillUp: FillUp, history: FillUp[], previousFillUp: FillUp | null = history.at(-1) ?? null) =>
    buildPeakEndVerdict({
      vehicle: SCOOTER,
      fillUp,
      previousFillUp,
      before: estimate(history),
      after: estimate([...history, fillUp]),
    });

  it("says the range narrowed, and that a Full Fill leaves the tank known to be full", () => {
    const verdict = verdictFor(s3, [s1, s2]);
    assert.deepEqual(verdict.range, {
      movement: "narrowed",
      value: "47",
      unit: "km/L",
      spread: "± 0.2",
      headline: "Narrowed to 47 km/L ± 0.2",
      caption: "Was 30–50 km/L before this Fill-Up. The tank is now known to be full.",
    });
  });

  it("says plainly when a partial fill widened the range", () => {
    const verdict = verdictFor(scooterFill("s4", 10, 1400, 2, "partial"), [s1, s2, s3]);
    assert.equal(verdict.range.movement, "widened");
    assert.equal(verdict.range.headline, "Widened to 45 km/L ± 3");
    assert.equal(verdict.range.caption, "Was 47 km/L ± 0.2 before this Fill-Up.");
  });

  it("says plainly when nothing changed", () => {
    const same = estimate([s1, s2, s3]);
    const verdict = buildPeakEndVerdict({
      vehicle: SCOOTER,
      fillUp: scooterFill("s4", 10, 1400, 2, "partial"),
      previousFillUp: s3,
      before: same,
      after: same,
    });
    assert.equal(verdict.range.movement, "unchanged");
    assert.equal(verdict.range.headline, "No change: still 47 km/L ± 0.2");
    assert.equal(verdict.range.caption, "This Fill-Up fits the range as it was.");
  });

  it("announces the first Economy Range", () => {
    const verdict = verdictFor(s2, [s1]);
    assert.deepEqual(verdict.range, {
      movement: "first",
      value: "30–50",
      unit: "km/L",
      spread: null,
      headline: "First Economy Range: 30–50 km/L",
      caption: "It narrows as Full Fills and Gauge Readings add up.",
    });
  });

  it("follows the stage rule: no range shows no figure, never a per-fill economy", () => {
    // ₹3,800 for 40 L reads as an asked-for amount; with no Tank Capacity
    // and no two Full Fills there is no range (stage none).
    const verdict = buildPeakEndVerdict({
      vehicle: CRETA,
      fillUp: sealed,
      previousFillUp: PREVIOUS,
      before: computeFuelEstimate(CRETA, [PREVIOUS]),
      after: computeFuelEstimate(CRETA, [PREVIOUS, sealed]),
    });
    assert.deepEqual(verdict.range, {
      movement: "none",
      value: "--",
      unit: "km/L",
      spread: null,
      headline: "No Economy Range yet",
      caption: "Still learning from your Fill-Ups.",
    });
  });

  it("sets a baseline on the first Fill-Up, noting a Full Fill", () => {
    const verdict = verdictFor(s1, [], null);
    assert.equal(verdict.range.headline, "No Economy Range yet");
    assert.equal(
      verdict.range.caption,
      "Baseline set. The Economy Range starts learning from your next Fill-Up. The tank is now known to be full."
    );
  });

  it("says so when this Fill-Up leaves no range where there was one", () => {
    // No Tank Capacity: two guessed Full Fills give a range; 39.83 L 10 km on
    // can't follow a full tank, so a guess goes, and with one Full Fill no range.
    const guessed = (id: string, odometer: number, loggedAt: string, fuelAmount: number, totalCost: number): FillUp => ({
      ...PREVIOUS, id, odometer, loggedAt, fuelAmount, totalCost, fullFill: undefined,
    });
    const history = [
      guessed("g1", 18000, "2026-01-10T10:00:00.000Z", 40.37, 4123.17),
      guessed("g2", 18500, "2026-01-20T10:00:00.000Z", 38.61, 3943.29),
    ];
    const fillUp: FillUp = { ...PREVIOUS, id: "g3", odometer: 18510, fuelAmount: 39.83, totalCost: 3983, fullFill: "partial", loggedAt: "2026-01-21T10:00:00.000Z" };
    const verdict = buildPeakEndVerdict({
      vehicle: CRETA,
      fillUp,
      previousFillUp: history[1]!,
      before: computeFuelEstimate(CRETA, history),
      after: computeFuelEstimate(CRETA, [...history, fillUp]),
    });
    assert.equal(verdict.range.movement, "lost");
    assert.equal(verdict.range.value, "--");
    assert.equal(verdict.range.headline, "No Economy Range for now");
    assert.equal(verdict.range.caption, "Was 13 km/L ± 0.1 before this Fill-Up.");
  });

  it("says what likely went wrong when this Fill-Up conflicts, and claims no full tank", () => {
    // Back at the last odometer with 3.4 L more: more added than there was room for.
    const verdict = verdictFor(scooterFill("s3", 8, 1150, 3.4, "full"), [s1, s2]);
    assert.equal(verdict.range.headline, "Narrowed to 23 km/L ± 0.1");
    assert.equal(
      verdict.range.caption,
      "Was 30–50 km/L before this Fill-Up. This Fill-Up conflicts with the ones before it: the odometer looks too low, or Tank Capacity may be too small."
    );
  });

  it("leads with the money saved against the benchmark", () => {
    const verdict = buildPeakEndVerdict({
      vehicle: CRETA,
      fillUp: sealed,
      previousFillUp: PREVIOUS,
      before: null,
      after: null,
    });
    assert.deepEqual(verdict.benchmark, {
      tone: "savings",
      headline: "₹200.00 saved",
      caption: "5.0% below the Local Benchmark Price",
    });
    assert.equal(verdict.summary, "40.0 L • ₹3,800.00 • ₹95.00/L");
  });

  it("calls out the premium paid above the benchmark", () => {
    const verdict = buildPeakEndVerdict({
      vehicle: CRETA,
      fillUp: { ...sealed, totalCost: 4100 },
      previousFillUp: PREVIOUS,
      before: null,
      after: null,
    });
    assert.deepEqual(verdict.benchmark, {
      tone: "premium",
      headline: "₹100.00 premium",
      caption: "2.5% above the Local Benchmark Price",
    });
  });

  it("reports par when the Pump Unit Price matches the benchmark", () => {
    const verdict = buildPeakEndVerdict({
      vehicle: CRETA,
      fillUp: { ...sealed, totalCost: 4000 },
      previousFillUp: PREVIOUS,
      before: null,
      after: null,
    });
    assert.deepEqual(verdict.benchmark, {
      tone: "par",
      headline: "Right on the money",
      caption: "At the Local Benchmark Price",
    });
  });

  it("skips a missing benchmark", () => {
    const verdict = buildPeakEndVerdict({
      vehicle: CRETA,
      fillUp: { ...sealed, localBenchmarkPrice: undefined },
      previousFillUp: null,
      before: null,
      after: null,
    });
    assert.equal(verdict.benchmark, null);
  });
});

describe("prefillFullFill", () => {
  it("reads a prepaid round cost as partial", () => {
    assert.equal(prefillFullFill({ fuel: "1.79", cost: "200" }), "partial");
  });

  it("reads an odd pump auto-stop amount as full", () => {
    assert.equal(prefillFullFill({ fuel: "4.73", cost: "487.23" }), "full");
  });

  it("reads round litres as partial", () => {
    assert.equal(prefillFullFill({ fuel: "2", cost: "205.68" }), "partial");
  });

  it("accepts a comma as the decimal separator", () => {
    assert.equal(prefillFullFill({ fuel: "4,73", cost: "487,23" }), "full");
  });

  it("stays partial until both amounts are typed", () => {
    assert.equal(prefillFullFill({ fuel: "", cost: "" }), "partial");
    assert.equal(prefillFullFill({ fuel: "4.73", cost: "" }), "partial");
    assert.equal(prefillFullFill({ fuel: "", cost: "487.23" }), "partial");
    assert.equal(prefillFullFill({ fuel: "abc", cost: "487.23" }), "partial");
  });
});

describe("gaugeRowMarks", () => {
  it("shows one mark per bar of a bar gauge", () => {
    const marks = gaugeRowMarks({ type: "bars", barCount: 5 });
    assert.deepEqual(
      marks?.map((m) => m.reading),
      [1, 2, 3, 4, 5]
    );
    assert.equal(marks?.[2]?.accessibilityLabel, "3 of 5 bars");
  });

  it("shows eighths for a needle gauge", () => {
    const marks = gaugeRowMarks({ type: "needle" });
    assert.deepEqual(
      marks?.map((m) => m.reading),
      [1, 2, 3, 4, 5, 6, 7, 8]
    );
    assert.equal(marks?.[3]?.accessibilityLabel, "4/8 tank");
  });

  it("has no row when the Vehicle has no gauge", () => {
    assert.equal(gaugeRowMarks(null), null);
    assert.equal(gaugeRowMarks(undefined), null);
  });
});

describe("fillUpBefore", () => {
  const at = (id: string, odometer: number, loggedAt: string, extra: Partial<FillUp> = {}) => ({
    ...PREVIOUS,
    id,
    odometer,
    loggedAt,
    ...extra,
  });

  it("finds the Vehicle's Fill-Up just below on the odometer, skipping deleted ones", () => {
    const edited = at("c", 18600, "2026-01-30T00:00:00.000Z");
    const fillUps = [
      at("a", 18000, "2026-01-10T00:00:00.000Z"),
      at("b", 18300, "2026-01-20T00:00:00.000Z"),
      at("gone", 18500, "2026-01-25T00:00:00.000Z", { deletedAt: "2026-01-26T00:00:00.000Z" }),
      at("other", 18550, "2026-01-25T00:00:00.000Z", { vehicleId: "veh-2" }),
      edited,
      at("d", 18900, "2026-02-05T00:00:00.000Z"),
    ];
    assert.equal(fillUpBefore(edited, fillUps)?.id, "b");
  });

  it("breaks an odometer tie by when each was logged", () => {
    const edited = at("c", 18300, "2026-01-20T00:00:00.000Z");
    const fillUps = [
      at("earlier", 18300, "2026-01-19T00:00:00.000Z"),
      edited,
      at("later", 18300, "2026-01-21T00:00:00.000Z"),
    ];
    assert.equal(fillUpBefore(edited, fillUps)?.id, "earlier");
  });

  it("has none for a Vehicle's first Fill-Up", () => {
    const edited = at("a", 18000, "2026-01-10T00:00:00.000Z");
    assert.equal(fillUpBefore(edited, [edited]), null);
  });
});
