import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fetchLocationFuelPrice, resolveLocalFuelPriceQuote } from "../fuel-prices.ts";

describe("Local fuel price intelligence", () => {
  it("computes regional quotes in local volume units", () => {
    const usPremium = resolveLocalFuelPriceQuote({
      variant: "premium_91",
      countryCode: "US",
      volumeUnit: "gal",
    });
    assert.equal(usPremium.currency, "USD");
    assert.ok(usPremium.pricePerDisplayUnit > usPremium.pricePerLiter);
    assert.equal(usPremium.source, "regional-index");

    const inDiesel = resolveLocalFuelPriceQuote({
      variant: "diesel",
      countryCode: "IN",
      volumeUnit: "L",
    });
    assert.equal(inDiesel.currency, "INR");
    assert.equal(inDiesel.pricePerDisplayUnit, inDiesel.pricePerLiter);
  });

  it("prefers community cache when local station data exists", async () => {
    const quote = await fetchLocationFuelPrice({
      variant: "ron_95",
      countryCode: "DE",
      regionLabel: "Berlin, DE",
      volumeUnit: "L",
      communityAveragePerLiter: 1.82,
    });
    assert.equal(quote.source, "community-cache");
    assert.equal(quote.confidence, "high");
    assert.equal(quote.pricePerDisplayUnit, 1.82);
  });
});
