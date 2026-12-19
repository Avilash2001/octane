/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeVehicleAnalytics,
  resolveLocalFuelPriceQuote,
  type FillUp,
  type GaugeCurve,
  type LocalFuelPriceQuote,
  type Vehicle,
  type VehicleAnalytics,
} from "@octane/core";
import { RATE_SHEET_10_DEC } from "./rate-sheet-fixture.ts";
import {
  buildBenchmarkCityOptions,
  buildBenchmarkQuoteRows,
  buildCadenceSummary,
  buildDriftNote,
  buildEconomyRangeReadout,
  buildEconomyBandSeries,
  buildFuelVariantBreakdown,
  buildGaugeCurve,
  buildPricesCheckedLine,
  buildPumpVsBenchmark,
  buildRidingVariation,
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
    fullFill: "full",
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

describe("buildEconomyBandSeries", () => {
  const SCOOTER: Vehicle = { ...CRETA, id: "veh-s", name: "Jupiter", tankCapacity: 5 };
  const scooterFill = (
    id: string,
    day: number,
    odometer: number,
    fuelAmount: number,
    fullFill: "full" | "partial"
  ) =>
    fill({
      id,
      vehicleId: "veh-s",
      odometer,
      fuelAmount,
      totalCost: fuelAmount * 100,
      fullFill,
      loggedAt: `2026-01-${String(day).padStart(2, "0")}T10:00:00.000Z`,
    });
  // The worked example (30–50 km/L), then two Full Fills pin it down.
  const NARROWING = [
    scooterFill("s1", 1, 1000, 4.2, "full"),
    scooterFill("s2", 4, 1150, 3, "partial"),
    scooterFill("s3", 8, 1300, 3.4, "full"),
    scooterFill("s4", 12, 1480, 4, "full"),
  ];

  it("steps through the Economy Range after each Fill-Up, narrowing as Anchors arrive", () => {
    const series = buildEconomyBandSeries(SCOOTER, NARROWING);

    // The first Fill-Up has no range yet (stage none): no band, so no step.
    assert.deepEqual(
      series.readouts.map((r) => [r.id, r.valueLabel, r.detailLabel]),
      [
        ["s2", "30–50", "learning · 2 fills"],
        ["s3", "47", "± 0.2 · Full Fill"],
        ["s4", "46", "± 0.1 · Full Fill"],
      ]
    );
    const widths = series.bands.map((band) => band!.high - band!.low);
    assert.ok(widths[0]! > 20 && widths[1]! < 0.5 && widths[2]! < widths[1]!, `${widths}`);
    assert.ok(Math.abs(series.bands[0]!.low - 30) < 1e-6);
    assert.deepEqual(series.axisLabels, ["4 Jan", "8 Jan", "12 Jan"]);
    assert.equal(series.readouts[0]!.unitLabel, "km/L");
    assert.equal(
      series.readouts[0]!.accessibilityLabel,
      "After the Fill-Up on 4 Jan: Economy Range 30 to 50 km/L, learning · 2 fills"
    );
    assert.equal(
      series.readouts[1]!.accessibilityLabel,
      "After the Fill-Up on 8 Jan, a Full Fill: Economy Range 47 km/L ± 0.2"
    );
  });

  it("shows no band at all while the stage is none", () => {
    const series = buildEconomyBandSeries(SCOOTER, NARROWING.slice(0, 1));
    assert.deepEqual(series, { readouts: [], axisLabels: [], bands: [] });
  });

  it("leaves a gap, not a band, where the range is lost after it began", () => {
    // No Tank Capacity: two guessed Full Fills give a range, then 39.83 L
    // 10 km on can't follow a full tank, so a guess goes and the range with it.
    const guessed = (id: string, odometer: number, loggedAt: string, fuelAmount: number, totalCost: number) =>
      fill({ id, odometer, loggedAt, fuelAmount, totalCost, fullFill: undefined });
    const series = buildEconomyBandSeries(CRETA, [
      guessed("g1", 18000, "2026-01-10T10:00:00.000Z", 40.37, 4123.17),
      guessed("g2", 18500, "2026-01-20T10:00:00.000Z", 38.61, 3943.29),
      fill({ id: "g3", odometer: 18510, loggedAt: "2026-01-21T10:00:00.000Z", fuelAmount: 39.83, fullFill: "partial" }),
    ]);
    assert.deepEqual(series.readouts.map((r) => r.id), ["g2", "g3"]);
    assert.equal(series.readouts[0]!.valueLabel, "13");
    const gapIndex = 1;
    assert.equal(series.bands[gapIndex], null);
    assert.equal(series.readouts[gapIndex]!.valueLabel, "--");
    assert.equal(series.readouts[gapIndex]!.detailLabel, "No Economy Range");
  });

  it("keeps only the latest steps of a long history", () => {
    const series = buildEconomyBandSeries(SCOOTER, NARROWING, 2);
    assert.deepEqual(series.readouts.map((r) => r.id), ["s3", "s4"]);
  });

  it("ignores another Vehicle's Fill-Ups and uses the Vehicle's own economy unit", () => {
    const imperial: Vehicle = { ...SCOOTER, distanceUnit: "mi", volumeUnit: "gal", currency: "USD" };
    const series = buildEconomyBandSeries(imperial, [...NARROWING, ...FILL_UPS]);
    assert.equal(series.readouts.length, 3);
    assert.equal(series.readouts[0]!.unitLabel, "MPG");
  });
});

describe("buildEconomyRangeReadout", () => {
  const SCOOTER: Vehicle = { ...CRETA, id: "veh-s", name: "Jupiter", tankCapacity: 5 };
  const worked = [
    fill({ id: "w1", vehicleId: "veh-s", odometer: 1000, loggedAt: "2026-01-10T10:00:00.000Z", fuelAmount: 4.2, totalCost: 432.26 }),
    fill({ id: "w2", vehicleId: "veh-s", odometer: 1150, loggedAt: "2026-01-13T10:00:00.000Z", fuelAmount: 3, totalCost: 308.76, fullFill: "partial" }),
  ];

  it("shows the same Economy Range as the overview, wide while learning", () => {
    const readout = buildEconomyRangeReadout(SCOOTER, computeVehicleAnalytics(SCOOTER, worked, NOW));
    assert.deepEqual(readout, {
      value: "30–50",
      unit: "km/L",
      spread: null,
      note: "learning · 2 fills",
      muted: false,
      accessibilityLabel: "Economy Range 30 to 50 km/L, learning · 2 fills",
    });
  });

  it("narrow: one figure and its spread", () => {
    // Three Full Fills into a 50 L tank: 1,100 km on 70 L (15.71 km/L), give
    // or take 0.25 L of auto-stop at each end: 15.66–15.77.
    const creta50 = { ...CRETA, tankCapacity: 50 };
    const readout = buildEconomyRangeReadout(creta50, computeVehicleAnalytics(creta50, FILL_UPS, NOW));
    assert.equal(readout.value, "16");
    assert.equal(readout.spread, "± 0.1");
    assert.equal(readout.accessibilityLabel, "Economy Range 16 km/L ± 0.1");
  });

  it("before any range, the Model Profile's claim, greyed", () => {
    const jupiter = { ...SCOOTER, makeModel: "TVS Jupiter 125" };
    const readout = buildEconomyRangeReadout(jupiter, computeVehicleAnalytics(jupiter, worked.slice(0, 1), NOW));
    assert.equal(readout.value, "~50");
    assert.equal(readout.note, "claimed for this model");
    assert.equal(readout.muted, true);
  });

  it("nothing to show: a dash, said plainly", () => {
    const readout = buildEconomyRangeReadout(SCOOTER, computeVehicleAnalytics(SCOOTER, worked.slice(0, 1), NOW));
    assert.equal(readout.value, "—");
    assert.equal(readout.accessibilityLabel, "No Economy Range yet");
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

describe("buildDriftNote", () => {
  // A weekly full-filler: 10 L into a 12 L tank every Monday from 5 January.
  // The 90-day window at the last fill starts at fill 15 (20 April); the one
  // before it ran 450 km a week (45 km/L), this one 396 km (39.6 km/L): 12% down.
  const BIKE: Vehicle = { ...CRETA, id: "veh-b", name: "Pulsar", tankCapacity: 12 };
  const weekly = (kmPerWeek: (week: number) => number) => {
    let odometer = 20000;
    return Array.from({ length: 28 }, (_, week) => {
      if (week > 0) odometer += kmPerWeek(week);
      const loggedAt = new Date(Date.UTC(2026, 0, 5 + 7 * week, 8)).toISOString();
      return fill({ id: `b${week}`, vehicleId: "veh-b", odometer, loggedAt, fuelAmount: 10, totalCost: 1029.2 });
    });
  };
  const noteFor = (fills: FillUp[]) =>
    buildDriftNote(computeVehicleAnalytics(BIKE, fills, new Date(fills.at(-1)!.loggedAt)));

  it("warns of Drift with the fall, the month it began and what to check", () => {
    assert.deepEqual(noteFor(weekly((w) => (w < 16 ? 450 : 396))), {
      tone: "warning",
      title: "Drift",
      headline: "Down ~12%",
      text: "Economy down ~12% since April: tyre pressure, chain or air filter worth a look",
    });
  });

  it("a rise is only a quiet positive note", () => {
    assert.deepEqual(noteFor(weekly((w) => (w < 16 ? 396 : 450))), {
      tone: "positive",
      title: "Economy Up",
      headline: "Up ~14%",
      text: "Economy up ~14% since April",
    });
  });

  it("says nothing while economy holds steady", () => {
    assert.equal(noteFor(weekly(() => 450)), null);
  });
});

/**
 * A scooter with a 5-bar gauge and a 5 L tank, filled to the brim every four
 * days with a Gauge Reading that matches the level before each fill, at
 * 50 km/L give or take 10%.
 */
const JUPITER: Vehicle = {
  ...CRETA,
  id: "veh-j",
  name: "Jupiter",
  tankCapacity: 5,
  gauge: { type: "bars", barCount: 5 },
};
const JUPITER_AMOUNTS = [4, 4.5, 3.5, 2.5, 4.8, 4.4, 3.6, 2.6, 4.85, 4.5];
const JUPITER_FILLS: FillUp[] = (() => {
  let odometer = 1000;
  return JUPITER_AMOUNTS.map((fuelAmount, i) => {
    if (i > 0) odometer += Math.round(fuelAmount * 50 * (i % 2 ? 1.1 : 0.9));
    const level = 5 - fuelAmount;
    return fill({
      id: `j${i}`,
      vehicleId: "veh-j",
      odometer,
      loggedAt: new Date(Date.UTC(2026, 0, 1 + 4 * i, 8)).toISOString(),
      fuelAmount,
      totalCost: fuelAmount * 100,
      gaugeReading: level < 0.3 ? "reserve" : Math.floor(level) + 1,
    });
  });
})();
const JUPITER_ANALYTICS = computeVehicleAnalytics(
  JUPITER,
  JUPITER_FILLS,
  new Date(JUPITER_FILLS.at(-1)!.loggedAt)
);

/** The Jupiter's analytics with parts of the fuel estimate swapped in. */
function withEstimate(patch: Partial<VehicleAnalytics["fuelEstimate"]>): VehicleAnalytics {
  return { ...JUPITER_ANALYTICS, fuelEstimate: { ...JUPITER_ANALYTICS.fuelEstimate, ...patch } };
}

/**
 * An uneven 5-bar curve in the 5 L tank: the top bar drains fast, the middle
 * one slowly. Each mark's fuel runs from the middle of its start to the next
 * one's (the top mark's to the brim), as core works it out.
 */
const UNEVEN_CURVE: GaugeCurve = {
  markCount: 5,
  markStartsAt: [
    { low: 0.3, high: 0.5 },
    { low: 0.9, high: 1.1 },
    { low: 1.9, high: 2.1 },
    { low: 3.3, high: 3.5 },
    { low: 4.2, high: 4.4 },
  ],
  fuelPerMark: [0.6, 1.0, 1.4, 0.9, 0.7],
  reserveBelow: { low: 0.1, high: 0.3 },
};

/** The Jupiter's Fill-Ups with every Reserve reading taken as one bar instead. */
const NO_RESERVE_READINGS = JUPITER_FILLS.map((f) =>
  f.gaugeReading === "reserve" ? { ...f, gaugeReading: 1 } : f
);

describe("buildGaugeCurve", () => {
  it("lists the fuel each bar stands for, top bar first, and what Reserve leaves", () => {
    assert.deepEqual(buildGaugeCurve(JUPITER, withEstimate({ gaugeCurve: UNEVEN_CURVE }), JUPITER_FILLS), {
      caption: "Fuel each bar stands for, learned from your Gauge Readings",
      rows: [
        { key: "mark-5", label: "Top bar", volumeLabel: "≈ 0.7 L" },
        { key: "mark-4", label: "Bar 4", volumeLabel: "≈ 0.9 L" },
        { key: "mark-3", label: "Middle bar", volumeLabel: "≈ 1.4 L" },
        { key: "mark-2", label: "Bar 2", volumeLabel: "≈ 1.0 L" },
        { key: "mark-1", label: "Bottom bar", volumeLabel: "≈ 0.6 L" },
      ],
      reserve: { key: "reserve", label: "Reserve leaves", volumeLabel: "≈ 0.2 L" },
      accessibilityLabel:
        "Gauge Curve: top bar about 0.7 L, bar 4 about 0.9 L, middle bar about 1.4 L, bar 2 about 1.0 L, bottom bar about 0.6 L. Reserve leaves about 0.2 L.",
    });
  });

  it("is learned from the Vehicle's own Gauge Readings", () => {
    const model = buildGaugeCurve(JUPITER, JUPITER_ANALYTICS, JUPITER_FILLS);
    assert.ok(model, "readings that fit the history give a Gauge Curve");
    assert.deepEqual(
      model.rows.map((r) => r.label),
      ["Top bar", "Bar 4", "Middle bar", "Bar 2", "Bottom bar"]
    );
    assert.ok(model.reserve);
    for (const row of [...model.rows, model.reserve]) {
      assert.match(row.volumeLabel, /^≈ \d+\.\d L$/);
    }
  });

  it("leaves Reserve out until a Reserve reading has been logged", () => {
    const model = buildGaugeCurve(JUPITER, withEstimate({ gaugeCurve: UNEVEN_CURVE }), NO_RESERVE_READINGS);
    assert.equal(model?.rows.length, 5);
    assert.equal(model?.reserve, null);
    assert.equal(
      model?.accessibilityLabel,
      "Gauge Curve: top bar about 0.7 L, bar 4 about 0.9 L, middle bar about 1.4 L, bar 2 about 1.0 L, bottom bar about 0.6 L."
    );
    // Another Vehicle's Reserve reading doesn't count.
    const otherBike = JUPITER_FILLS.map((f) => ({ ...f, id: `o-${f.id}`, vehicleId: "veh-other" }));
    assert.equal(
      buildGaugeCurve(JUPITER, withEstimate({ gaugeCurve: UNEVEN_CURVE }), [...NO_RESERVE_READINGS, ...otherBike])
        ?.reserve,
      null
    );
  });

  it("shows nothing without a learned Gauge Curve", () => {
    assert.equal(buildGaugeCurve(JUPITER, withEstimate({ gaugeCurve: null }), JUPITER_FILLS), null);
    // A gauge but no readings: nothing has been learned.
    const unread = JUPITER_FILLS.map((f) => ({ ...f, gaugeReading: null }));
    const analytics = computeVehicleAnalytics(JUPITER, unread, new Date(unread.at(-1)!.loggedAt));
    assert.equal(buildGaugeCurve(JUPITER, analytics, unread), null);
  });

  it("speaks the Vehicle's volume unit", () => {
    const gallons: Vehicle = { ...JUPITER, volumeUnit: "gal" };
    const model = buildGaugeCurve(gallons, withEstimate({ gaugeCurve: UNEVEN_CURVE }), JUPITER_FILLS);
    assert.equal(model?.rows[0]?.volumeLabel, "≈ 0.7 gal");
    assert.equal(model?.reserve?.volumeLabel, "≈ 0.2 gal");
  });

  it("reads a needle gauge in eighths", () => {
    const needle: Vehicle = { ...JUPITER, gauge: { type: "needle" } };
    const model = buildGaugeCurve(
      needle,
      withEstimate({
        gaugeCurve: {
          markCount: 8,
          markStartsAt: Array.from({ length: 8 }, (_, k) => ({ low: 0.4 + 0.55 * k, high: 0.5 + 0.55 * k })),
          fuelPerMark: [0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.7],
          reserveBelow: { low: 0.2, high: 0.4 },
        },
      }),
      JUPITER_FILLS
    );
    assert.deepEqual(
      model?.rows.map((r) => r.label),
      ["Top eighth", "Eighth 7", "Eighth 6", "Eighth 5", "Eighth 4", "Eighth 3", "Eighth 2", "Bottom eighth"]
    );
    assert.equal(model?.caption, "Fuel each eighth stands for, learned from your Gauge Readings");
  });
});

describe("buildRidingVariation", () => {
  it("says how much the rider's economy varies between fills", () => {
    assert.deepEqual(buildRidingVariation(withEstimate({ ridingVariation: 0.12 })), {
      text: "Your riding varies about ±12%",
      caption: "How far one Interval's economy strays from your typical one: city against highway",
      accessibilityLabel: "Riding Variation: your riding varies about plus or minus 12 percent",
    });
  });

  it("is learned from the Vehicle's own Intervals", () => {
    assert.equal(JUPITER_ANALYTICS.fuelEstimate.stage, "narrow");
    // Odd Intervals run 10% long and even ones 10% short.
    assert.equal(buildRidingVariation(JUPITER_ANALYTICS)?.text, "Your riding varies about ±11%");
  });

  it("at the 5% floor says only that the riding varies that little or less", () => {
    const model = buildRidingVariation(withEstimate({ ridingVariation: 0.05 }));
    assert.equal(model?.text, "Your riding varies ±5% or less");
    assert.equal(
      model?.accessibilityLabel,
      "Riding Variation: your riding varies plus or minus 5 percent or less"
    );
  });

  it("at the 30% cap says only that the riding varies that much or more", () => {
    assert.equal(
      buildRidingVariation(withEstimate({ ridingVariation: 0.3 }))?.text,
      "Your riding varies ±30% or more"
    );
  });

  it("shows while the range is still wide", () => {
    assert.equal(
      buildRidingVariation(withEstimate({ stage: "wide", ridingVariation: 0.2 }))?.text,
      "Your riding varies about ±20%"
    );
  });

  it("shows nothing at stage none", () => {
    assert.equal(
      buildRidingVariation(withEstimate({ stage: "none", economyRange: null, ridingVariation: 0.08 })),
      null
    );
    assert.equal(buildRidingVariation(withEstimate({ ridingVariation: null })), null);
  });
});
