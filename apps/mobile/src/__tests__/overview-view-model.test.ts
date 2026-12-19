/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeVehicleAnalytics,
  formatCurrency,
  type Conflict,
  type FuelEstimate,
  type FuelLeft,
  type FillUp,
  type LocalFuelPriceQuote,
  type Vehicle,
  type VehicleAnalytics,
} from "@octane/core";
import {
  buildFillUpLedger,
  buildFuelLeft,
  buildTelemetryStrip,
  buildVehiclePasses,
  claimedEconomyFromModelProfile,
  resolvePassIndex,
} from "../view-models/overview-view-model.ts";
// Deliberate reach into core's test helper: the Conflict ACs ask for simulated
// faults, and the simulated rider is the one source of them.
import { simulateRider } from "../../../../packages/core/src/__tests__/helpers/simulated-rider.ts";

const NOW = new Date("2026-01-23T10:00:00.000Z");

const CRETA: Vehicle = {
  id: "veh-1",
  name: "Daily Creta",
  makeModel: "Hyundai Creta",
  year: 2024,
  distanceUnit: "km",
  volumeUnit: "L",
  currency: "INR",
  defaultFuelVariant: "petrol_normal",
  accentColor: "#F59E0B",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const HIMALAYAN: Vehicle = {
  ...CRETA,
  id: "veh-2",
  name: "Himalayan 450",
  makeModel: "Royal Enfield",
  defaultFuelVariant: "petrol_xp95",
  accentColor: "#10B981",
};

function fill(partial: Partial<FillUp> & Pick<FillUp, "id">): FillUp {
  return {
    vehicleId: "veh-1",
    fuelAmount: 35,
    totalCost: 3600,
    odometer: 18000,
    fuelVariant: "petrol_normal",
    loggedAt: "2026-01-10T10:00:00.000Z",
    createdAt: "2026-01-10T10:00:00.000Z",
    updatedAt: "2026-01-10T10:00:00.000Z",
    ...partial,
  };
}

const FILL_UPS: FillUp[] = [
  fill({ id: "fill-1" }),
  fill({
    id: "fill-2",
    fuelAmount: 40,
    totalCost: 4000,
    odometer: 18520,
    loggedAt: "2026-01-20T10:00:00.000Z",
  }),
  fill({
    id: "fill-3",
    vehicleId: "veh-2",
    fuelAmount: 12,
    totalCost: 1320,
    odometer: 4200,
    fuelVariant: "petrol_xp95",
    loggedAt: "2026-01-22T10:00:00.000Z",
  }),
  fill({
    id: "fill-deleted",
    odometer: 18900,
    loggedAt: "2026-01-21T10:00:00.000Z",
    deletedAt: "2026-01-21T11:00:00.000Z",
  }),
];

const LIVE_FILL_UPS = FILL_UPS.filter((f) => !f.deletedAt);

const ANALYTICS = {
  [CRETA.id]: computeVehicleAnalytics(CRETA, LIVE_FILL_UPS, NOW),
  [HIMALAYAN.id]: computeVehicleAnalytics(HIMALAYAN, LIVE_FILL_UPS, NOW),
};

/** Three Full Fills into a 50 L tank: 1,160 km on 75 L, a narrow ~15.5 km/L. */
const FULL_CRETA: Vehicle = { ...CRETA, tankCapacity: 50 };
const FULL_FILLS: FillUp[] = [
  fill({ id: "full-1", fuelAmount: 40, totalCost: 4000, odometer: 10000, fullFill: "full" }),
  fill({ id: "full-2", fuelAmount: 40, totalCost: 4080, odometer: 10600, fullFill: "full", loggedAt: "2026-01-15T10:00:00.000Z" }),
  fill({ id: "full-3", fuelAmount: 35, totalCost: 3780, odometer: 11160, fullFill: "full", loggedAt: "2026-01-20T10:00:00.000Z" }),
];

/** The worked example: a 5 L tank filled full, 150 km, then 3 L: 30–50 km/L. */
const WORKED_SCOOTER: Vehicle = { ...CRETA, id: "veh-scooter", name: "Scooter", makeModel: undefined, tankCapacity: 5 };
const WORKED_FILLS: FillUp[] = [
  fill({ id: "w1", vehicleId: WORKED_SCOOTER.id, fuelAmount: 4.2, totalCost: 432.26, fullFill: "full", odometer: 1000 }),
  fill({ id: "w2", vehicleId: WORKED_SCOOTER.id, fuelAmount: 3, totalCost: 308.76, fullFill: "partial", odometer: 1150, loggedAt: "2026-01-13T10:00:00.000Z" }),
];

describe("buildVehiclePasses", () => {
  const passes = buildVehiclePasses([CRETA, HIMALAYAN], ANALYTICS, CRETA.id);

  it("builds one metallic Vehicle Pass per Vehicle in garage order", () => {
    assert.deepEqual(
      passes.map((p) => p.vehicleId),
      ["veh-1", "veh-2"]
    );
    assert.equal(passes[0]!.name, "Daily Creta");
    assert.equal(passes[0]!.finish.id, "obsidian-brass");
    assert.equal(passes[1]!.finish.id, "racing-emerald");
  });

  it("marks only the active Vehicle", () => {
    assert.deepEqual(
      passes.map((p) => p.isActive),
      [true, false]
    );
  });

  it("shows the Fuel Variant badge, Economy Range, elapsed time and latest odometer", () => {
    const creta = passes[0]!;
    assert.equal(creta.fuelVariantLabel, "Petrol");
    // No Tank Capacity and no Full Fill: no honest Economy Range yet.
    assert.equal(creta.economyValue, "--");
    assert.equal(creta.economyUnit, "km/L");
    assert.equal(creta.elapsedLabel, "3d ago");
    assert.equal(creta.odometerLabel, "18,520 km");
    assert.equal(creta.fillUpCountLabel, "2 Fill-Ups");
  });

  it("falls back to placeholders for a Vehicle with a single Fill-Up and no Interval", () => {
    const bike = passes[1]!;
    assert.equal(bike.fuelVariantLabel, "XP95 / Speed");
    assert.equal(bike.economyValue, "--");
    assert.equal(bike.fillUpCountLabel, "1 Fill-Up");
  });

  it("says just now, not 'just now ago', for a Fill-Up logged under a minute ago", () => {
    const [pass] = buildVehiclePasses(
      [CRETA],
      { [CRETA.id]: { timeSinceLastFillMs: 20_000 } as VehicleAnalytics },
      null
    );
    assert.equal(pass!.elapsedLabel, "Just now");
  });

  it("handles a Vehicle without any Fill-Ups", () => {
    const [empty] = buildVehiclePasses([CRETA], {}, null);
    assert.equal(empty!.economyValue, "--");
    assert.equal(empty!.elapsedLabel, null);
    assert.equal(empty!.odometerLabel, null);
    assert.equal(empty!.fillUpCountLabel, "No Fill-Ups yet");
    assert.equal(empty!.isActive, false);
  });
});

describe("buildVehiclePasses: the Economy Range headline", () => {
  const JUPITER: Vehicle = {
    ...CRETA,
    id: "veh-jupiter",
    name: "Jupiter",
    makeModel: "TVS Jupiter 125",
    tankCapacity: 5,
  };

  const headline = (
    estimate: Partial<FuelEstimate>,
    claimedEconomy: number | null = null
  ) => {
    const analytics = computeVehicleAnalytics(JUPITER, [], NOW);
    const [pass] = buildVehiclePasses(
      [JUPITER],
      { [JUPITER.id]: { ...analytics, fuelEstimate: { ...analytics.fuelEstimate, ...estimate } } },
      JUPITER.id,
      () => claimedEconomy
    );
    const { economyValue, economyUnit, economySpread, economyNote, economyMuted } = pass!;
    return { economyValue, economyUnit, economySpread, economyNote, economyMuted };
  };

  it("narrow: one figure with its spread, \"42 km/L ± 3\"", () => {
    assert.deepEqual(
      headline({
        stage: "narrow",
        economyRange: { low: 39.2, high: 44.8, middle: 42, halfWidth: 2.8 },
        windowFillCount: 9,
      }),
      {
        economyValue: "42",
        economyUnit: "km/L",
        economySpread: "± 3",
        economyNote: null,
        economyMuted: false,
      }
    );
  });

  it("wide: the range, learning from n fills, \"30–50 km/L\"", () => {
    assert.deepEqual(
      headline({
        stage: "wide",
        economyRange: { low: 30, high: 50.4, middle: 40.2, halfWidth: 10.2 },
        windowFillCount: 3,
      }),
      {
        economyValue: "30–50",
        economyUnit: "km/L",
        economySpread: null,
        economyNote: "learning · 3 fills",
        economyMuted: false,
      }
    );
  });

  it("none: the Model Profile's claimed figure, greyed out", () => {
    assert.deepEqual(headline({ stage: "none", economyRange: null }, 50), {
      economyValue: "~50",
      economyUnit: "km/L",
      economySpread: null,
      economyNote: "claimed for this model",
      economyMuted: true,
    });
  });

  it("none without a Model Profile: a dash", () => {
    assert.deepEqual(headline({ stage: "none", economyRange: null }), {
      economyValue: "--",
      economyUnit: "km/L",
      economySpread: null,
      economyNote: null,
      economyMuted: true,
    });
  });

  it("keeps a decimal for low economies and small spreads", () => {
    assert.deepEqual(
      headline({
        stage: "narrow",
        economyRange: { low: 8.1, high: 8.7, middle: 8.4, halfWidth: 0.3 },
        windowFillCount: 8,
      }),
      {
        economyValue: "8.4",
        economyUnit: "km/L",
        economySpread: "± 0.3",
        economyNote: null,
        economyMuted: false,
      }
    );
  });

  it("shows the worked example from real Fill-Ups as 30–50 km/L", () => {
    const fills: FillUp[] = [
      fill({ id: "w1", vehicleId: JUPITER.id, fuelAmount: 4.2, totalCost: 432.26, fullFill: "full", odometer: 1000 }),
      fill({
        id: "w2",
        vehicleId: JUPITER.id,
        fuelAmount: 3,
        totalCost: 308.76,
        fullFill: "partial",
        odometer: 1150,
        loggedAt: "2026-01-13T10:00:00.000Z",
      }),
    ];
    const [pass] = buildVehiclePasses(
      [JUPITER],
      { [JUPITER.id]: computeVehicleAnalytics(JUPITER, fills, NOW) },
      null
    );
    assert.equal(pass!.economyValue, "30–50");
    assert.equal(pass!.economyNote, "learning · 2 fills");
  });
});

describe("buildTelemetryStrip", () => {
  const quote: LocalFuelPriceQuote = {
    variant: "petrol_normal",
    pricePerLiter: 102.92,
    pricePerGallon: 389.6,
    pricePerDisplayUnit: 102.92,
    currency: "INR",
    regionLabel: "Bengaluru, IN",
    countryCode: "IN",
    source: "rate-sheet",
    rateKind: "manual",
    updatedAt: "2026-01-23T00:00:00.000Z",
  };

  it("lists Total Spent, Local Benchmark Price and Cost / Distance", () => {
    const strip = buildTelemetryStrip(CRETA, ANALYTICS[CRETA.id]!, quote);
    assert.deepEqual(
      strip.map((cell) => cell.label),
      ["Total Spent", "Local Benchmark Price", "Cost / km"]
    );
    assert.equal(strip[0]!.value, formatCurrency(7600, "INR", 0));
    assert.equal(strip[1]!.value, `${formatCurrency(102.92, "INR")}/L`);
    // Two partial-looking fills and no Tank Capacity: no Economy Range, so no cost per km.
    assert.equal(strip[2]!.value, "--");
  });

  it("prices a km from a narrow Economy Range's middle", () => {
    const analytics = computeVehicleAnalytics(FULL_CRETA, FULL_FILLS, NOW);
    assert.equal(analytics.fuelEstimate.stage, "narrow");
    const strip = buildTelemetryStrip(FULL_CRETA, analytics, quote);
    // The range covers ₹7,860 for 75 L (₹104.80/L), over ~15.47 km/L: ₹6.78 a km.
    assert.equal(strip[2]!.value, formatCurrency(6.78, "INR", 2));
  });

  it("gives a wide Economy Range's cost per km as a span", () => {
    const analytics = computeVehicleAnalytics(WORKED_SCOOTER, WORKED_FILLS, NOW);
    assert.equal(analytics.fuelEstimate.stage, "wide");
    const strip = buildTelemetryStrip(WORKED_SCOOTER, analytics, quote);
    // The range covers 3 L at ₹102.92/L: over 50.4 km/L ₹2.04, over 30 km/L ₹3.43.
    assert.equal(
      strip[2]!.value,
      `${formatCurrency(2.04, "INR", 2)}–${formatCurrency(3.43, "INR", 2)}`
    );
  });

  it("prices the Local Benchmark Price in the active Vehicle's volume unit", () => {
    // The quote's display unit may belong to whichever Vehicle refreshed it.
    const gallonVehicle: Vehicle = { ...CRETA, volumeUnit: "gal" };
    const strip = buildTelemetryStrip(
      gallonVehicle,
      ANALYTICS[CRETA.id]!,
      quote
    );
    assert.equal(strip[1]!.value, `${formatCurrency(389.6, "INR")}/gal`);
  });

  it("shows placeholders when no Local Benchmark Price or Interval exists", () => {
    const strip = buildTelemetryStrip(
      HIMALAYAN,
      ANALYTICS[HIMALAYAN.id]!,
      undefined
    );
    assert.equal(strip[1]!.value, "--");
    assert.equal(strip[2]!.value, "--");
  });
});

describe("buildFillUpLedger", () => {
  const rows = buildFillUpLedger(CRETA, FILL_UPS, ANALYTICS[CRETA.id]!);

  it("lists only the Vehicle's live Fill-Ups, newest first", () => {
    assert.deepEqual(
      rows.map((r) => r.id),
      ["fill-2", "fill-1"]
    );
  });

  it("shows Fuel Variant, volume, Pump Unit Price, odometer and Interval economy", () => {
    const latest = rows[0]!;
    assert.equal(latest.fuelVariantLabel, "Petrol");
    assert.match(latest.fuelVariantColor, /^#/);
    assert.equal(latest.volumeLabel, "40.0 L");
    assert.equal(latest.pumpUnitPriceLabel, `${formatCurrency(100, "INR")}/L`);
    assert.equal(latest.odometerLabel, "18,520 km");
    // Whole-amount receipts drop the ".00".
    assert.equal(latest.totalCostLabel, formatCurrency(4000, "INR", 0));
    // Neither fill is a Full Fill (round ₹ amounts guess partial): distance, not economy.
    assert.equal(latest.intervalEconomyLabel, null);
    assert.equal(latest.intervalDistanceLabel, "+520 km");
    assert.equal(latest.intervalAccessibilityLabel, "520 km since the last Fill-Up");
    // Local calendar day of loggedAt (not the UTC slice).
    const logged = new Date("2026-01-20T10:00:00.000Z");
    assert.equal(
      latest.dateLabel,
      `${logged.getFullYear()}-${String(logged.getMonth() + 1).padStart(2, "0")}-${String(logged.getDate()).padStart(2, "0")}`
    );
  });

  it("shows an Interval's economy only between two Full Fills", () => {
    const fills = [
      ...FULL_FILLS.map((f) => (f.id === "full-2" ? { ...f, fullFill: "partial" as const } : f)),
      fill({ id: "full-4", fuelAmount: 26, totalCost: 2700, odometer: 11550, fullFill: "full", loggedAt: "2026-01-22T10:00:00.000Z" }),
    ];
    const ledger = buildFillUpLedger(FULL_CRETA, fills, computeVehicleAnalytics(FULL_CRETA, fills, NOW));
    assert.deepEqual(
      ledger.map((r) => [r.id, r.intervalEconomyLabel, r.intervalDistanceLabel]),
      [
        // 390 km on 26 L between two Full Fills: exact.
        ["full-4", "15.0 km/L", null],
        ["full-3", null, "+560 km"],
        ["full-2", null, "+600 km"],
        ["full-1", null, null],
      ]
    );
  });

  it("omits Interval economy and distance for the first Fill-Up", () => {
    assert.equal(rows[1]!.intervalEconomyLabel, null);
    assert.equal(rows[1]!.intervalDistanceLabel, null);
    assert.equal(rows[1]!.intervalAccessibilityLabel, "first Fill-Up");
  });

  it("guards the Pump Unit Price against a zero volume", () => {
    const [row] = buildFillUpLedger(
      CRETA,
      [fill({ id: "zero", fuelAmount: 0 })],
      null
    );
    assert.equal(row!.pumpUnitPriceLabel, "--");
  });

  it("uses the local calendar day for late-night Fill-Ups", () => {
    const lateNight = new Date(2026, 0, 20, 23, 45).toISOString();
    const [row] = buildFillUpLedger(
      CRETA,
      [fill({ id: "late", loggedAt: lateNight })],
      null
    );
    assert.equal(row!.dateLabel, "2026-01-20");
    assert.equal(row!.dayOfMonthLabel, "20");
    assert.equal(row!.monthLabel, "Jan");
  });

  it("keeps paise on a receipt that is not a whole amount", () => {
    const [row] = buildFillUpLedger(
      CRETA,
      [fill({ id: "paise", totalCost: 3612.5 })],
      null
    );
    assert.equal(row!.totalCostLabel, formatCurrency(3612.5, "INR"));
  });
});

describe("resolvePassIndex", () => {
  it("snaps a horizontal offset to the nearest Vehicle Pass", () => {
    assert.equal(resolvePassIndex(0, 432, 3), 0);
    assert.equal(resolvePassIndex(420, 432, 3), 1);
    assert.equal(resolvePassIndex(870, 432, 3), 2);
  });

  it("clamps offsets past the last pass (Add Vehicle stub) and negative bounce", () => {
    assert.equal(resolvePassIndex(5000, 432, 3), 2);
    assert.equal(resolvePassIndex(-60, 432, 3), 0);
  });

  it("returns -1 for an empty garage or invalid interval", () => {
    assert.equal(resolvePassIndex(0, 432, 0), -1);
    assert.equal(resolvePassIndex(100, 0, 2), -1);
  });
});

describe("claimedEconomyFromModelProfile", () => {
  const jupiter: Vehicle = { ...CRETA, makeModel: "TVS Jupiter 125" };

  it("gives the Model Profile's claimed economy in km/L for a km/L Vehicle", () => {
    assert.equal(claimedEconomyFromModelProfile(jupiter), 50);
  });

  it("converts the claimed economy to MPG for a miles-and-gallons Vehicle", () => {
    const mpg = claimedEconomyFromModelProfile({
      ...jupiter,
      distanceUnit: "mi",
      volumeUnit: "gal",
    });
    assert.ok(mpg !== null && Math.abs(mpg - 117.6) < 0.1, `got ${mpg}`);
  });

  it("is null for a make and model with no Model Profile", () => {
    assert.equal(claimedEconomyFromModelProfile(CRETA), null);
    assert.equal(claimedEconomyFromModelProfile({ ...CRETA, makeModel: undefined }), null);
  });

  it("feeds the none-stage headline of a Vehicle Pass", () => {
    const [pass] = buildVehiclePasses([jupiter], {}, null, claimedEconomyFromModelProfile);
    assert.equal(pass?.economyNote, "claimed for this model");
  });
});

describe("buildFuelLeft: the overview's Fuel Left wording", () => {
  const SCOOTER = WORKED_SCOOTER;
  /** Monday 21 Dec 2026, local time: the coming week runs Mon–Sun. */
  const MONDAY = new Date(2026, 11, 21, 9, 0);
  const localIso = (day: number, hour = 12) => new Date(2026, 11, day, hour).toISOString();

  const EXAMPLE: FuelLeft = {
    afterFillUpId: "w2",
    volume: { low: 3.63, high: 4.38 },
    distance: { low: 151.2, high: 198.4 },
    emptyAtOdometer: { low: 12491.2, high: 12538.4 },
    reserveAtOdometer: null,
    distancePerDay: 50,
    emptyBetween: { earliest: localIso(22), latest: localIso(24) },
  };

  const wording = (fuelLeft: FuelLeft | null, vehicle: Vehicle = SCOOTER, now = MONDAY) => {
    const analytics = computeVehicleAnalytics(vehicle, [], NOW);
    return buildFuelLeft(
      vehicle,
      { ...analytics, fuelEstimate: { ...analytics.fuelEstimate, fuelLeft } },
      now
    );
  };

  it("words it from the last fill, as in the example", () => {
    const model = wording(EXAMPLE)!;

    assert.equal(model.title, "After your last fill");
    assert.equal(
      model.summary,
      "3.6–4.4 L, good for about 150–200 km, until 12,490–12,540 on the odometer, around Tue–Thu"
    );
    assert.equal(model.reserveLabel, null);
    assert.equal(
      model.accessibilityLabel,
      "After your last fill: 3.6–4.4 L, good for about 150–200 km, until 12,490–12,540 on the odometer, around Tue–Thu"
    );
  });

  it("adds where Reserve should come on, once there is a Gauge Curve", () => {
    const model = wording({ ...EXAMPLE, reserveAtOdometer: { low: 12452, high: 12507 } })!;

    assert.equal(model.reserveLabel, "Reserve at about 12,450–12,510 on the odometer");
    assert.match(model.accessibilityLabel, /Tue–Thu\. Reserve at about 12,450–12,510 on the odometer$/);
  });

  it("uses the Vehicle's units: gallons and miles", () => {
    const pickup: Vehicle = { ...SCOOTER, distanceUnit: "mi", volumeUnit: "gal", currency: "USD" };
    const model = wording({
      ...EXAMPLE,
      volume: { low: 9.04, high: 11.9 },
      distance: { low: 226, high: 333.2 },
      emptyAtOdometer: { low: 48226, high: 48333.2 },
    }, pickup)!;

    assert.equal(
      model.summary,
      "9.0–11.9 gal, good for about 220–340 mi, until 48,220–48,340 on the odometer, around Tue–Thu"
    );
  });

  it("groups odometer digits the Indian way for a rupee Vehicle", () => {
    const model = wording({ ...EXAMPLE, emptyAtOdometer: { low: 123451, high: 123498 } })!;

    assert.match(model.summary, /until 1,23,450–1,23,500 on the odometer/);
  });

  it("collapses a span that rounds to one figure, and a single day", () => {
    const model = wording({
      ...EXAMPLE,
      volume: { low: 5.06, high: 5.1 },
      distance: { low: 231, high: 234 },
      emptyAtOdometer: { low: 14122, high: 14124 },
      emptyBetween: { earliest: localIso(23, 9), latest: localIso(23, 18) },
    })!;

    assert.equal(
      model.summary,
      "5.0–5.1 L, good for about 230–240 km, until 14,120–14,130 on the odometer, around Wed"
    );
    const exact = wording({ ...EXAMPLE, volume: { low: 5.1, high: 5.1 } })!;
    assert.match(exact.summary, /^5\.1 L, /);
  });

  it("names dates instead of weekdays outside the coming week", () => {
    const later = wording({
      ...EXAMPLE,
      emptyBetween: { earliest: localIso(30), latest: new Date(2027, 0, 2, 12).toISOString() },
    })!;
    const sameMonth = wording({
      ...EXAMPLE,
      emptyBetween: { earliest: localIso(3), latest: localIso(5) },
    })!;

    const fromToday = wording({
      ...EXAMPLE,
      emptyBetween: { earliest: localIso(21, 18), latest: localIso(23) },
    })!;

    assert.match(later.summary, /, around 30 Dec–2 Jan$/);
    assert.match(sameMonth.summary, /, around 3–5 Dec$/);
    assert.match(fromToday.summary, /, around 21–23 Dec$/);
  });

  it("leaves the date out without an average distance per day", () => {
    const model = wording({ ...EXAMPLE, distancePerDay: null, emptyBetween: null })!;

    assert.equal(
      model.summary,
      "3.6–4.4 L, good for about 150–200 km, until 12,490–12,540 on the odometer"
    );
  });

  it("shows nothing without Fuel Left (no Tank Capacity, or stage none)", () => {
    assert.equal(wording(null), null);
    assert.equal(buildFuelLeft(SCOOTER, null, MONDAY), null);
  });

  it("words the worked example from real Fill-Ups", () => {
    const analytics = computeVehicleAnalytics(WORKED_SCOOTER, WORKED_FILLS, NOW);

    const model = buildFuelLeft(WORKED_SCOOTER, analytics, MONDAY)!;

    // 3–5 L over 30–50 km/L, 150 km in 3 days.
    assert.match(model.summary, /^3\.0–5\.0 L, good for about 90–260 km, until 1,240–1,410 on the odometer, around /);
  });
});

describe("buildFillUpLedger Conflict hints", () => {
  // The core's simulated rider: a known truth, with faults injected by editing its fills.
  // A Jupiter-sized scooter; only the fill habit and record differ between riders.
  const SCOOTER_RIDER = {
    economy: 45,
    ridingVariation: 0.12,
    tankCapacity: 5.1,
    kmPerDay: 30,
    autoStopShortfall: 0.015,
  } as const;
  const fullFiller = (seed: number) =>
    simulateRider({
      ...SCOOTER_RIDER,
      seed,
      habit: { kind: "full", refillAt: [0.15, 0.35] },
      days: 90,
      fullFillRecord: "set",
    });
  const ledgerOf = (vehicle: Vehicle, fills: FillUp[]) =>
    buildFillUpLedger(vehicle, fills, computeVehicleAnalytics(vehicle, fills));
  const hinted = (rows: { id: string; conflictHint: string | null }[]) =>
    rows.filter((r) => r.conflictHint !== null).map((r) => [r.id, r.conflictHint]);

  it("a missed fill shows the unlogged-fill hint on the Fill-Up after the gap", () => {
    const rider = fullFiller(7);
    const missed = 12;
    const logged = rider.fillUps.filter((_, i) => i !== missed);

    assert.deepEqual(hinted(ledgerOf(rider.vehicle, logged)), [
      [rider.fillUps[missed + 1]!.id, "A Fill-Up before this looks unlogged, or the odometer looks too high"],
    ]);
  });

  it("an odometer typed too high or too low leads with the odometer hint on that Fill-Up", () => {
    const rider = fullFiller(7);
    const typo = 12;
    const typed = (delta: number) =>
      rider.fillUps.map((f, i) => (i === typo ? { ...f, odometer: f.odometer + delta } : f));
    const id = rider.fillUps[typo]!.id;

    assert.deepEqual(hinted(ledgerOf(rider.vehicle, typed(100))), [
      [id, "The odometer looks too high, or a Fill-Up before this looks unlogged"],
    ]);
    // Every fill is set "full", so the one before may not really have been.
    assert.deepEqual(hinted(ledgerOf(rider.vehicle, typed(-80))), [
      [id, "The odometer looks too low, or the Fill-Up before this doesn't look like a full tank"],
    ]);
  });

  it("an odometer typed too high on the latest Fill-Up still names the odometer", () => {
    // With no Interval after it, a typo and a missed fill look the same.
    const rider = fullFiller(7);
    const last = rider.fillUps.length - 1;
    const logged = rider.fillUps.map((f, i) => (i === last ? { ...f, odometer: f.odometer + 100 } : f));

    assert.deepEqual(hinted(ledgerOf(rider.vehicle, logged)), [
      [rider.fillUps[last]!.id, "A Fill-Up before this looks unlogged, or the odometer looks too high"],
    ]);
  });

  it("correcting the entry removes the hint on the next solve", () => {
    const rider = fullFiller(7);
    const typo = 12;
    const mistyped = rider.fillUps.map((f, i) => (i === typo ? { ...f, odometer: f.odometer - 80 } : f));
    assert.equal(hinted(ledgerOf(rider.vehicle, mistyped)).length, 1);

    // The rider opens Edit Fill-Up and types the odometer they meant.
    const corrected = mistyped.map((f, i) => (i === typo ? { ...f, odometer: rider.fillUps[typo]!.odometer } : f));

    assert.deepEqual(hinted(ledgerOf(rider.vehicle, corrected)), []);
  });

  it("a guessed Full Fill quietly treated as partial never shows a hint", () => {
    const rider = simulateRider({
      ...SCOOTER_RIDER,
      seed: 8,
      habit: { kind: "mixed", rupees: [100, 200], everyDays: [3, 4], fullEvery: 4 },
      days: 60,
      fullFillRecord: "unknown",
    });
    // A ₹100 top-up paid at an odd amount, so it looks like the pump stopped on its own.
    const wrong = rider.fillUps.findIndex((f, i) => i > 10 && f.totalCost === 100);
    const logged = rider.fillUps.map((f, i) => (i === wrong ? { ...f, totalCost: 103.37 } : f));

    assert.deepEqual(hinted(ledgerOf(rider.vehicle, logged)), []);
  });

  it("names the two most likely causes, worded by the Conflict's direction", () => {
    const fills = [
      fill({ id: "a", odometer: 18000 }),
      fill({ id: "b", odometer: 18520, loggedAt: "2026-01-20T10:00:00.000Z" }),
    ];
    const analytics = computeVehicleAnalytics(CRETA, fills, NOW);
    const hintFor = (conflict: Omit<Conflict, "fillUpId">) =>
      buildFillUpLedger(CRETA, fills, {
        ...analytics,
        fuelEstimate: { ...analytics.fuelEstimate, conflicts: [{ fillUpId: "b", ...conflict }] },
      })[0]!.conflictHint;

    // Burned more than the tank held: this Fill-Up's own Full Fill is in doubt.
    assert.equal(
      hintFor({ direction: "burned_more_than_held", likelyCauses: ["fill_not_logged", "odometer_too_high", "wrong_full_fill"] }),
      "A Fill-Up before this looks unlogged, or the odometer looks too high"
    );
    assert.equal(
      hintFor({ direction: "burned_more_than_held", likelyCauses: ["odometer_too_high", "wrong_full_fill"] }),
      "The odometer looks too high, or this doesn't look like a full tank"
    );
    // Added more than there was room for: the tank wasn't full after the Fill-Up before.
    assert.equal(
      hintFor({ direction: "added_more_than_room", likelyCauses: ["odometer_too_low", "wrong_full_fill", "tank_capacity_too_small"] }),
      "The odometer looks too low, or the Fill-Up before this doesn't look like a full tank"
    );
    assert.equal(
      hintFor({ direction: "added_more_than_room", likelyCauses: ["odometer_too_low", "tank_capacity_too_small"] }),
      "The odometer looks too low, or Tank Capacity may be too small"
    );
    assert.equal(
      hintFor({ direction: "added_more_than_room", likelyCauses: ["odometer_too_low"] }),
      "The odometer looks too low"
    );
  });
});
