/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FILL_UP_DRAFT_LIFETIME_MS,
  fillUpDraftAfter,
  fillUpDraftOutlives,
  startFillUpDraft,
} from "../view-models/fill-up-draft.ts";
import {
  fillUpFormReducer,
  newFillUpForm,
  type FillUpFormAction,
} from "../view-models/log-fill-up-view-model.ts";

const NOW = Date.parse("2026-12-18T09:00:00.000Z");
const HOUR_MS = 60 * 60 * 1000;

const PUMP_READ: FillUpFormAction = {
  type: "scanRead",
  slot: "pump",
  photoUri: "file:///cache/pump.jpg",
  fields: { fuel: { status: "read", value: "4.48" }, cost: { status: "read", value: "500.00" } },
  vehicleId: "veh-1",
};

describe("startFillUpDraft: the first photo read starts the Fill-Up Draft", () => {
  it("keeps the form as the photo left it, for the Vehicle it was read for", () => {
    const draft = startFillUpDraft(newFillUpForm(), PUMP_READ, { nowMs: NOW, takenAtMs: null });
    assert.deepEqual(draft, {
      startedAtMs: NOW,
      form: fillUpFormReducer(newFillUpForm(), PUMP_READ),
    });
    assert.equal(draft?.form.vehicleId, "veh-1");
  });

  it("runs from when a gallery photo was taken, never from later than now", () => {
    const taken = NOW - 2 * HOUR_MS;
    assert.equal(
      startFillUpDraft(newFillUpForm(), PUMP_READ, { nowMs: NOW, takenAtMs: taken })?.startedAtMs,
      taken
    );
    assert.equal(
      startFillUpDraft(newFillUpForm(), PUMP_READ, { nowMs: NOW, takenAtMs: NOW + HOUR_MS })
        ?.startedAtMs,
      NOW
    );
  });

  it("starts none for a photo older than a draft lives: it only fills the form", () => {
    const taken = NOW - FILL_UP_DRAFT_LIFETIME_MS - 1;
    assert.equal(
      startFillUpDraft(newFillUpForm(), PUMP_READ, { nowMs: NOW, takenAtMs: taken }),
      null
    );
  });
});

describe("a Fill-Up Draft's Vehicle", () => {
  const draft = startFillUpDraft(newFillUpForm(), PUMP_READ, { nowMs: NOW, takenAtMs: null })!;

  it("follows a Vehicle switch inside the draft: still the one draft, tied to the new Vehicle", () => {
    const switched = fillUpFormReducer(draft.form, { type: "vehicleSelected", vehicleId: "veh-2" });
    const after = fillUpDraftAfter(draft, switched);
    assert.equal(after.startedAtMs, draft.startedAtMs);
    assert.equal(after.form.vehicleId, "veh-2");
    assert.equal(after.form.inputs.fuel, "4.48");
  });

  it("outlives its Vehicle only while that Vehicle is in the Garage", () => {
    assert.equal(fillUpDraftOutlives(draft, ["veh-1", "veh-2"]), true);
    assert.equal(fillUpDraftOutlives(draft, ["veh-2"]), false);
  });
});
