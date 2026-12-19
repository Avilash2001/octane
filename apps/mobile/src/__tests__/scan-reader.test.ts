/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readScan, type ScanContext } from "../scan/scan-reader.ts";
import { frameOf, pumpFrame } from "./scan-frames.ts";

/** Normal petrol in Bengaluru, ₹/L. */
const CONTEXT: ScanContext = { benchmarkPrice: 102.92 };

describe("Scan Reader: pump display", () => {
  it("reads the fuel, the cost and the price per unit when they check out", () => {
    const reading = readScan(
      [pumpFrame({ amount: "500.00", volume: "4.86", rate: "102.92" })],
      CONTEXT
    );
    assert.equal(reading.kind, "pump");
    assert.deepEqual(reading.fields.cost, { status: "read", value: "500.00" });
    assert.deepEqual(reading.fields.fuel, { status: "read", value: "4.86" });
    assert.deepEqual(reading.fields.pricePerUnit, { status: "read", value: "102.92" });
  });

  it("finds the values by how they multiply out, whatever order the display shows them in", () => {
    const reading = readScan([frameOf([["102.92"], ["4.86"], ["500.00"]])], CONTEXT);
    assert.deepEqual(reading.fields.cost, { status: "read", value: "500.00" });
    assert.deepEqual(reading.fields.fuel, { status: "read", value: "4.86" });
  });

  it("is unsure when two readings multiply out and nothing tells them apart", () => {
    // With no benchmark, 5.00 could be the price and 100.00 the litres.
    const reading = readScan([frameOf([["100.00"], ["5.00"], ["500.00"]])], {
      benchmarkPrice: null,
    });
    assert.equal(reading.fields.cost.status, "unsure");
    assert.equal(reading.steady, false);
  });

  it("corrects a single misread segment digit when only one fix multiplies out", () => {
    // The 8 in 4.86 read as a 3.
    const reading = readScan(
      [pumpFrame({ amount: "500.00", volume: "4.36", rate: "102.92" })],
      CONTEXT
    );
    assert.deepEqual(reading.fields.fuel, { status: "read", value: "4.86" });
    assert.deepEqual(reading.fields.cost, { status: "read", value: "500.00" });
  });

  it("puts back a dropped decimal point when only one place fits", () => {
    const reading = readScan(
      [pumpFrame({ amount: "50000", volume: "4.86", rate: "102.92" })],
      CONTEXT
    );
    assert.deepEqual(reading.fields.cost, { status: "read", value: "500.00" });
  });

  it("is unsure of values that multiply out at a price far from the Local Benchmark Price", () => {
    const reading = readScan(
      [pumpFrame({ amount: "500.00", volume: "4.86", rate: "102.92" })],
      { benchmarkPrice: 70 }
    );
    assert.deepEqual(reading.fields.cost, { status: "unsure", value: "500.00" });
    assert.deepEqual(reading.fields.fuel, { status: "unsure", value: "4.86" });
  });

  it("is unsure of labelled values that don't multiply out and can't be fixed", () => {
    const reading = readScan(
      [pumpFrame({ amount: "500.00", volume: "7.12", rate: "102.92" })],
      CONTEXT
    );
    assert.deepEqual(reading.fields.cost, { status: "unsure", value: "500.00" });
    assert.deepEqual(reading.fields.fuel, { status: "unsure", value: "7.12" });
    assert.equal(reading.steady, false);
  });

  it("reports a field it couldn't find as not found", () => {
    const reading = readScan([pumpFrame({ amount: "500.00", rate: "102.92" })], CONTEXT);
    assert.deepEqual(reading.fields.fuel, { status: "not-found" });
    assert.deepEqual(reading.fields.cost, { status: "unsure", value: "500.00" });
  });

  it("reads nothing from a frame with no numbers", () => {
    const reading = readScan([frameOf([["INDIAN", "OIL"], ["SERVO"]])], CONTEXT);
    assert.equal(reading.kind, null);
    assert.deepEqual(reading.fields, {
      cost: { status: "not-found" },
      fuel: { status: "not-found" },
      pricePerUnit: { status: "not-found" },
      odometer: { status: "not-found" },
    });
  });

  describe("a preset amount", () => {
    it("is passed over for the amount delivered", () => {
      const reading = readScan(
        [pumpFrame({ preset: "500.00", amount: "498.40", volume: "4.84", rate: "102.92" })],
        CONTEXT
      );
      assert.deepEqual(reading.fields.cost, { status: "read", value: "498.40" });
      assert.deepEqual(reading.fields.fuel, { status: "read", value: "4.84" });
    });

    it("is never taken as the cost, even when it would multiply out", () => {
      const reading = readScan(
        [pumpFrame({ preset: "500.00", volume: "4.86", rate: "102.92" })],
        CONTEXT
      );
      assert.deepEqual(reading.fields.cost, { status: "not-found" });
    });
  });
});

describe("Scan Reader: across frames", () => {
  const good = pumpFrame({ amount: "500.00", volume: "4.86", rate: "102.92" });

  it("goes with the value most frames agree on, so one bad frame doesn't decide it", () => {
    const glare = pumpFrame({ amount: "500.00", volume: "4.96", rate: "102.92" });
    const reading = readScan([good, glare, good], CONTEXT);
    assert.deepEqual(reading.fields.fuel, { status: "read", value: "4.86" });
  });

  it("lets frames that check out outvote frames that don't", () => {
    const misread = pumpFrame({ amount: "500.00", volume: "7.12", rate: "102.92" });
    const reading = readScan([misread, misread, good], CONTEXT);
    assert.deepEqual(reading.fields.fuel, { status: "read", value: "4.86" });
  });

  it("is steady once the same checked values win the last three frames", () => {
    assert.equal(readScan([good, good], CONTEXT).steady, false);
    assert.equal(readScan([good, good, good], CONTEXT).steady, true);
  });

  it("is not steady while the display is still counting", () => {
    const counting = [
      pumpFrame({ amount: "300.00", volume: "2.91", rate: "102.92" }),
      pumpFrame({ amount: "400.00", volume: "3.89", rate: "102.92" }),
      good,
    ];
    assert.equal(readScan(counting, CONTEXT).steady, false);
    assert.equal(readScan([...counting, good, good], CONTEXT).steady, true);
  });

  it("is never steady on unsure values", () => {
    const off = pumpFrame({ amount: "500.00", volume: "4.86", rate: "102.92" });
    assert.equal(readScan([off, off, off], { benchmarkPrice: 70 }).steady, false);
  });
});
