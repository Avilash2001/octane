import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FuelVariantId } from "../types.ts";
import {
  INDIAN_FUEL_RATES_AS_OF,
  fetchLocationFuelPrice,
  matchIndianCityRate,
  resolveLocalFuelPriceQuote,
} from "../fuel-prices.ts";

describe("Indian fuel price intelligence", () => {
  it("computes Indian city-level quotes for Petrol, XP95, Diesel, and CNG in INR", () => {
    const delhiPetrol = resolveLocalFuelPriceQuote({
      variant: "petrol_normal",
      countryCode: "IN",
      regionLabel: "New Delhi",
      volumeUnit: "L",
    });
    assert.equal(delhiPetrol.currency, "INR");
    assert.equal(delhiPetrol.regionLabel, "Delhi, IN");
    assert.equal(delhiPetrol.pricePerDisplayUnit, 102.12);

    const mumbaiDiesel = resolveLocalFuelPriceQuote({
      variant: "diesel_normal",
      countryCode: "IN",
      regionLabel: "Mumbai, Maharashtra",
      volumeUnit: "L",
    });
    assert.equal(mumbaiDiesel.currency, "INR");
    assert.equal(mumbaiDiesel.regionLabel, "Mumbai, IN");
    assert.equal(mumbaiDiesel.pricePerDisplayUnit, 97.83);

    const blrXp95 = resolveLocalFuelPriceQuote({
      variant: "petrol_xp95",
      countryCode: "IN",
      regionLabel: "Bangalore",
      volumeUnit: "L",
    });
    assert.equal(blrXp95.regionLabel, "Bengaluru, IN");
    assert.ok(
      blrXp95.pricePerDisplayUnit >
        matchIndianCityRate("Bengaluru")!.petrolPerLiter
    );
  });

  it("prefers community cache when local station data exists", async () => {
    const quote = await fetchLocationFuelPrice({
      variant: "petrol_xp95",
      countryCode: "IN",
      regionLabel: "Bengaluru, IN",
      volumeUnit: "L",
      communityAveragePerLiter: 109.5,
    });
    assert.equal(quote.source, "community-cache");
    assert.equal(quote.confidence, "high");
    assert.equal(quote.pricePerDisplayUnit, 109.5);
  });
});

describe("Indian benchmark city rates", () => {
  const metroRate = (regionLabel: string, variant: FuelVariantId) =>
    resolveLocalFuelPriceQuote({ variant, countryCode: "IN", regionLabel, volumeUnit: "L" })
      .pricePerLiter;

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

  it("dates estimated quotes to when the rates were checked, not to now", () => {
    assert.match(INDIAN_FUEL_RATES_AS_OF, /^\d{4}-\d{2}-\d{2}$/);
    const quote = resolveLocalFuelPriceQuote({
      variant: "petrol_normal",
      countryCode: "IN",
      regionLabel: "Delhi, IN",
      volumeUnit: "L",
      now: new Date("2027-03-01T00:00:00Z"),
    });
    assert.equal(quote.source, "regional-index");
    assert.equal(quote.updatedAt.slice(0, 10), INDIAN_FUEL_RATES_AS_OF);

    const live = resolveLocalFuelPriceQuote({
      variant: "petrol_normal",
      countryCode: "IN",
      regionLabel: "Delhi, IN",
      volumeUnit: "L",
      livePricePerLiter: 104,
      now: new Date("2027-03-01T00:00:00Z"),
    });
    assert.equal(live.updatedAt, "2027-03-01T00:00:00.000Z");
  });

  it("treats a non-positive live price as no live price", () => {
    const quote = resolveLocalFuelPriceQuote({
      variant: "petrol_normal",
      countryCode: "IN",
      regionLabel: "Delhi, IN",
      volumeUnit: "L",
      livePricePerLiter: -1,
    });
    assert.equal(quote.pricePerLiter, 102.12);
    assert.equal(quote.source, "regional-index");
    assert.equal(quote.confidence, "estimated");
  });

  it("prices India (Avg) as the mean of the benchmark cities", () => {
    const avg = (variant: FuelVariantId) =>
      resolveLocalFuelPriceQuote({
        variant,
        countryCode: "IN",
        regionLabel: "India (Avg)",
        volumeUnit: "L",
      });
    assert.equal(avg("petrol_normal").regionLabel, "India (Avg)");
    assert.deepEqual(
      (["petrol_normal", "diesel_normal", "cng"] as const).map((v) => avg(v).pricePerLiter),
      [107.99, 97.86, 100.13]
    );
  });

});

describe("matchIndianCityRate", () => {
  it("prefers a named city over its state", () => {
    assert.equal(matchIndianCityRate("Pune, Maharashtra")?.city, "Pune");
    assert.equal(matchIndianCityRate("Noida, Uttar Pradesh")?.city, "Noida");
  });

  it("falls back to the state's listed city, then to aliases or nothing", () => {
    assert.equal(matchIndianCityRate("Nagpur, Maharashtra")?.city, "Mumbai");
    assert.equal(matchIndianCityRate("Bangalore Urban")?.city, "Bengaluru");
    assert.equal(matchIndianCityRate("Gurgaon")?.city, "Gurugram");
    assert.equal(matchIndianCityRate("Singapore"), null);
    assert.equal(matchIndianCityRate(null), null);
  });
});
