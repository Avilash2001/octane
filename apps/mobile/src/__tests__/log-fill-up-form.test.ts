/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FillUp } from "@octane/core";
import {
  fillUpFormOf,
  fillUpFormReducer,
  newFillUpForm,
  type FillUpForm,
  type FillUpFormAction,
} from "../view-models/log-fill-up-view-model.ts";

const PAST: FillUp = {
  id: "fill-1",
  vehicleId: "veh-1",
  fuelAmount: 35.5,
  totalCost: 3550,
  odometer: 18420,
  fuelVariant: "petrol_normal",
  loggedAt: "2026-12-10T10:00:00.000Z",
  createdAt: "2026-12-10T10:00:00.000Z",
  updatedAt: "2026-12-10T10:00:00.000Z",
};

describe("fillUpFormReducer", () => {
  it("starts a Log Fill-Up form empty, following the active Vehicle", () => {
    assert.deepEqual(newFillUpForm(), {
      vehicleId: null,
      fuelVariantOverride: null,
      inputs: { fuel: "", cost: "", odometer: "" },
      gaugeReading: null,
      fullFillAnswer: null,
      daysAgo: 0,
      stationName: "",
      notes: "",
    });
  });

  it("starts an Edit Fill-Up form from the Fill-Up as logged", () => {
    const form = fillUpFormOf({
      ...PAST,
      fuelVariant: "petrol_xp95",
      fullFill: "full",
      gaugeReading: 2,
      stationName: "IOCL Indiranagar",
      notes: "Tyres checked",
    });
    assert.deepEqual(form, {
      vehicleId: "veh-1",
      fuelVariantOverride: "petrol_xp95",
      inputs: { fuel: "35.5", cost: "3550", odometer: "18420" },
      gaugeReading: 2,
      fullFillAnswer: "full",
      daysAgo: 0,
      stationName: "IOCL Indiranagar",
      notes: "Tyres checked",
    });
  });

  it("keeps an Edit form's unknown Full Fill and missing details empty", () => {
    const form = fillUpFormOf(PAST);
    assert.equal(form.fullFillAnswer, null);
    assert.equal(form.gaugeReading, null);
    assert.equal(form.stationName, "");
    assert.equal(form.notes, "");
  });

  it("changes only the typed input", () => {
    const form = fillUpFormReducer(newFillUpForm(), {
      type: "inputTyped",
      field: "cost",
      text: "3500",
    });
    assert.deepEqual(form.inputs, { fuel: "", cost: "3500", odometer: "" });
  });

  it("resets the Fuel Variant and Gauge Reading when another Vehicle is selected, keeping the rest", () => {
    const filled = {
      ...newFillUpForm(),
      vehicleId: "veh-1",
      fuelVariantOverride: "petrol_xp95" as const,
      inputs: { fuel: "35", cost: "3500", odometer: "18420" },
      gaugeReading: 3,
      fullFillAnswer: "full" as const,
      daysAgo: 2,
      stationName: "HPCL",
      notes: "Trip",
    };
    const form = fillUpFormReducer(filled, { type: "vehicleSelected", vehicleId: "veh-2" });
    assert.deepEqual(form, {
      ...filled,
      vehicleId: "veh-2",
      fuelVariantOverride: null,
      gaugeReading: null,
    });
  });

  it("changes only the field each named action sets", () => {
    const start = { ...newFillUpForm(), gaugeReading: 2 };
    const cases: [FillUpFormAction, Partial<FillUpForm>][] = [
      [
        { type: "fuelVariantSelected", fuelVariant: "diesel_normal" },
        { fuelVariantOverride: "diesel_normal" },
      ],
      [{ type: "gaugeReadingSet", gaugeReading: "reserve" }, { gaugeReading: "reserve" }],
      [{ type: "gaugeReadingSet", gaugeReading: null }, { gaugeReading: null }],
      [{ type: "fullFillAnswered", fullFill: "full" }, { fullFillAnswer: "full" }],
      [{ type: "daysAgoSet", daysAgo: 3 }, { daysAgo: 3 }],
      [{ type: "stationNameTyped", text: "BPCL MG Road" }, { stationName: "BPCL MG Road" }],
      [{ type: "notesTyped", text: "Highway run" }, { notes: "Highway run" }],
    ];
    for (const [action, changed] of cases) {
      assert.deepEqual(fillUpFormReducer(start, action), { ...start, ...changed }, action.type);
    }
  });

  it("stays a plain serialisable value", () => {
    const form = [
      { type: "vehicleSelected", vehicleId: "veh-2" },
      { type: "inputTyped", field: "fuel", text: "12,5" },
      { type: "gaugeReadingSet", gaugeReading: "reserve" },
      { type: "notesTyped", text: "Night fill" },
    ].reduce<FillUpForm>(
      (state, action) => fillUpFormReducer(state, action as FillUpFormAction),
      newFillUpForm()
    );
    assert.deepEqual(JSON.parse(JSON.stringify(form)), form);
  });
});
