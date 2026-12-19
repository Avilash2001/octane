/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FillUp, Vehicle } from "@octane/core";
import {
  fillUpFormReducer,
  newFillUpForm,
  scanContextFor,
  scanSlotValues,
  type FillUpForm,
} from "../view-models/log-fill-up-view-model.ts";

const CRETA: Vehicle = {
  id: "veh-1",
  name: "Daily Creta",
  makeModel: "Hyundai Creta",
  distanceUnit: "km",
  volumeUnit: "L",
  currency: "INR",
  defaultFuelVariant: "petrol_normal",
  accentColor: "#F59E0B",
  gauge: { type: "bars", barCount: 5 },
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};
const ACTIVA: Vehicle = { ...CRETA, id: "veh-2", name: "Activa", distanceUnit: "mi", gauge: undefined };

function fillUp(id: string, vehicleId: string, odometer: number, loggedAt: string): FillUp {
  return {
    id,
    vehicleId,
    fuelAmount: 30,
    totalCost: 3000,
    odometer,
    fuelVariant: "petrol_normal",
    loggedAt,
    createdAt: loggedAt,
    updatedAt: loggedAt,
  };
}

describe("scanContextFor: what a Scan photo is read against", () => {
  const FILL_UPS = [
    fillUp("c1", "veh-1", 18000, "2026-12-01T10:00:00.000Z"),
    fillUp("c2", "veh-1", 18600, "2026-12-15T10:00:00.000Z"),
    { ...fillUp("c3", "veh-1", 19400, "2026-12-16T10:00:00.000Z"), deletedAt: "2026-12-16T11:00:00.000Z" },
    fillUp("a1", "veh-2", 4200, "2026-12-05T10:00:00.000Z"),
    fillUp("a2", "veh-2", 4500, "2026-12-14T10:00:00.000Z"),
  ];
  const LAYOUT = { odometer: { x: 0.1, y: 0.2, width: 0.15, height: 0.06 } };
  const contextAt = (atMs: number) =>
    scanContextFor({
      vehicle: CRETA,
      vehicles: [CRETA, ACTIVA],
      fillUps: FILL_UPS,
      benchmarkPrice: 102.5,
      dashboardLayouts: { "veh-1": LAYOUT },
      atMs,
    });

  it("checks a photo taken now against each Vehicle's last odometer", () => {
    const context = contextAt(Date.parse("2026-12-18T09:00:00.000Z"));
    assert.equal(context.lastOdometer, 18600);
    assert.equal(context.benchmarkPrice, 102.5);
    assert.deepEqual(context.gauge, CRETA.gauge);
    assert.deepEqual(context.layout, LAYOUT);
    assert.equal(context.vehicleId, "veh-1");
    assert.deepEqual(context.vehicles, [
      { id: "veh-1", lastOdometer: 18600, distanceUnit: "km", gauge: CRETA.gauge, layout: LAYOUT },
      { id: "veh-2", lastOdometer: 4500, distanceUnit: "mi", gauge: null, layout: null },
    ]);
  });

  it("checks a backfilled photo against the last odometer before the day it was taken", () => {
    const context = contextAt(Date.parse("2026-12-10T09:00:00.000Z"));
    assert.equal(context.lastOdometer, 18000);
    assert.deepEqual(
      context.vehicles?.map((v) => v.lastOdometer),
      [18000, 4200]
    );
  });

  it("knows no last odometer for a photo older than every Fill-Up", () => {
    assert.equal(contextAt(Date.parse("2026-11-01T09:00:00.000Z")).lastOdometer, null);
  });
});

describe("scanSlotValues: the values each photo slot shows beside its thumbnail", () => {
  const scanned = (form: FillUpForm, action: Parameters<typeof fillUpFormReducer>[1]) =>
    fillUpFormReducer(form, action);

  it("shows the odometer and Gauge Reading read off the Dashboard Photo", () => {
    const form = scanned(newFillUpForm(), {
      type: "scanRead",
      slot: "dashboard",
      photoUri: "file:///cache/dashboard.jpg",
      fields: { odometer: { status: "read", value: "18520" } },
      gauge: { status: "unsure", value: 3 },
    });
    assert.deepEqual(scanSlotValues(form, CRETA), { dashboard: "18,520 km · 3 of 5 bars" });
  });

  it("shows Fuel and Cost read off the Pump Photo", () => {
    const form = scanned(newFillUpForm(), {
      type: "scanRead",
      slot: "pump",
      photoUri: "file:///cache/pump.jpg",
      fields: { fuel: { status: "read", value: "4.48" }, cost: { status: "read", value: "500.00" } },
    });
    assert.deepEqual(scanSlotValues(form, CRETA), { pump: "4.48 L · ₹500.00" });
  });

  it("shows Reserve as Reserve", () => {
    const form = scanned(newFillUpForm(), {
      type: "scanRead",
      slot: "dashboard",
      photoUri: "file:///cache/dashboard.jpg",
      fields: { odometer: { status: "not-found" } },
      gauge: { status: "read", value: "reserve" },
    });
    assert.deepEqual(scanSlotValues(form, CRETA), { dashboard: "Reserve" });
  });

  it("drops a value the rider changed, and says when a photo gave nothing", () => {
    const form = [
      {
        type: "scanRead",
        slot: "pump",
        photoUri: "file:///cache/pump.jpg",
        fields: { fuel: { status: "read", value: "4.48" }, cost: { status: "read", value: "500.00" } },
      },
      { type: "inputTyped", field: "cost", text: "505" },
      {
        type: "scanRead",
        slot: "dashboard",
        photoUri: "file:///cache/dashboard.jpg",
        fields: { odometer: { status: "not-found" } },
      },
    ].reduce(
      (state, action) => fillUpFormReducer(state, action as Parameters<typeof fillUpFormReducer>[1]),
      newFillUpForm()
    );
    assert.deepEqual(scanSlotValues(form, CRETA), { pump: "4.48 L", dashboard: "Nothing read" });
  });
});
