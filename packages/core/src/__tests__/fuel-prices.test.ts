import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FuelVariantId } from "../types.ts";
import { pricesFromRateSheet, resolveLocalFuelPriceQuote } from "../fuel-prices.ts";
import { matchBenchmarkCity, type RateSheet } from "../rate-sheet.ts";
import { RATE_SHEET_10_DEC } from "./rate-sheet-fixture.ts";

const sheet = RATE_SHEET_10_DEC;

function quote(
  variant: FuelVariantId,
  regionLabel: string | null,
  extra: Partial<Parameters<typeof resolveLocalFuelPriceQuote>[0]> = {}
) {
  return resolveLocalFuelPriceQuote({
    variant,
    rateSheet: sheet,
    countryCode: "IN",
    regionLabel,
    volumeUnit: "L",
    ...extra,
  });
}

describe("Indian fuel price intelligence", () => {
  it("computes Indian city-level quotes for Petrol, XP95, Diesel, and CNG in INR", () => {
    const delhiPetrol = quote("petrol_normal", "New Delhi");
    assert.equal(delhiPetrol.currency, "INR");
    assert.equal(delhiPetrol.regionLabel, "Delhi, IN");
    assert.equal(delhiPetrol.pricePerDisplayUnit, 102.12);

    const mumbaiDiesel = quote("diesel_normal", "Mumbai, Maharashtra");
    assert.equal(mumbaiDiesel.regionLabel, "Mumbai, IN");
    assert.equal(mumbaiDiesel.pricePerDisplayUnit, 97.83);

    const blrXp95 = quote("petrol_xp95", "Bangalore");
    assert.equal(blrXp95.regionLabel, "Bengaluru, IN");
    assert.ok(blrXp95.pricePerDisplayUnit > matchBenchmarkCity(sheet, "Bengaluru")!.petrol.value);
  });

  it("prices from the Rate Sheet it is given", () => {
    const revised: RateSheet = {
      ...sheet,
      cities: sheet.cities.map((c) =>
        c.city === "Delhi" ? { ...c, petrol: { ...c.petrol, value: 105.5 } } : c
      ),
    };
    assert.equal(quote("petrol_normal", "Delhi, IN", { rateSheet: revised }).pricePerLiter, 105.5);
  });
});

describe("Indian benchmark city rates", () => {
  const metroRate = (regionLabel: string, variant: FuelVariantId) =>
    quote(variant, regionLabel).pricePerLiter;

  // IOC retail selling prices from PPAC's metro table, unchanged since the
  // May–June 2026 hikes (Delhi petrol was 94.77 before them).
  it("prices the four metros at the published IOC rates", () => {
    assert.deepEqual(
      ["Delhi", "Mumbai", "Chennai", "Kolkata"].map((city) => [
        city,
        metroRate(`${city}, IN`, "petrol_normal"),
        metroRate(`${city}, IN`, "diesel_normal"),
      ]),
      [
        ["Delhi", 102.12, 95.2],
        ["Mumbai", 111.21, 97.83],
        ["Chennai", 107.77, 99.55],
        ["Kolkata", 113.51, 99.82],
      ]
    );
  });

  it("dates Rate Sheet quotes to when the rate was set, not to now", () => {
    const delhi = quote("petrol_normal", "Delhi, IN", { now: new Date("2027-03-01T00:00:00Z") });
    assert.equal(delhi.source, "rate-sheet");
    assert.equal(delhi.updatedAt, "2026-12-11T00:00:00.000Z");
  });

  it("prices India (Avg) as the mean of the benchmark cities", () => {
    const avg = (variant: FuelVariantId) => quote(variant, "India (Avg)");
    assert.equal(avg("petrol_normal").regionLabel, "India (Avg)");
    assert.equal(avg("petrol_normal").rateKind, "estimated");
    assert.deepEqual(
      (["petrol_normal", "diesel_normal", "cng"] as const).map((v) => avg(v).pricePerLiter),
      [107.99, 97.86, 100.13]
    );
  });

  it("falls back to the state's first city, then to India (Avg)", () => {
    assert.equal(quote("diesel_normal", "Nagpur, Maharashtra").pricePerLiter, 97.83);
    assert.equal(quote("petrol_normal", "Shimla, IN").pricePerLiter, 107.99);
    assert.equal(quote("petrol_normal", null).regionLabel, "India (Avg)");
  });
});

describe("Quote rate kinds", () => {
  it("reports the Rate Sheet kind for normal petrol, normal diesel and CNG", () => {
    assert.equal(quote("petrol_normal", "Delhi, IN").rateKind, "published");
    assert.equal(quote("diesel_normal", "Pune, IN").rateKind, "manual");
    for (const city of sheet.cities) {
      assert.equal(quote("cng", `${city.city}, IN`).rateKind, "manual", city.city);
    }
  });

  it("reports a Derived Rate as derived", () => {
    const derived: RateSheet = {
      ...sheet,
      cities: sheet.cities.map((c) =>
        c.city === "Pune" ? { ...c, petrol: { ...c.petrol, kind: "derived", setOn: "2026-12-15" } } : c
      ),
    };
    const pune = quote("petrol_normal", "Pune, IN", { rateSheet: derived });
    assert.equal(pune.rateKind, "derived");
    assert.equal(pune.updatedAt, "2026-12-15T00:00:00.000Z");
  });

  it("marks every multiplier grade Estimated, dated by its base rate", () => {
    for (const variant of ["petrol_xp95", "petrol_xp100", "diesel_premium", "e20"] as const) {
      const delhi = quote(variant, "Delhi, IN");
      assert.equal(delhi.rateKind, "estimated", variant);
      assert.equal(delhi.updatedAt, "2026-12-11T00:00:00.000Z", variant);
    }
  });

  it("prices E20 at normal petrol in every Benchmark City", () => {
    for (const city of sheet.cities) {
      assert.equal(
        quote("e20", `${city.city}, IN`).pricePerLiter,
        quote("petrol_normal", `${city.city}, IN`).pricePerLiter,
        city.city
      );
    }
  });
});

describe("Own Fill-Up averages", () => {
  it("never set the benchmark in India: the Rate Sheet wins", () => {
    const delhi = quote("petrol_normal", "Delhi, IN", { communityAveragePerLiter: 99 });
    assert.equal(delhi.pricePerLiter, 102.12);
    assert.equal(delhi.source, "rate-sheet");
  });

  it("still beat the regional baseline outside India", () => {
    const now = new Date("2027-03-01T00:00:00Z");
    const uk = quote("petrol_normal", "London, GB", {
      countryCode: "GB",
      communityAveragePerLiter: 1.52,
      now,
    });
    assert.equal(uk.pricePerLiter, 1.52);
    assert.equal(uk.source, "community-cache");
    assert.equal(uk.rateKind, "estimated");
    assert.equal(uk.updatedAt, now.toISOString());
  });
});

describe("Non-India baselines", () => {
  it("are unchanged", () => {
    const us = quote("petrol_normal", null, { countryCode: "US" });
    assert.deepEqual([us.pricePerLiter, us.currency, us.regionLabel, us.source], [
      0.89,
      "USD",
      "United States",
      "regional-index",
    ]);
    assert.equal(quote("diesel_normal", null, { countryCode: "AE" }).pricePerLiter, 2.86);
    assert.equal(quote("cng", null, { countryCode: "SG" }).pricePerLiter, 2);
    assert.equal(quote("diesel_premium", null, { countryCode: "GB" }).pricePerLiter, 1.53);
  });

  it("ignores a non-positive own-Fill-Up average", () => {
    const uk = quote("petrol_normal", null, { countryCode: "GB", communityAveragePerLiter: -1 });
    assert.equal(uk.pricePerLiter, 1.41);
    assert.equal(uk.source, "regional-index");
  });
});

describe("pricesFromRateSheet", () => {
  it("is true for India, a missing country and any country without a baseline", () => {
    assert.equal(pricesFromRateSheet("IN"), true);
    assert.equal(pricesFromRateSheet("in"), true);
    assert.equal(pricesFromRateSheet(null), true);
    assert.equal(pricesFromRateSheet("NP"), true);
  });

  it("is false for the static baselines", () => {
    for (const code of ["US", "AE", "SG", "GB", "gb"]) {
      assert.equal(pricesFromRateSheet(code), false, code);
    }
  });

  it("agrees with the quote's source", () => {
    for (const code of ["IN", "NP", "US", "GB"]) {
      const quote = resolveLocalFuelPriceQuote({
        variant: "petrol_normal",
        rateSheet: RATE_SHEET_10_DEC,
        countryCode: code,
        volumeUnit: "L",
      });
      assert.equal(quote.source === "rate-sheet", pricesFromRateSheet(code), code);
    }
  });
});

describe("matchBenchmarkCity", () => {
  it("prefers a named city over its state", () => {
    assert.equal(matchBenchmarkCity(sheet, "Pune, Maharashtra")?.city, "Pune");
    assert.equal(matchBenchmarkCity(sheet, "Noida, Uttar Pradesh")?.city, "Noida");
  });

  it("falls back to the state's listed city, then to aliases or nothing", () => {
    assert.equal(matchBenchmarkCity(sheet, "Nagpur, Maharashtra")?.city, "Mumbai");
    assert.equal(matchBenchmarkCity(sheet, "Bangalore Urban")?.city, "Bengaluru");
    assert.equal(matchBenchmarkCity(sheet, "Gurgaon")?.city, "Gurugram");
    assert.equal(matchBenchmarkCity(sheet, "Singapore"), null);
    assert.equal(matchBenchmarkCity(sheet, null), null);
  });
});
