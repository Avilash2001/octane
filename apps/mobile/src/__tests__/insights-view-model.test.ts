/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeVehicleAnalytics,
  resolveLocalFuelPriceQuote,
  type FillUp,
  type LocalFuelPriceQuote,
  type Vehicle,
} from "@octane/core";
import { RATE_SHEET_10_DEC } from "./rate-sheet-fixture.ts";
import {
  buildBenchmarkCityOptions,
  buildBenchmarkQuoteRows,
  buildCadenceSummary,
  buildEconomySeries,
  buildFuelVariantBreakdown,
  buildPricesCheckedLine,
  buildPumpVsBenchmark,
  buildSpendSeries,
} from "../view-models/insights-view-model.ts";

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

function fill(partial: Partial<FillUp> & Pick<FillUp, "id" | "odometer" | "loggedAt">): FillUp {
  return {
    vehicleId: "veh-1",
    fuelAmount: 40,
    totalCost: 4000,
    fuelVariant: "petrol_normal",
    createdAt: partial.loggedAt,
    updatedAt: partial.loggedAt,
    ...partial,
  };
}

const FILL_UPS: FillUp[] = [
  fill({ id: "f1", odometer: 18000, loggedAt: "2026-01-10T10:00:00.000Z", localBenchmarkPrice: 100 }),
  fill({ id: "f2", odometer: 18500, loggedAt: "2026-01-20T10:00:00.000Z", fuelAmount: 40, totalCost: 3960, localBenchmarkPrice: 100 }),
  fill({
    id: "f3",
    odometer: 19100,
    loggedAt: "2026-02-05T10:00:00.000Z",
    fuelAmount: 30,
    totalCost: 3300,
    fuelVariant: "petrol_xp95",
  }),
];

const NOW = new Date("2026-02-08T10:00:00.000Z");
const ANALYTICS = computeVehicleAnalytics(CRETA, FILL_UPS, NOW);

function quote(partial: Partial<LocalFuelPriceQuote> = {}): LocalFuelPriceQuote {
  return {
    variant: "petrol_normal",
    pricePerLiter: 102.92,
    pricePerGallon: 389.59,
    // Stale display unit from a gallon Vehicle that refreshed last.
    pricePerDisplayUnit: 389.59,
    currency: "INR",
    regionLabel: "Bengaluru, IN",
    countryCode: "IN",
    source: "rate-sheet",
    rateKind: "manual",
    updatedAt: "2026-02-08T10:00:00.000Z",
    ...partial,
  };
}

describe("buildEconomySeries", () => {
  it("emits one readout per measurable Interval, oldest first", () => {
    const series = buildEconomySeries(CRETA, ANALYTICS.intervals);
    assert.deepEqual(
      series.readouts.map((r) => r.id),
      ["f2", "f3"]
    );
    const [first, second] = series.readouts;
    assert.equal(first!.valueLabel, "12.5");
    assert.equal(first!.unitLabel, "km/L");
    assert.equal(first!.detailLabel, "+500 km · 10d");
    assert.equal(second!.valueLabel, "20.0");
    assert.match(first!.accessibilityLabel, /12\.5 km\/L over 500 km in 10d/);
  });

  it("skips Intervals without a fuel economy", () => {
    const [iv] = ANALYTICS.intervals;
    const series = buildEconomySeries(CRETA, [{ ...iv!, fuelEconomy: null }]);
    assert.deepEqual(series.readouts, []);
  });

  it("uses the Vehicle's own economy unit", () => {
    const imperial: Vehicle = { ...CRETA, distanceUnit: "mi", volumeUnit: "gal", currency: "USD" };
    const series = buildEconomySeries(imperial, ANALYTICS.intervals);
    assert.equal(series.readouts[0]!.unitLabel, "MPG");
    assert.match(series.readouts[0]!.detailLabel, /^\+500 mi/);
  });
});

describe("buildSpendSeries", () => {
  it("keeps the latest months, oldest first, with fill counts and volume", () => {
    const series = buildSpendSeries(CRETA, ANALYTICS.spendByMonth);
    assert.deepEqual(series.axisLabels, ["Jan", "Feb"]);
    assert.equal(series.readouts[0]!.valueLabel, "₹7,960");
    assert.equal(series.readouts[0]!.dateLabel, "Jan 2026");
    assert.equal(series.readouts[0]!.detailLabel, "2 Fill-Ups · 80.0 L");
    assert.equal(series.readouts[1]!.detailLabel, "1 Fill-Up · 30.0 L");
  });

  it("caps to the most recent months", () => {
    const months = Array.from({ length: 9 }, (_, i) => ({
      monthKey: `2025-${String(i + 1).padStart(2, "0")}`,
      label: `L${i + 1}`,
      totalSpent: 100 * (i + 1),
      totalFuel: 1,
      fillCount: 1,
      avgPricePerUnit: 100,
    }));
    const series = buildSpendSeries(CRETA, months.reverse());
    assert.deepEqual(series.axisLabels, ["Apr", "May", "Jun", "Jul", "Aug", "Sep"]);
  });
});

describe("buildCadenceSummary", () => {
  it("formats cadence, daily burn and time since the last Fill-Up", () => {
    const cells = buildCadenceSummary(CRETA, ANALYTICS);
    assert.deepEqual(
      cells.map((c) => [c.key, c.label]),
      [
        ["cadence", "Fill-Up Cadence"],
        ["dailyBurn", "Daily Fuel Burn"],
        ["sinceLastFillUp", "Since Last Fill-Up"],
      ]
    );
    assert.equal(cells[0]!.value, "13.0d");
    assert.equal(cells[2]!.value, "3d");
  });

  it("falls back to placeholders before there is an Interval", () => {
    const single = computeVehicleAnalytics(CRETA, FILL_UPS.slice(0, 1), NOW);
    const cells = buildCadenceSummary(CRETA, single);
    assert.equal(cells[0]!.value, "--");
    assert.equal(cells[0]!.caption, "needs 2 Fill-Ups");
  });
});

describe("buildFuelVariantBreakdown", () => {
  it("lists fill count, volume and average Pump Unit Price per grade", () => {
    const rows = buildFuelVariantBreakdown(CRETA, ANALYTICS);
    const petrol = rows.find((r) => r.variant === "petrol_normal")!;
    const xp95 = rows.find((r) => r.variant === "petrol_xp95")!;
    assert.equal(petrol.label, "Petrol");
    assert.equal(petrol.fillCountLabel, "2 Fill-Ups");
    assert.equal(petrol.volumeLabel, "80.0 L");
    assert.equal(petrol.avgPumpUnitPriceLabel, "₹99.50/L");
    assert.equal(xp95.fillCountLabel, "1 Fill-Up");
    assert.equal(xp95.avgPumpUnitPriceLabel, "₹110.00/L");
    assert.equal(xp95.economyLabel, "20.0 km/L");
    assert.ok(Math.abs(petrol.volumeShare + xp95.volumeShare - 1) < 1e-9);
  });
});

describe("buildPumpVsBenchmark", () => {
  it("reports lifetime savings against the stored Local Benchmark Price", () => {
    const model = buildPumpVsBenchmark(CRETA, ANALYTICS)!;
    assert.equal(model.tone, "saving");
    assert.equal(model.headline, "Saved ₹40.00");
    assert.equal(model.fillsLabel, "2 Fill-Ups benchmarked");
    assert.match(model.detail, /₹99\.50\/L vs Local Benchmark Price ₹100\.00\/L/);
  });

  it("is null without benchmarked Fill-Ups", () => {
    const plain = FILL_UPS.map(({ localBenchmarkPrice: _omit, ...f }) => f);
    const analytics = computeVehicleAnalytics(CRETA, plain, NOW);
    assert.equal(buildPumpVsBenchmark(CRETA, analytics), null);
  });
});

describe("buildBenchmarkQuoteRows", () => {
  it("prices every quoted Fuel Variant in the requested volume unit", () => {
    const quotes = { petrol_normal: quote(), diesel_normal: quote({ variant: "diesel_normal", pricePerLiter: 89.02, pricePerGallon: 336.98 }) };
    const litres = buildBenchmarkQuoteRows("L", quotes);
    assert.deepEqual(
      litres.map((r) => [r.label, r.priceLabel]),
      [
        ["Petrol", "₹102.92/L"],
        ["Diesel", "₹89.02/L"],
      ]
    );
    assert.equal(buildBenchmarkQuoteRows("gal", quotes)[0]!.priceLabel, "₹389.59/gal");
  });

  it("labels Rate Sheet rows by their rate kind", () => {
    const quotes = {
      petrol_normal: quote({ rateKind: "published" }),
      petrol_xp95: quote({ variant: "petrol_xp95", rateKind: "estimated" }),
      diesel_normal: quote({ variant: "diesel_normal", rateKind: "derived" }),
      cng: quote({ variant: "cng", rateKind: "manual" }),
    };
    assert.deepEqual(
      buildBenchmarkQuoteRows("L", quotes).map((r) => [r.variant, r.sourceLabel, r.sourceAccessibilityLabel]),
      [
        ["petrol_normal", "PPAC", "published by PPAC"],
        ["petrol_xp95", "Estimated", "estimated"],
        ["diesel_normal", "Estimated", "estimated"],
        ["cng", "Checked by hand", "checked by hand"],
      ]
    );
  });

  it("labels every Benchmark City's CNG row Checked by hand", () => {
    for (const { city } of RATE_SHEET_10_DEC.cities) {
      const cng = resolveLocalFuelPriceQuote({
        variant: "cng",
        rateSheet: RATE_SHEET_10_DEC,
        countryCode: "IN",
        regionLabel: `${city}, IN`,
        volumeUnit: "L",
      });
      assert.equal(buildBenchmarkQuoteRows("L", { cng })[0]!.sourceLabel, "Checked by hand", city);
    }
  });

  it("keeps the baseline and own-Fill-Up labels outside India", () => {
    const quotes = {
      petrol_normal: quote({ source: "regional-index", rateKind: "estimated", countryCode: "US" }),
      diesel_normal: quote({ variant: "diesel_normal", source: "community-cache", rateKind: "estimated", countryCode: "US" }),
    };
    assert.deepEqual(
      buildBenchmarkQuoteRows("L", quotes).map((r) => r.sourceLabel),
      ["Regional estimate", "Local Fill-Ups"]
    );
  });
});

describe("buildPricesCheckedLine", () => {
  // The test sheet was checked at 2026-12-11T00:00Z, 05:30 on 11 Dec in India.
  const CHECKED = Date.parse(RATE_SHEET_10_DEC.checkedAt);
  const DAY = 86_400_000;

  it("credits the source with the day the sheet was checked", () => {
    const line = buildPricesCheckedLine(RATE_SHEET_10_DEC, "IN", new Date(CHECKED + 2 * DAY))!;
    assert.equal(line.tone, "fresh");
    assert.equal(line.text, "Prices checked 11 Dec · Source: PPAC");
    assert.match(line.accessibilityLabel, /^Fuel prices checked 11 Dec\. Source: PPAC \(Petroleum/);
  });

  it("dates the check as the day falls in India", () => {
    const sheet = { ...RATE_SHEET_10_DEC, checkedAt: "2026-12-14T20:00:00.000Z" };
    assert.equal(
      buildPricesCheckedLine(sheet, "IN", new Date("2026-12-15T06:00:00.000Z"))!.text,
      "Prices checked 15 Dec · Source: PPAC"
    );
  });

  it("warns exactly when the sheet was checked more than 7 days ago", () => {
    const atSevenDays = buildPricesCheckedLine(RATE_SHEET_10_DEC, "IN", new Date(CHECKED + 7 * DAY))!;
    assert.equal(atSevenDays.tone, "fresh");
    const justOver = buildPricesCheckedLine(RATE_SHEET_10_DEC, "IN", new Date(CHECKED + 7 * DAY + 1))!;
    assert.equal(justOver.tone, "stale");
    assert.equal(justOver.text, "Prices last checked 11 Dec, may be out of date · Source: PPAC");
    assert.match(justOver.accessibilityLabel, /^Warning: fuel prices last checked 11 Dec, may be out of date\./);
  });

  it("adds the year when the check was in an earlier year", () => {
    const line = buildPricesCheckedLine(RATE_SHEET_10_DEC, "IN", new Date("2027-01-20T00:00:00.000Z"))!;
    assert.equal(line.text, "Prices last checked 11 Dec 2026, may be out of date · Source: PPAC");
  });

  it("gives no PPAC credit where benchmarks come from a static baseline", () => {
    for (const code of ["US", "AE", "SG", "GB"]) {
      assert.equal(buildPricesCheckedLine(RATE_SHEET_10_DEC, code, new Date(CHECKED)), null, code);
    }
  });
});

describe("buildBenchmarkCityOptions", () => {
  it("marks the city named by the region label", () => {
    const active = buildBenchmarkCityOptions(RATE_SHEET_10_DEC, "Pune, IN").filter((c) => c.isActive);
    assert.deepEqual(active.map((c) => c.city), ["Pune"]);
  });

  it("marks the state's benchmark city when only the state matches", () => {
    const active = buildBenchmarkCityOptions(RATE_SHEET_10_DEC, "Nagpur, Maharashtra").filter((c) => c.isActive);
    assert.deepEqual(active.map((c) => c.city), ["Mumbai"]);
  });

  it("marks nothing outside the Indian city list", () => {
    assert.deepEqual(buildBenchmarkCityOptions(RATE_SHEET_10_DEC, "Singapore").filter((c) => c.isActive), []);
  });

  it("understands legacy city names", () => {
    assert.ok(buildBenchmarkCityOptions(RATE_SHEET_10_DEC, "Bangalore Urban").find((c) => c.city === "Bengaluru")!.isActive);
    assert.ok(buildBenchmarkCityOptions(RATE_SHEET_10_DEC, "Gurgaon, Haryana").find((c) => c.city === "Gurugram")!.isActive);
  });
});
