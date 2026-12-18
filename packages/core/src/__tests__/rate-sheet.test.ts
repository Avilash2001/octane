import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  BUNDLED_RATE_SHEET,
  checkRateSheet,
  chooseRateSheet,
  type RateSheet,
} from "../rate-sheet.ts";

const BUNDLED_PATH = new URL("../rate-sheet-v1.json", import.meta.url);
const PAGES_PATH = new URL("../../../../docs/rate-sheet-v1.json", import.meta.url);

/** A fresh, mutable copy of a valid Rate Sheet as plain JSON. */
function validJson(): any {
  return JSON.parse(readFileSync(BUNDLED_PATH, "utf8"));
}

function rejection(json: unknown): string {
  const result = checkRateSheet(json);
  assert.equal(result.ok, false, "expected the sheet to be rejected");
  return result.ok ? "" : result.reason;
}

describe("Rate Sheet contract", () => {
  it("keeps the Pages copy and the bundled copy byte-identical", () => {
    assert.ok(readFileSync(PAGES_PATH).equals(readFileSync(BUNDLED_PATH)));
  });

  it("passes the check in both copies", () => {
    for (const path of [PAGES_PATH, BUNDLED_PATH]) {
      const result = checkRateSheet(JSON.parse(readFileSync(path, "utf8")));
      assert.ok(result.ok, result.ok ? "" : result.reason);
    }
  });

  it("prices 14 Benchmark Cities: metro petrol and diesel Published, the rest Manual", () => {
    assert.equal(BUNDLED_RATE_SHEET.cities.length, 14);
    const metros = ["Delhi", "Mumbai", "Chennai", "Kolkata"];
    for (const c of BUNDLED_RATE_SHEET.cities) {
      const fuelKind = metros.includes(c.city) ? "published" : "manual";
      assert.deepEqual([c.petrol.kind, c.diesel.kind, c.cng.kind], [fuelKind, fuelKind, "manual"], c.city);
    }
  });
});

describe("checkRateSheet", () => {
  it("accepts a valid sheet", () => {
    const result = checkRateSheet(validJson());
    assert.ok(result.ok);
    assert.deepEqual(result.sheet, BUNDLED_RATE_SHEET);
  });

  it("rejects an unknown schema version", () => {
    const json = validJson();
    json.schemaVersion = 2;
    assert.match(rejection(json), /schema version/);
    delete json.schemaVersion;
    assert.match(rejection(json), /schema version/);
  });

  it("rejects anything that isn't a sheet", () => {
    for (const json of [null, "text", 42, []]) rejection(json);
  });

  it("rejects missing cities", () => {
    const json = validJson();
    json.cities = json.cities.filter((c: { city: string }) => c.city !== "Pune");
    assert.match(rejection(json), /missing cities: Pune/);
    json.cities = [];
    assert.match(rejection(json), /cities are missing/);
    delete json.cities;
    assert.match(rejection(json), /cities are missing/);
  });

  it("rejects a city listed twice", () => {
    const json = validJson();
    json.cities.push(json.cities[0]);
    assert.match(rejection(json), /listed twice/);
  });

  it("rejects missing fields", () => {
    const cases: [string, (json: any) => void][] = [
      ["checkedAt", (j) => delete j.checkedAt],
      ["lastPostingDate", (j) => delete j.lastPostingDate],
      ["source", (j) => delete j.source],
      ["city", (j) => delete j.cities[0].city],
      ["state", (j) => delete j.cities[0].state],
      ["cng", (j) => delete j.cities[3].cng],
      ["value", (j) => delete j.cities[1].diesel.value],
      ["kind", (j) => delete j.cities[1].diesel.kind],
      ["setOn", (j) => delete j.cities[1].diesel.setOn],
    ];
    for (const [field, drop] of cases) {
      const json = validJson();
      drop(json);
      assert.match(rejection(json), new RegExp(field), field);
    }
  });

  it("rejects malformed dates", () => {
    const json = validJson();
    json.cities[0].petrol.setOn = "2026-13-40";
    rejection(json);
    const other = validJson();
    other.checkedAt = "yesterday";
    rejection(other);
  });

  it("rejects non-positive and implausible prices", () => {
    for (const value of [0, -102.12, 3, 1021.2, Number.NaN, "102.12"]) {
      const json = validJson();
      json.cities[0].petrol.value = value;
      rejection(json);
    }
  });

  it("rejects an unknown rate kind", () => {
    const json = validJson();
    json.cities[2].cng.kind = "scraped";
    assert.match(rejection(json), /kind "scraped" is unknown/);
  });
});

describe("chooseRateSheet", () => {
  const at = (checkedAt: string): RateSheet => ({ ...BUNDLED_RATE_SHEET, checkedAt });
  const older = at("2026-12-11T00:00:00.000Z");
  const newer = at("2026-12-15T07:31:00.000Z");

  it("picks the bundled sheet when nothing is stored", () => {
    assert.equal(chooseRateSheet(null, older), older);
  });

  it("picks a stored sheet checked later than the bundle", () => {
    assert.equal(chooseRateSheet(newer, older), newer);
  });

  it("picks a bundle checked later than the stored sheet", () => {
    assert.equal(chooseRateSheet(older, newer), newer);
  });
});
