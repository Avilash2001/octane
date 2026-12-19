/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BUNDLED_RATE_SHEET,
  computeVehicleAnalytics,
  resolveLocalFuelPriceQuote,
  type FillUp,
  type LocalFuelPriceQuote,
  type Vehicle,
} from "@octane/core";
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
      rateSheet: BUNDLED_RATE_SHEET,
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

  /** The Vehicle's analytics once `fillUp` is saved after `previous`. */
  const after = (fillUp: FillUp, previous: FillUp = PREVIOUS) =>
    computeVehicleAnalytics(CRETA, [previous, fillUp]);

  it("leads with the distance and the money saved, never a per-fill economy after a partial", () => {
    // ₹3,800 for 40 L reads as an asked-for amount: not a Full Fill.
    const verdict = buildPeakEndVerdict({
      vehicle: CRETA,
      fillUp: sealed,
      previousFillUp: PREVIOUS,
      analytics: after(sealed),
    });
    assert.deepEqual(verdict.economy, {
      value: "--",
      unit: "km/L",
      caption: "520 km since the last Fill-Up. Exact only between two Full Fills",
    });
    assert.deepEqual(verdict.benchmark, {
      tone: "savings",
      headline: "₹200.00 saved",
      caption: "5.0% below the Local Benchmark Price",
    });
    assert.equal(verdict.summary, "40.0 L • ₹3,800.00 • ₹95.00/L");
  });

  it("shows the Interval's exact economy between two Full Fills", () => {
    const full = { ...sealed, fullFill: "full" as const };
    const previous = { ...PREVIOUS, fullFill: "full" as const };
    const verdict = buildPeakEndVerdict({
      vehicle: CRETA,
      fillUp: full,
      previousFillUp: previous,
      analytics: after(full, previous),
    });
    assert.deepEqual(verdict.economy, {
      value: "13.0",
      unit: "km/L",
      caption: "between two Full Fills, across a 520 km Interval",
    });
  });

  it("calls out the premium paid above the benchmark", () => {
    const verdict = buildPeakEndVerdict({
      vehicle: CRETA,
      fillUp: { ...sealed, totalCost: 4100 },
      previousFillUp: PREVIOUS,
      analytics: null,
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
      analytics: null,
    });
    assert.deepEqual(verdict.benchmark, {
      tone: "par",
      headline: "Right on the money",
      caption: "At the Local Benchmark Price",
    });
  });

  it("sets a baseline for the first Fill-Up and skips a missing benchmark", () => {
    const verdict = buildPeakEndVerdict({
      vehicle: CRETA,
      fillUp: { ...sealed, localBenchmarkPrice: undefined },
      previousFillUp: null,
      analytics: null,
    });
    assert.deepEqual(verdict.economy, {
      value: "--",
      unit: "km/L",
      caption: "Baseline set. Interval economy unlocks at your next Fill-Up",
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
