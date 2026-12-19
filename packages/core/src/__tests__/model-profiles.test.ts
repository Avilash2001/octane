import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  findModelProfile,
  MODEL_PROFILES,
  modelProfileLabel,
  searchModelProfiles,
} from "../model-profiles.ts";

describe("Model Profiles", () => {
  it("bundles about 30 popular Indian scooters, motorcycles and hatchbacks", () => {
    assert.ok(MODEL_PROFILES.length >= 25 && MODEL_PROFILES.length <= 40);
    const kinds = new Set(MODEL_PROFILES.map((p) => p.kind));
    assert.deepEqual([...kinds].sort(), ["car", "motorcycle", "scooter"]);
  });

  it("gives every profile a unique id and label, a capacity, a gauge and a claimed economy", () => {
    const ids = new Set(MODEL_PROFILES.map((p) => p.id));
    const labels = new Set(MODEL_PROFILES.map((p) => modelProfileLabel(p).toLowerCase()));
    assert.equal(ids.size, MODEL_PROFILES.length);
    assert.equal(labels.size, MODEL_PROFILES.length);
    for (const p of MODEL_PROFILES) {
      assert.ok(p.tankCapacityLitres > 0 && p.tankCapacityLitres < 80, p.id);
      assert.ok(p.claimedEconomyKmPerLitre > 5 && p.claimedEconomyKmPerLitre < 100, p.id);
      if (p.gauge.type === "bars") assert.ok(p.gauge.barCount >= 2, p.id);
    }
  });

  it("knows the TVS Jupiter 125: 5.1 L and a 5-bar gauge", () => {
    const jupiter = findModelProfile("TVS Jupiter 125");
    assert.ok(jupiter);
    assert.equal(jupiter.tankCapacityLitres, 5.1);
    assert.deepEqual(jupiter.gauge, { type: "bars", barCount: 5 });
  });

  it("finds a profile by its make and model, ignoring case and spacing", () => {
    assert.equal(findModelProfile("  tvs   JUPITER 125 ")?.id, "tvs-jupiter-125");
    assert.equal(findModelProfile("Hyundai Creta"), null);
    assert.equal(findModelProfile(""), null);
    assert.equal(findModelProfile(undefined), null);
  });

  it("autocompletes from the start of any word in the make or model", () => {
    const labels = searchModelProfiles("jup").map(modelProfileLabel);
    assert.ok(labels.includes("TVS Jupiter 125"));
    assert.ok(labels.every((l) => /jupiter/i.test(l)));

    assert.deepEqual(
      searchModelProfiles("tvs jupiter 12").map(modelProfileLabel),
      ["TVS Jupiter 125"]
    );
    // "swift" alone finds the Maruti Suzuki Swift.
    assert.ok(searchModelProfiles("swift").some((p) => p.id === "maruti-suzuki-swift"));
  });

  it("ranks a make-first match ahead of a match inside the model", () => {
    const [first] = searchModelProfiles("honda");
    assert.equal(first?.make, "Honda");
  });

  it("suggests nothing for blank or unknown text, and caps the list", () => {
    assert.deepEqual(searchModelProfiles("   "), []);
    assert.deepEqual(searchModelProfiles("zzz"), []);
    assert.ok(searchModelProfiles("a", 3).length <= 3);
  });
});
