/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  METALLIC_FINISHES,
  resolveMetallicFinish,
} from "../theme/metallic-finishes.ts";
import type { FillUp, Vehicle } from "@octane/core";
import {
  buildPreviewPass,
  currencyChoices,
  describeFillUpImpact,
  draftFromVehicle,
  keepUnchangedFinish,
  UNIT_PRESETS,
  validateVehicleDraft,
  type VehicleDraft,
  type VehicleDraftValues,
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

const SAVED_VEHICLE: Vehicle = {
  id: "veh-1",
  name: "Daily Creta",
  makeModel: "Hyundai Creta",
  year: 2024,
  licensePlate: "KA 01 AB 1234",
  distanceUnit: "km",
  volumeUnit: "L",
  currency: "INR",
  defaultFuelVariant: "petrol_xp95",
  tankCapacity: 50,
  // Legacy bright-dot hex that resolves to British Racing.
  accentColor: "#10B981",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const SAVED_FILL_UPS: FillUp[] = [
  {
    id: "fill-1",
    vehicleId: "veh-1",
    fuelAmount: 35,
    totalCost: 3600,
    odometer: 18000,
    fuelVariant: "petrol_normal",
    loggedAt: "2026-01-10T10:00:00.000Z",
    createdAt: "2026-01-10T10:00:00.000Z",
    updatedAt: "2026-01-10T10:00:00.000Z",
  },
  {
    id: "fill-2",
    vehicleId: "veh-1",
    fuelAmount: 40,
    totalCost: 4000,
    odometer: 18520,
    fuelVariant: "petrol_normal",
    loggedAt: "2026-01-20T10:00:00.000Z",
    createdAt: "2026-01-20T10:00:00.000Z",
    updatedAt: "2026-01-20T10:00:00.000Z",
  },
];

function editValues(overrides: Partial<VehicleDraftValues> = {}): VehicleDraftValues {
  return {
    name: "Daily Creta",
    makeModel: "Hyundai Creta",
    year: 2024,
    distanceUnit: "km",
    volumeUnit: "L",
    currency: "INR",
    defaultFuelVariant: "petrol_xp95",
    accentColor: "#10B981",
    ...overrides,
  };
}

describe("draftFromVehicle", () => {
  it("fills the form with every detail set when the Vehicle was added", () => {
    assert.deepEqual(draftFromVehicle(SAVED_VEHICLE), {
      name: "Daily Creta",
      makeModel: "Hyundai Creta",
      year: "2024",
      unitPreset: "metric",
      currency: "INR",
      defaultFuelVariant: "petrol_xp95",
      finishId: "racing-emerald",
    });
  });

  it("leaves blank what was never set, and picks the imperial preset", () => {
    const draft = draftFromVehicle({
      ...SAVED_VEHICLE,
      makeModel: undefined,
      year: undefined,
      distanceUnit: "mi",
      volumeUnit: "gal",
    });
    assert.equal(draft.makeModel, "");
    assert.equal(draft.year, "");
    assert.equal(draft.unitPreset, "imperial");
  });

  it("round-trips through validation unchanged", () => {
    const { values } = validateVehicleDraft(draftFromVehicle(SAVED_VEHICLE), {
      submitted: true,
      currentYear: CURRENT_YEAR,
    });
    assert.ok(values);
    assert.deepEqual(keepUnchangedFinish(SAVED_VEHICLE, values), editValues());
  });
});

describe("keepUnchangedFinish", () => {
  it("keeps the Vehicle's own accent while its finish is unchanged", () => {
    const values = editValues({ accentColor: "#34D399" }); // British Racing's curated accent
    assert.equal(keepUnchangedFinish(SAVED_VEHICLE, values).accentColor, "#10B981");
  });

  it("takes the new accent once another finish is chosen", () => {
    const values = editValues({ accentColor: "#7DD3FC" });
    assert.equal(keepUnchangedFinish(SAVED_VEHICLE, values).accentColor, "#7DD3FC");
  });
});

describe("currencyChoices", () => {
  it("offers the presets, plus the Vehicle's own currency when it is not one", () => {
    assert.deepEqual(currencyChoices("INR"), ["INR", "USD", "AED", "SGD", "EUR", "GBP"]);
    assert.deepEqual(currencyChoices("JPY"), [
      "INR", "USD", "AED", "SGD", "EUR", "GBP", "JPY",
    ]);
  });
});

describe("describeFillUpImpact", () => {
  it("says nothing when no past Fill-Up is affected", () => {
    assert.equal(describeFillUpImpact(SAVED_VEHICLE, editValues({ name: "Renamed" }), 2), null);
    assert.equal(
      describeFillUpImpact(SAVED_VEHICLE, editValues({ distanceUnit: "mi", volumeUnit: "gal" }), 0),
      null
    );
  });

  it("explains that a unit change converts past Fill-Ups", () => {
    const impact = describeFillUpImpact(
      SAVED_VEHICLE,
      editValues({ distanceUnit: "mi", volumeUnit: "gal" }),
      2
    );
    assert.equal(impact?.title, "Update 2 Fill-Ups?");
    assert.match(impact?.message ?? "", /converted to mi and gal/);
    assert.doesNotMatch(impact?.message ?? "", /currenc/i);
  });

  it("explains that a currency change relabels past costs without converting", () => {
    const impact = describeFillUpImpact(SAVED_VEHICLE, editValues({ currency: "USD" }), 1);
    assert.equal(impact?.title, "Update 1 Fill-Up?");
    assert.match(impact?.message ?? "", /show in USD/);
    assert.match(impact?.message ?? "", /doesn't convert between currencies/);
  });
});

describe("buildPreviewPass while editing", () => {
  it("shows the Vehicle's own stats", () => {
    const pass = buildPreviewPass(draftFromVehicle(SAVED_VEHICLE), {
      units: SAVED_VEHICLE,
      fillUps: SAVED_FILL_UPS,
    });
    assert.equal(pass.economyValue, "13.0");
    assert.equal(pass.fillUpCountLabel, "2 Fill-Ups");
    assert.equal(pass.odometerLabel, "18,520 km");
  });

  it("re-expresses them in the units being chosen", () => {
    const pass = buildPreviewPass(
      { ...draftFromVehicle(SAVED_VEHICLE), unitPreset: "imperial" },
      { units: SAVED_VEHICLE, fillUps: SAVED_FILL_UPS }
    );
    // 520 km on 40 L (13 km/L) is ~30.6 MPG.
    assert.equal(pass.economyValue, "30.6");
    assert.equal(pass.economyUnit, "MPG");
    assert.equal(pass.odometerLabel, "11,508 mi");
  });
});
