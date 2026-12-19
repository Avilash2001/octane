/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  METALLIC_FINISHES,
  resolveMetallicFinish,
} from "../theme/metallic-finishes.ts";
import { findModelProfile, type FillUp, type Vehicle } from "@octane/core";
import {
  buildPreviewPass,
  capacityNudgeVehicle,
  changeUnitPreset,
  currencyChoices,
  describeFillUpImpact,
  draftFromVehicle,
  keepUnchangedCapacity,
  keepUnchangedFinish,
  modelSuggestions,
  selectModelProfile,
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
  tankCapacity: "",
  gaugeType: "none",
  barCount: null,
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
      tankCapacity: null,
      gauge: null,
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

  it("shows a Model Profile's claimed economy, greyed, before any Fill-Up", () => {
    const pass = buildPreviewPass({ ...DRAFT, makeModel: "TVS Jupiter 125" });
    assert.equal(pass.economyValue, "~50");
    assert.equal(pass.economyNote, "claimed for this model");
    assert.equal(pass.economyMuted, true);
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
    tankCapacity: 50,
    gauge: null,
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
      tankCapacity: "50",
      gaugeType: "none",
      barCount: null,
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
    // Two ₹ top-ups into the draft's 50 L tank, 520 km apart: 25–50 L burned,
    // the same Economy Range the overview shows.
    assert.equal(pass.economyValue, "10–21");
    assert.equal(pass.economyNote, "learning · 2 fills");
    assert.equal(pass.fillUpCountLabel, "2 Fill-Ups");
    assert.equal(pass.odometerLabel, "18,520 km");
  });

  it("re-expresses them in the units being chosen", () => {
    // Switching units converts the typed capacity too, as the form does.
    const pass = buildPreviewPass(
      changeUnitPreset(draftFromVehicle(SAVED_VEHICLE), "imperial"),
      { units: SAVED_VEHICLE, fillUps: SAVED_FILL_UPS }
    );
    assert.equal(pass.economyUnit, "MPG");
    assert.equal(pass.odometerLabel, "11,508 mi");
    // 10.4–20.8 km/L is 24.5–48.9 MPG.
    assert.equal(pass.economyValue, "24–49");
  });

  it("follows the Tank Capacity being typed", () => {
    const history = { units: SAVED_VEHICLE, fillUps: SAVED_FILL_UPS };
    const draft = draftFromVehicle(SAVED_VEHICLE);
    // Without a capacity two partial fills give no range at all.
    assert.equal(buildPreviewPass({ ...draft, tankCapacity: "" }, history).economyValue, "--");
    // A 45 L tank: the first fill left at most 10 L of room and the second at
    // most 5 L, so the 40 L top-up burned 30–45 L over 520 km.
    assert.equal(buildPreviewPass({ ...draft, tankCapacity: "45" }, history).economyValue, "12–17");
  });
});

function jupiter() {
  const profile = findModelProfile("TVS Jupiter 125");
  assert.ok(profile);
  return profile;
}

function validate(draft: VehicleDraft) {
  return validateVehicleDraft(draft, { submitted: true, currentYear: CURRENT_YEAR });
}

describe("Model Profile prefill", () => {
  it("suggests popular models as the make and model is typed", () => {
    const suggestions = modelSuggestions("jupiter 1", "metric");
    assert.deepEqual(suggestions.map((s) => s.label), ["TVS Jupiter 125"]);
    assert.equal(suggestions[0]?.detail, "5.1 L tank · 5 bars");
    assert.equal(
      modelSuggestions("jupiter 1", "imperial")[0]?.detail,
      "1.347 gal tank · 5 bars"
    );
    assert.deepEqual(modelSuggestions("  ", "metric"), []);
    assert.deepEqual(modelSuggestions("Hyundai Creta", "metric"), []);
  });

  it("still offers a model typed out in full, so picking it prefills", () => {
    assert.deepEqual(
      modelSuggestions("TVS Jupiter 125", "metric").map((s) => s.label),
      ["TVS Jupiter 125"]
    );
    // A name that is also the start of another model offers both.
    assert.deepEqual(
      modelSuggestions("TVS Jupiter", "metric").map((s) => s.label).sort(),
      ["TVS Jupiter", "TVS Jupiter 125"]
    );
  });

  it("picking TVS Jupiter 125 prefills 5.1 L and its 5-bar gauge", () => {
    const draft = selectModelProfile({ ...DRAFT, makeModel: "jup" }, jupiter());
    assert.equal(draft.makeModel, "TVS Jupiter 125");
    assert.equal(draft.tankCapacity, "5.1");
    assert.equal(draft.gaugeType, "bars");
    assert.equal(draft.barCount, 5);
    assert.deepEqual(validate(draft).values?.tankCapacity, 5.1);
    assert.deepEqual(validate(draft).values?.gauge, { type: "bars", barCount: 5 });
  });

  it("lets the rider change the prefilled values", () => {
    const draft = {
      ...selectModelProfile(DRAFT, jupiter()),
      tankCapacity: "5.3",
      barCount: 6,
    };
    const { values } = validate(draft);
    assert.equal(values?.tankCapacity, 5.3);
    assert.deepEqual(values?.gauge, { type: "bars", barCount: 6 });
  });

  it("prefills the capacity in gallons for an imperial Vehicle", () => {
    const draft = selectModelProfile({ ...DRAFT, unitPreset: "imperial" }, jupiter());
    // 5.1 L is 1.347 US gal.
    assert.equal(draft.tankCapacity, "1.347");
    assert.equal(validate(draft).values?.tankCapacity, 1.347);
  });

  it("prefills a needle gauge without a bar count", () => {
    const swift = findModelProfile("Maruti Suzuki Swift");
    assert.ok(swift);
    const draft = selectModelProfile(DRAFT, swift);
    assert.equal(draft.tankCapacity, "37");
    assert.equal(draft.gaugeType, "needle");
    assert.deepEqual(validate(draft).values?.gauge, { type: "needle" });
  });

  it("saves free-text make and model with nothing prefilled", () => {
    const { values } = validate({ ...DRAFT, makeModel: "Ola S1 Pro" });
    assert.equal(values?.makeModel, "Ola S1 Pro");
    assert.equal(values?.tankCapacity, null);
    assert.equal(values?.gauge, null);
  });
});

describe("changeUnitPreset", () => {
  it("converts a typed capacity so it keeps meaning the same tank", () => {
    const imperial = changeUnitPreset({ ...DRAFT, tankCapacity: "37" }, "imperial");
    assert.equal(imperial.unitPreset, "imperial");
    assert.equal(imperial.tankCapacity, "9.774");
    assert.equal(changeUnitPreset(imperial, "metric").tankCapacity, "37");
  });

  it("leaves blank or unreadable capacity text alone", () => {
    assert.equal(changeUnitPreset(DRAFT, "imperial").tankCapacity, "");
    assert.equal(
      changeUnitPreset({ ...DRAFT, tankCapacity: "abc" }, "imperial").tankCapacity,
      "abc"
    );
  });
});

describe("Tank Capacity and gauge validation", () => {
  it("never blocks saving when both are left empty", () => {
    const { values, errors } = validate(DRAFT);
    assert.deepEqual(errors, {});
    assert.equal(values?.tankCapacity, null);
    assert.equal(values?.gauge, null);
  });

  it("rejects a capacity that is not a positive amount", () => {
    for (const tankCapacity of ["0", "-3", "abc", "1.2.3", "900"]) {
      const { values, errors } = validate({ ...DRAFT, tankCapacity });
      assert.equal(values, null, tankCapacity);
      assert.match(errors.tankCapacity ?? "", /blank/i, tankCapacity);
    }
  });

  it("accepts a comma as the decimal separator", () => {
    assert.equal(validate({ ...DRAFT, tankCapacity: "5,1" }).values?.tankCapacity, 5.1);
  });

  it("saves no gauge, without blocking, while a bar gauge has no bar count", () => {
    const { values, errors } = validate({ ...DRAFT, gaugeType: "bars", barCount: null });
    assert.deepEqual(errors, {});
    assert.equal(values?.gauge, null);
  });

  it("forgets a bar count once the gauge is not bars", () => {
    const { values } = validate({ ...DRAFT, gaugeType: "needle", barCount: 5 });
    assert.deepEqual(values?.gauge, { type: "needle" });
  });
});

describe("draftFromVehicle with a capacity and gauge", () => {
  it("fills the capacity in the Vehicle's units and its gauge", () => {
    const draft = draftFromVehicle({
      ...SAVED_VEHICLE,
      distanceUnit: "mi",
      volumeUnit: "gal",
      tankCapacity: 13.2,
      gauge: { type: "bars", barCount: 8 },
    });
    assert.equal(draft.tankCapacity, "13.2");
    assert.equal(draft.gaugeType, "bars");
    assert.equal(draft.barCount, 8);
  });

  it("leaves both blank on a Vehicle without them", () => {
    const draft = draftFromVehicle({ ...SAVED_VEHICLE, tankCapacity: undefined, gauge: null });
    assert.equal(draft.tankCapacity, "");
    assert.equal(draft.gaugeType, "none");
    assert.equal(draft.barCount, null);
  });
});

describe("capacityNudgeVehicle", () => {
  const noCapacity = (id: string, name: string): Vehicle => ({
    ...SAVED_VEHICLE,
    id,
    name,
    tankCapacity: undefined,
  });

  it("nudges a Vehicle without a Tank Capacity, the active one first", () => {
    const vehicles = [noCapacity("a", "Alpha"), noCapacity("b", "Bravo")];
    assert.equal(capacityNudgeVehicle(vehicles, [], "b")?.id, "b");
    assert.equal(capacityNudgeVehicle(vehicles, [], null)?.id, "a");
  });

  it("never nudges a Vehicle that has a capacity", () => {
    assert.equal(capacityNudgeVehicle([SAVED_VEHICLE], [], SAVED_VEHICLE.id), null);
  });

  it("never returns once answered or dismissed", () => {
    const vehicles = [noCapacity("a", "Alpha"), noCapacity("b", "Bravo")];
    assert.equal(capacityNudgeVehicle(vehicles, ["a"], "a")?.id, "b");
    assert.equal(capacityNudgeVehicle(vehicles, ["a", "b"], "a"), null);
  });

  it("skips archived Vehicles", () => {
    const archived = { ...noCapacity("a", "Alpha"), deletedAt: "2026-02-01T00:00:00.000Z" };
    assert.equal(capacityNudgeVehicle([archived], [], "a"), null);
  });
});

describe("keepUnchangedCapacity", () => {
  it("keeps the exact capacity, converted, when the rider left the field as shown", () => {
    const vehicle = { ...SAVED_VEHICLE, tankCapacity: 45.678 };
    // Shown as "45.68" in litres; as "12.067" once switched to gallons.
    assert.equal(
      keepUnchangedCapacity(vehicle, editValues({ tankCapacity: 45.68 })).tankCapacity,
      45.678
    );
    const imperial = keepUnchangedCapacity(
      vehicle,
      editValues({ volumeUnit: "gal", distanceUnit: "mi", tankCapacity: 12.067 })
    );
    assert.ok(Math.abs((imperial.tankCapacity ?? 0) - 45.678 / 3.785411784) < 1e-12);
  });

  it("takes a capacity the rider changed or cleared", () => {
    assert.equal(
      keepUnchangedCapacity(SAVED_VEHICLE, editValues({ tankCapacity: 45 })).tankCapacity,
      45
    );
    assert.equal(
      keepUnchangedCapacity(SAVED_VEHICLE, editValues({ tankCapacity: null })).tankCapacity,
      null
    );
  });
});
