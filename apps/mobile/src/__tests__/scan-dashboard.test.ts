/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readScan, type ScanContext } from "../scan/scan-reader.ts";
import { dashboardFrame, frameOf, pumpFrame } from "./scan-frames.ts";

/** A Vehicle last filled at 18,000 km, with petrol at ₹102.92/L. */
const CONTEXT: ScanContext = { benchmarkPrice: 102.92, lastOdometer: 18000 };

describe("Scan Reader: dashboard odometer", () => {
  it("reads the number by the ODO label", () => {
    const reading = readScan(
      [dashboardFrame(["TRIP", "A", "245.3"], ["ODO", "18520", "km"])],
      CONTEXT
    );
    assert.equal(reading.kind, "dashboard");
    assert.deepEqual(reading.fields.odometer, { status: "read", value: "18520" });
  });

  it("without an ODO label, reads the number above the last odometer by a sensible distance", () => {
    const reading = readScan([dashboardFrame(["245.3"], ["18520"])], CONTEXT);
    assert.equal(reading.kind, "dashboard");
    assert.deepEqual(reading.fields.odometer, { status: "read", value: "18520" });
  });

  it("never takes a trip meter below the last odometer, even a whole one", () => {
    const reading = readScan([dashboardFrame(["TRIP", "A", "245"], ["850"])], CONTEXT);
    assert.deepEqual(reading.fields.odometer, { status: "not-found" });
  });

  it("is unsure of a number far beyond the last odometer with no ODO label", () => {
    const reading = readScan([dashboardFrame(["km"], ["31200"])], CONTEXT);
    assert.deepEqual(reading.fields.odometer, { status: "unsure", value: "31200" });
  });

  describe("on a nearly new Vehicle, where every other number would fit too", () => {
    const NEW_BIKE: ScanContext = { benchmarkPrice: 102.92, lastOdometer: 20 };

    for (const [what, row] of [
      ["the clock", ["10:45"]],
      ["the clock with AM/PM", ["9:05", "PM"]],
      ["the temperature", ["28°C"]],
      ["the temperature unit apart", ["31", "°C"]],
      ["distance to empty", ["DTE", "120", "km"]],
      ["range to empty", ["RANGE", "145"]],
      ["average economy", ["AVG", "45", "km/L"]],
      ["average economy by its unit", ["52km/L"]],
      ["the speed", ["60", "km/h"]],
    ] as const) {
      it(`rejects ${what}`, () => {
        const reading = readScan([dashboardFrame(row, ["312"])], NEW_BIKE);
        assert.equal(reading.kind, "dashboard");
        assert.deepEqual(reading.fields.odometer, { status: "read", value: "312" });
      });
    }

    it("rejects them all on one busy cluster", () => {
      const reading = readScan(
        [
          dashboardFrame(
            ["10:45", "28°C"],
            ["TRIP", "A", "245.3"],
            ["DTE", "120", "km"],
            ["AVG", "45.2", "km/L"],
            ["312", "km"]
          ),
        ],
        NEW_BIKE
      );
      assert.deepEqual(reading.fields.odometer, { status: "read", value: "312" });
    });
  });

  describe("a rolling drum odometer", () => {
    it("drops the tenths drum read as a digit of its own", () => {
      // Only a few km old: the tenths digit alone would fit as well.
      const reading = readScan([dashboardFrame(["00012", "7"])], {
        benchmarkPrice: null,
        lastOdometer: 5,
      });
      assert.deepEqual(reading.fields.odometer, { status: "read", value: "12" });
    });

    it("drops the tenths drum run into the number, when only that fits", () => {
      const reading = readScan([dashboardFrame(["0185203"])], CONTEXT);
      assert.deepEqual(reading.fields.odometer, { status: "read", value: "18520" });
    });

    it("drops the tenths drum run into the number by an ODO label", () => {
      const reading = readScan([dashboardFrame(["ODO", "185203"])], CONTEXT);
      assert.deepEqual(reading.fields.odometer, { status: "read", value: "18520" });
    });

    it("drops tenths read as a decimal", () => {
      const reading = readScan([dashboardFrame(["ODO", "18520.3"])], CONTEXT);
      assert.deepEqual(reading.fields.odometer, { status: "read", value: "18520" });
    });
  });

  describe("read, unsure or not found", () => {
    it("is unsure of a number by the ODO label that's below the last odometer", () => {
      const reading = readScan([dashboardFrame(["ODO", "17520"])], CONTEXT);
      assert.deepEqual(reading.fields.odometer, { status: "unsure", value: "17520" });
    });

    it("is unsure when two whole numbers fit, and guesses the nearer", () => {
      const reading = readScan([dashboardFrame(["18950"], ["18520"])], CONTEXT);
      assert.deepEqual(reading.fields.odometer, { status: "unsure", value: "18520" });
    });

    it("reads the number by the ODO label before the Vehicle's first Fill-Up", () => {
      const reading = readScan([dashboardFrame(["TRIP", "245.3"], ["ODO", "312"])], {
        benchmarkPrice: null,
        lastOdometer: null,
      });
      assert.deepEqual(reading.fields.odometer, { status: "read", value: "312" });
    });

    it("only guesses an unlabelled number before the Vehicle's first Fill-Up", () => {
      const reading = readScan([dashboardFrame(["TRIP", "245.3"], ["312"])], {
        benchmarkPrice: null,
        lastOdometer: null,
      });
      assert.deepEqual(reading.fields.odometer, { status: "unsure", value: "312" });
    });

    it("finds nothing on a cluster with no odometer in view", () => {
      const reading = readScan([dashboardFrame(["10:45"], ["TRIP", "B", "88.4"])], CONTEXT);
      assert.equal(reading.kind, "dashboard");
      assert.deepEqual(reading.fields.odometer, { status: "not-found" });
      assert.equal(reading.steady, false);
    });

    it("fills no pump field from a dashboard", () => {
      const reading = readScan([dashboardFrame(["ODO", "18520"], ["AVG", "45.2", "km/L"])], CONTEXT);
      assert.deepEqual(reading.fields.fuel, { status: "not-found" });
      assert.deepEqual(reading.fields.cost, { status: "not-found" });
      assert.deepEqual(reading.fields.pricePerUnit, { status: "not-found" });
    });
  });

  describe("across frames", () => {
    const good = dashboardFrame(["ODO", "18520"]);

    it("goes with the odometer most frames agree on", () => {
      const glare = dashboardFrame(["ODO", "18580"]);
      const reading = readScan([good, glare, good], CONTEXT);
      assert.deepEqual(reading.fields.odometer, { status: "read", value: "18520" });
    });

    it("is steady once the same read odometer wins the last three frames", () => {
      assert.equal(readScan([good, good], CONTEXT).steady, false);
      assert.equal(readScan([good, good, good], CONTEXT).steady, true);
    });

    it("is never steady on an unsure odometer", () => {
      const below = dashboardFrame(["ODO", "17520"]);
      assert.equal(readScan([below, below, below], CONTEXT).steady, false);
    });
  });
});

describe("Scan Reader: telling a dashboard from a pump", () => {
  it("knows a pump display, even where its amount would fit as an odometer", () => {
    const reading = readScan(
      [pumpFrame({ amount: "500.00", volume: "4.86", rate: "102.92" })],
      { benchmarkPrice: 102.92, lastOdometer: 420 }
    );
    assert.equal(reading.kind, "pump");
    assert.deepEqual(reading.fields.odometer, { status: "not-found" });
    assert.deepEqual(reading.fields.cost, { status: "read", value: "500.00" });
  });

  it("knows an unlabelled pump display by how its numbers multiply out", () => {
    const reading = readScan([frameOf([["102.92"], ["4.86"], ["500.00"]])], CONTEXT);
    assert.equal(reading.kind, "pump");
  });

  it("knows a pump display that also shows the time", () => {
    const reading = readScan(
      [frameOf([["10:45"], ["SALE", "500.00"], ["LITRE", "4.86"], ["RATE", "102.92"]])],
      CONTEXT
    );
    assert.equal(reading.kind, "pump");
  });

  it("knows a dashboard whose economy unit reads like a pump's rate", () => {
    const reading = readScan(
      [dashboardFrame(["18520", "km"], ["AVG", "45.2", "km/L"], ["10:45"])],
      CONTEXT
    );
    assert.equal(reading.kind, "dashboard");
    assert.deepEqual(reading.fields.odometer, { status: "read", value: "18520" });
  });

  it("knows a dashboard from its odometer alone", () => {
    const reading = readScan([dashboardFrame(["18520"])], CONTEXT);
    assert.equal(reading.kind, "dashboard");
  });
});
