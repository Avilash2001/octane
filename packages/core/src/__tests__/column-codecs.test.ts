import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  gaugeFromColumns,
  gaugeReadingFromColumn,
  gaugeReadingToColumn,
  gaugeToColumns,
} from "../column-codecs.ts";

describe("gaugeReading column codecs", () => {
  it("round-trips numeric mark counts and reserve", () => {
    assert.equal(gaugeReadingToColumn(3), "3");
    assert.equal(gaugeReadingFromColumn("3"), 3);
    assert.equal(gaugeReadingToColumn(0), "0");
    assert.equal(gaugeReadingFromColumn("0"), 0);
    assert.equal(gaugeReadingToColumn("reserve"), "reserve");
    assert.equal(gaugeReadingFromColumn("reserve"), "reserve");
  });

  it("maps null and undefined to null", () => {
    assert.equal(gaugeReadingToColumn(null), null);
    assert.equal(gaugeReadingToColumn(undefined), null);
    assert.equal(gaugeReadingFromColumn(null), null);
    assert.equal(gaugeReadingFromColumn(undefined), null);
  });

  it("returns null for unreadable text", () => {
    for (const bad of ["", "abc", "-1", "2.5"]) {
      assert.equal(gaugeReadingFromColumn(bad), null, `expected null for ${JSON.stringify(bad)}`);
    }
  });
});

describe("gauge column codecs", () => {
  it("round-trips a needle gauge with a null bar count", () => {
    const cols = gaugeToColumns({ type: "needle" });
    assert.deepEqual(cols, { gauge_type: "needle", gauge_bar_count: null });
    assert.deepEqual(gaugeFromColumns(cols), { type: "needle" });
  });

  it("round-trips a bar gauge with its bar count", () => {
    const cols = gaugeToColumns({ type: "bars", barCount: 8 });
    assert.deepEqual(cols, { gauge_type: "bars", gauge_bar_count: 8 });
    assert.deepEqual(gaugeFromColumns(cols), { type: "bars", barCount: 8 });
  });

  it("reads null or zero bar counts and unknown types back as no gauge", () => {
    assert.deepEqual(gaugeToColumns(null), { gauge_type: null, gauge_bar_count: null });
    assert.deepEqual(gaugeToColumns(undefined), { gauge_type: null, gauge_bar_count: null });
    assert.equal(gaugeFromColumns({ gauge_type: "bars", gauge_bar_count: null }), null);
    assert.equal(gaugeFromColumns({ gauge_type: "bars", gauge_bar_count: 0 }), null);
    assert.equal(gaugeFromColumns({ gauge_type: "digital", gauge_bar_count: 5 }), null);
    assert.equal(gaugeFromColumns({}), null);
  });
});
