/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readScan, type ScanContext } from "../scan/scan-reader.ts";
import { dashboardFrame, pumpFrame } from "./scan-frames.ts";

/**
 * A garage of three: the Creta (selected, last filled at 18,000 km), the
 * Activa (last filled at 4,200 km) and the Bullet (last filled at 31,000 km).
 */
const GARAGE: ScanContext = {
  benchmarkPrice: 102.92,
  vehicleId: "creta",
  lastOdometer: 18000,
  vehicles: [
    { id: "creta", lastOdometer: 18000, distanceUnit: "km" },
    { id: "activa", lastOdometer: 4200, distanceUnit: "km" },
    { id: "bullet", lastOdometer: 31000, distanceUnit: "km" },
  ],
};

describe("Scan Reader: the odometer picks the Vehicle", () => {
  it("matches the one other Vehicle the odometer fits, and reads the odometer against it", () => {
    const reading = readScan([dashboardFrame(["ODO", "4350", "km"])], GARAGE);
    assert.equal(reading.matchedVehicleId, "activa");
    assert.deepEqual(reading.fields.odometer, { status: "read", value: "4350" });
  });

  it("matches without an ODO label, and snaps once that Vehicle's odometer is steady", () => {
    const frame = dashboardFrame(["10:45"], ["TRIP", "A", "150.2"], ["31480"]);
    const reading = readScan([frame, frame, frame], GARAGE);
    assert.equal(reading.matchedVehicleId, "bullet");
    assert.deepEqual(reading.fields.odometer, { status: "read", value: "31480" });
    assert.equal(reading.steady, true);
  });

  it("matches nothing when the odometer fits the selected Vehicle itself", () => {
    const reading = readScan([dashboardFrame(["ODO", "18520", "km"])], GARAGE);
    assert.equal(reading.matchedVehicleId, null);
    assert.deepEqual(reading.fields.odometer, { status: "read", value: "18520" });
  });

  it("matches nothing when the odometer fits no Vehicle", () => {
    const reading = readScan([dashboardFrame(["ODO", "95000", "km"])], GARAGE);
    assert.equal(reading.matchedVehicleId, null);
    assert.deepEqual(reading.fields.odometer, { status: "unsure", value: "95000" });
  });

  it("matches nothing when the odometer fits several Vehicles", () => {
    const twins: ScanContext = {
      ...GARAGE,
      vehicles: [
        ...GARAGE.vehicles!,
        { id: "activa-2", lastOdometer: 4000, distanceUnit: "km" },
      ],
    };
    const reading = readScan([dashboardFrame(["ODO", "4350", "km"])], twins);
    assert.equal(reading.matchedVehicleId, null);
    // Still read against the selected Vehicle, which it doesn't fit.
    assert.deepEqual(reading.fields.odometer, { status: "unsure", value: "4350" });
  });

  it("matches nothing when the odometer fits both the selected Vehicle and another", () => {
    const close: ScanContext = {
      ...GARAGE,
      vehicles: [
        ...GARAGE.vehicles!,
        { id: "creta-2", lastOdometer: 18100, distanceUnit: "km" },
      ],
    };
    const reading = readScan([dashboardFrame(["ODO", "18520", "km"])], close);
    assert.equal(reading.matchedVehicleId, null);
  });

  it("never matches a Vehicle with no Fill-Up yet", () => {
    const fresh: ScanContext = {
      ...GARAGE,
      vehicles: [...GARAGE.vehicles!, { id: "new", lastOdometer: null, distanceUnit: "km" }],
    };
    const reading = readScan([dashboardFrame(["ODO", "95000", "km"])], fresh);
    assert.equal(reading.matchedVehicleId, null);
  });

  it("never matches a Vehicle whose distance unit isn't the one the dashboard shows", () => {
    const reading = readScan([dashboardFrame(["ODO", "4350", "mi"])], GARAGE);
    assert.equal(reading.matchedVehicleId, null);
  });

  it("matches nothing from a pump photo", () => {
    const reading = readScan(
      [pumpFrame({ amount: "500.00", volume: "4.86", rate: "102.92" })],
      GARAGE
    );
    assert.equal(reading.matchedVehicleId, null);
  });

  it("matches nothing when it only knows the selected Vehicle", () => {
    const reading = readScan([dashboardFrame(["ODO", "4350", "km"])], {
      benchmarkPrice: 102.92,
      lastOdometer: 18000,
    });
    assert.equal(reading.matchedVehicleId, null);
  });
});
