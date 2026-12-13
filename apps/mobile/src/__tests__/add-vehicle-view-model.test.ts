/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  METALLIC_FINISHES,
  resolveMetallicFinish,
} from "../theme/metallic-finishes.ts";
import {
  buildPreviewPass,
  UNIT_PRESETS,
  validateVehicleDraft,
  type VehicleDraft,
} from "../view-models/add-vehicle-view-model.ts";

const DRAFT: VehicleDraft = {
  name: "  Daily Creta ",
  makeModel: " Hyundai Creta ",
  year: "2024",
  unitPreset: "metric",
  currency: "INR",
  defaultFuelVariant: "petrol_normal",
  finishId: "cobalt-carbon",
};

const CURRENT_YEAR = 2026;

describe("validateVehicleDraft", () => {
  it("turns a complete draft into a trimmed Vehicle with its preset units", () => {
    const { errors, values } = validateVehicleDraft(DRAFT, {
      submitted: true,
      currentYear: CURRENT_YEAR,
    });
    assert.deepEqual(errors, {});
    assert.deepEqual(values, {
      name: "Daily Creta",
      makeModel: "Hyundai Creta",
      year: 2024,
      distanceUnit: "km",
      volumeUnit: "L",
      currency: "INR",
      defaultFuelVariant: "petrol_normal",
      accentColor: "#7DD3FC",
    });
  });

  it("maps the imperial preset to miles and gallons", () => {
    const { values } = validateVehicleDraft(
      { ...DRAFT, unitPreset: "imperial" },
      { submitted: true, currentYear: CURRENT_YEAR }
    );
    assert.equal(values?.distanceUnit, "mi");
    assert.equal(values?.volumeUnit, "gal");
  });

  it("persists every curated finish so it resolves back to the same finish", () => {
    for (const finish of METALLIC_FINISHES) {
      const { values } = validateVehicleDraft(
        { ...DRAFT, finishId: finish.id },
        { submitted: true, currentYear: CURRENT_YEAR }
      );
      assert.ok(values, finish.id);
      assert.equal(resolveMetallicFinish(values.accentColor).id, finish.id);
    }
  });

  it("leaves optional make, model and year out when blank", () => {
    const { values } = validateVehicleDraft(
      { ...DRAFT, makeModel: "   ", year: "" },
      { submitted: true, currentYear: CURRENT_YEAR }
    );
    assert.equal(values?.makeModel, undefined);
    assert.equal(values?.year, undefined);
  });

  it("requires a Vehicle name, but only shows the error once submitted", () => {
    const blank = { ...DRAFT, name: "  " };
    const pristine = validateVehicleDraft(blank, {
      submitted: false,
      currentYear: CURRENT_YEAR,
    });
    assert.equal(pristine.values, null);
    assert.deepEqual(pristine.errors, {});

    const submitted = validateVehicleDraft(blank, {
      submitted: true,
      currentYear: CURRENT_YEAR,
    });
    assert.equal(submitted.values, null);
    assert.match(submitted.errors.name ?? "", /name/i);
  });

  it("rejects a model year that is not a plausible four-digit year", () => {
    for (const year of ["19", "1899", "2028", "20x4"]) {
      const { values, errors } = validateVehicleDraft(
        { ...DRAFT, year },
        { submitted: true, currentYear: CURRENT_YEAR }
      );
      assert.equal(values, null, year);
      assert.match(errors.year ?? "", /year/i, year);
    }
  });

  it("accepts next year's model year", () => {
    const { values } = validateVehicleDraft(
      { ...DRAFT, year: "2027" },
      { submitted: true, currentYear: CURRENT_YEAR }
    );
    assert.equal(values?.year, 2027);
  });
});

describe("buildPreviewPass", () => {
  it("previews the draft as a brand-new Vehicle Pass in the chosen finish", () => {
    const pass = buildPreviewPass({ ...DRAFT, finishId: "crimson-satin" });
    assert.equal(pass.name, "Daily Creta");
    assert.equal(pass.subtitle, "Hyundai Creta");
    assert.equal(pass.finish.label, "Crimson Satin");
    assert.equal(pass.fuelVariantLabel, "Petrol");
    assert.equal(pass.economyValue, "--");
    assert.equal(pass.economyUnit, "km/L");
    assert.equal(pass.odometerLabel, null);
    assert.equal(pass.fillUpCountLabel, "No Fill-Ups yet");
    assert.equal(pass.isActive, true);
  });

  it("falls back to a placeholder name and imperial economy units", () => {
    const pass = buildPreviewPass({
      ...DRAFT,
      name: " ",
      makeModel: "",
      year: "2019",
      unitPreset: "imperial",
    });
    assert.equal(pass.name, "Your Vehicle");
    assert.equal(pass.subtitle, "2019");
    assert.equal(pass.economyUnit, "MPG");
  });
});

describe("UNIT_PRESETS", () => {
  it("labels both presets with their distance and volume units", () => {
    assert.deepEqual(
      UNIT_PRESETS.map((p) => [p.id, p.distanceUnit, p.volumeUnit]),
      [
        ["metric", "km", "L"],
        ["imperial", "mi", "gal"],
      ]
    );
  });
});
