import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fetchLocationFuelPrice, resolveLocalFuelPriceQuote } from "../fuel-prices.ts";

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
    assert.equal(delhiPetrol.pricePerDisplayUnit, 94.77);

    const mumbaiDiesel = resolveLocalFuelPriceQuote({
      variant: "diesel_normal",
      countryCode: "IN",
      regionLabel: "Mumbai, Maharashtra",
      volumeUnit: "L",
    });
    assert.equal(mumbaiDiesel.currency, "INR");
    assert.equal(mumbaiDiesel.regionLabel, "Mumbai, IN");
    assert.equal(mumbaiDiesel.pricePerDisplayUnit, 90.03);

    const blrXp95 = resolveLocalFuelPriceQuote({
      variant: "petrol_xp95",
      countryCode: "IN",
      regionLabel: "Bangalore",
      volumeUnit: "L",
    });
    assert.equal(blrXp95.regionLabel, "Bengaluru, IN");
    assert.ok(blrXp95.pricePerDisplayUnit > 102.92);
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
