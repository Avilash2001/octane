import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { guessFullFill } from "../full-fill.ts";

describe("guessFullFill", () => {
  it("guesses partial for a prepaid round cost", () => {
    assert.equal(guessFullFill({ totalCost: 200, fuelAmount: 1.94 }), "partial");
  });

  it("guesses partial for a round dollar cost", () => {
    assert.equal(guessFullFill({ totalCost: 40, fuelAmount: 10.71 }), "partial");
  });

  it("guesses partial for a whole number of litres at an odd cost", () => {
    assert.equal(guessFullFill({ totalCost: 205.68, fuelAmount: 2 }), "partial");
  });

  it("guesses partial for a half number of litres", () => {
    assert.equal(guessFullFill({ totalCost: 462.81, fuelAmount: 4.5 }), "partial");
  });

  it("guesses full where the pump stopped on its own", () => {
    assert.equal(guessFullFill({ totalCost: 487.23, fuelAmount: 4.73 }), "full");
  });

  it("guesses full for an odd cost and odd gallons", () => {
    assert.equal(guessFullFill({ totalCost: 37.82, fuelAmount: 10.13 }), "full");
  });
});
