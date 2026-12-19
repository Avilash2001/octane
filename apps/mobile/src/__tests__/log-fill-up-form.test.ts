/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FillUp } from "@octane/core";
import {
  fillUpFormOf,
  firstFieldToCheck,
  fillUpFormReducer,
  newFillUpForm,
  photoDaysAgo,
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
      scanTags: {},
      photos: {},
      dateFromPhoto: null,
      layoutCandidate: null,
      gaugeQuestionSkipped: false,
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
      scanTags: {},
      photos: {},
      dateFromPhoto: null,
      layoutCandidate: null,
      gaugeQuestionSkipped: false,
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

  it("keeps the gauge question skipped, until another Vehicle is picked", () => {
    const skipped = fillUpFormReducer(newFillUpForm(), { type: "gaugeQuestionSkipped" });
    assert.equal(skipped.gaugeQuestionSkipped, true);
    assert.deepEqual(JSON.parse(JSON.stringify(skipped)), skipped);
    const switched = fillUpFormReducer(skipped, { type: "vehicleSelected", vehicleId: "veh-2" });
    assert.equal(switched.gaugeQuestionSkipped, false);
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

  describe("a Scan", () => {
    const PUMP_READ: FillUpFormAction = {
      type: "scanRead",
      slot: "pump",
      photoUri: "file:///cache/pump-1.jpg",
      fields: {
        fuel: { status: "read", value: "4.86" },
        cost: { status: "unsure", value: "500.00" },
        odometer: { status: "not-found" },
      },
    };

    it("fills each value it read into the inputs as text, tagged by how sure it is", () => {
      const form = fillUpFormReducer(newFillUpForm(), PUMP_READ);
      assert.deepEqual(form.inputs, { fuel: "4.86", cost: "500.00", odometer: "" });
      assert.deepEqual(form.scanTags, { fuel: "scanned", cost: "check", odometer: "unread" });
      assert.deepEqual(form.photos, { pump: "file:///cache/pump-1.jpg" });
    });

    it("leaves a typed value alone where it couldn't read", () => {
      const typed = fillUpFormReducer(newFillUpForm(), {
        type: "inputTyped",
        field: "odometer",
        text: "18420",
      });
      const form = fillUpFormReducer(typed, PUMP_READ);
      assert.equal(form.inputs.odometer, "18420");
      assert.equal(form.scanTags.odometer, undefined);
    });

    it("drops a field's tag once the rider edits it, and only that field's", () => {
      const scanned = fillUpFormReducer(newFillUpForm(), PUMP_READ);
      const form = fillUpFormReducer(scanned, { type: "inputTyped", field: "fuel", text: "4.8" });
      assert.deepEqual(form.scanTags, { cost: "check", odometer: "unread" });
    });

    it("leaves the Tank full answer unset, so the guess runs on the scanned amounts", () => {
      assert.equal(fillUpFormReducer(newFillUpForm(), PUMP_READ).fullFillAnswer, null);
    });

    it("replaces the slot's photo when it is taken again", () => {
      const once = fillUpFormReducer(newFillUpForm(), PUMP_READ);
      const twice = fillUpFormReducer(once, { ...PUMP_READ, photoUri: "file:///cache/pump-2.jpg" } as FillUpFormAction);
      assert.deepEqual(twice.photos, { pump: "file:///cache/pump-2.jpg" });
    });

    describe("from a Dashboard Photo", () => {
      const DASHBOARD_READ: FillUpFormAction = {
        type: "scanRead",
        slot: "dashboard",
        photoUri: "file:///cache/dashboard-1.jpg",
        fields: { odometer: { status: "read", value: "18520" } },
        gauge: { status: "unsure", value: 3 },
      };

      it("presets the Gauge Reading it suggests, tagged like the other fields", () => {
        const form = fillUpFormReducer(newFillUpForm(), DASHBOARD_READ);
        assert.equal(form.gaugeReading, 3);
        assert.deepEqual(form.scanTags, { odometer: "scanned", gauge: "check" });
      });

      it("suggests Reserve as the engine's own Gauge Reading", () => {
        const form = fillUpFormReducer(newFillUpForm(), {
          ...DASHBOARD_READ,
          gauge: { status: "read", value: "reserve" },
        } as FillUpFormAction);
        assert.equal(form.gaugeReading, "reserve");
        assert.equal(form.scanTags.gauge, "scanned");
      });

      it("drops the gauge's tag once the rider taps a reading, keeping the tap", () => {
        const scanned = fillUpFormReducer(newFillUpForm(), DASHBOARD_READ);
        const form = fillUpFormReducer(scanned, { type: "gaugeReadingSet", gaugeReading: 2 });
        assert.equal(form.gaugeReading, 2);
        assert.deepEqual(form.scanTags, { odometer: "scanned" });
      });

      it("drops the gauge's tag with the reading when another Vehicle is selected", () => {
        const scanned = fillUpFormReducer(newFillUpForm(), DASHBOARD_READ);
        const form = fillUpFormReducer(scanned, { type: "vehicleSelected", vehicleId: "veh-2" });
        assert.equal(form.gaugeReading, null);
        assert.equal(form.scanTags.gauge, undefined);
      });

      it("leaves a tapped reading alone where it couldn't read the gauge", () => {
        const tapped = fillUpFormReducer(newFillUpForm(), { type: "gaugeReadingSet", gaugeReading: 4 });
        const form = fillUpFormReducer(tapped, {
          ...DASHBOARD_READ,
          gauge: { status: "not-found" },
        } as FillUpFormAction);
        assert.equal(form.gaugeReading, 4);
        assert.equal(form.scanTags.gauge, undefined);

        const blank = fillUpFormReducer(newFillUpForm(), {
          ...DASHBOARD_READ,
          gauge: { status: "not-found" },
        } as FillUpFormAction);
        assert.equal(blank.scanTags.gauge, "unread");
      });
    });

    it("ties the form to the Vehicle the photo was read for", () => {
      const form = fillUpFormReducer(
        { ...newFillUpForm(), fuelVariantOverride: "petrol_xp95" },
        { ...PUMP_READ, vehicleId: "veh-1" } as FillUpFormAction
      );
      assert.equal(form.vehicleId, "veh-1");
      assert.equal(form.fuelVariantOverride, "petrol_xp95");
    });

    it("switches to the Vehicle a Dashboard Photo's odometer matched, by the Vehicle-select rules", () => {
      const onCreta: FillUpForm = {
        ...newFillUpForm(),
        vehicleId: "veh-1",
        fuelVariantOverride: "petrol_xp95",
        gaugeReading: 2,
      };
      const form = fillUpFormReducer(onCreta, {
        type: "scanRead",
        slot: "dashboard",
        photoUri: "file:///cache/dashboard-1.jpg",
        fields: { odometer: { status: "read", value: "4350" } },
        gauge: { status: "read", value: 3 },
        vehicleId: "veh-2",
        switchesVehicle: true,
        layout: { odometer: { x: 0.1, y: 0.2, width: 0.15, height: 0.06 } },
      });
      assert.equal(form.vehicleId, "veh-2");
      assert.equal(form.fuelVariantOverride, null);
      assert.equal(form.gaugeReading, 3);
      assert.equal(form.inputs.odometer, "4350");
      assert.equal(form.layoutCandidate?.vehicleId, "veh-2");
    });

    it("names the first field to check, in form order", () => {
      assert.equal(firstFieldToCheck(fillUpFormReducer(newFillUpForm(), PUMP_READ)), "cost");
      assert.equal(firstFieldToCheck(newFillUpForm()), null);
    });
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

describe("fillUpFormReducer: the Dashboard Layout candidate", () => {
  const ODOMETER_BOX = { x: 0.13, y: 0.24, width: 0.15, height: 0.06 };
  const scanned = fillUpFormReducer(newFillUpForm(), {
    type: "scanRead",
    slot: "dashboard",
    photoUri: "file:///cache/dashboard.jpg",
    fields: { odometer: { status: "read", value: "18520" } },
    gauge: { status: "read", value: 3 },
    vehicleId: "veh-1",
    layout: { odometer: ODOMETER_BOX },
  });

  it("keeps a Dashboard Photo's layout with the odometer and Gauge Reading it read", () => {
    assert.deepEqual(scanned.layoutCandidate, {
      vehicleId: "veh-1",
      layout: { odometer: ODOMETER_BOX },
      odometer: "18520",
      gaugeReading: 3,
    });
  });

  it("keeps it through a Pump Photo", () => {
    const form = fillUpFormReducer(scanned, {
      type: "scanRead",
      slot: "pump",
      photoUri: "file:///cache/pump.jpg",
      fields: { fuel: { status: "read", value: "4.48" }, cost: { status: "read", value: "500" } },
    });
    assert.deepEqual(form.layoutCandidate, scanned.layoutCandidate);
  });

  it("drops it when the rider picks another Vehicle: the photo wasn't this one's", () => {
    const form = fillUpFormReducer(scanned, { type: "vehicleSelected", vehicleId: "veh-2" });
    assert.equal(form.layoutCandidate, null);
  });
});

describe("a gallery photo's date", () => {
  const pumpImport = (daysAgo: number | undefined): FillUpFormAction => ({
    type: "scanRead",
    slot: "pump",
    photoUri: "file:///cache/ImagePicker/pump.jpg",
    fields: { fuel: { status: "read", value: "4.48" } },
    daysAgo,
  });
  const dashboardImport = (daysAgo: number | undefined): FillUpFormAction => ({
    type: "scanRead",
    slot: "dashboard",
    photoUri: "file:///cache/ImagePicker/dashboard.jpg",
    fields: { odometer: { status: "read", value: "18520" } },
    daysAgo,
  });
  const apply = (...actions: FillUpFormAction[]) =>
    actions.reduce(fillUpFormReducer, newFillUpForm());

  it("sets the Fill-Up's day and says it came from that photo", () => {
    const form = apply(pumpImport(2));
    assert.equal(form.daysAgo, 2);
    assert.equal(form.dateFromPhoto, "pump");
  });

  it("goes with the Pump Photo's day whichever photo came first", () => {
    assert.equal(apply(pumpImport(2), dashboardImport(3)).daysAgo, 2);
    assert.equal(apply(dashboardImport(3), pumpImport(2)).daysAgo, 2);
    assert.equal(apply(dashboardImport(3), pumpImport(2)).dateFromPhoto, "pump");
  });

  it("is the rider's own once they change the day", () => {
    const form = apply(pumpImport(2), { type: "daysAgoSet", daysAgo: 3 });
    assert.equal(form.daysAgo, 3);
    assert.equal(form.dateFromPhoto, null);
  });

  it("leaves the day alone for a photo with no date, or a camera photo", () => {
    const form = apply({ type: "daysAgoSet", daysAgo: 4 }, pumpImport(undefined));
    assert.equal(form.daysAgo, 4);
    assert.equal(form.dateFromPhoto, null);
  });
});

describe("photoDaysAgo", () => {
  // Fri 18 Dec 2026, 09:30 local time.
  const NOW = new Date(2026, 11, 18, 9, 30).getTime();

  it("counts local calendar days, not 24-hour spans", () => {
    assert.equal(photoDaysAgo(new Date(2026, 11, 18, 0, 5).getTime(), NOW), 0);
    assert.equal(photoDaysAgo(new Date(2026, 11, 17, 23, 50).getTime(), NOW), 1);
    assert.equal(photoDaysAgo(new Date(2026, 11, 16, 10, 0).getTime(), NOW), 2);
    assert.equal(photoDaysAgo(new Date(2026, 9, 19, 12, 0).getTime(), NOW), 60);
  });

  it("treats a photo stamped later than now as today", () => {
    assert.equal(photoDaysAgo(new Date(2026, 11, 19, 8, 0).getTime(), NOW), 0);
  });

  it("gives no day for a photo older than a backfill can go", () => {
    assert.equal(photoDaysAgo(new Date(2026, 9, 18, 12, 0).getTime(), NOW), null);
  });
});
