import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gaugeMarkCount } from "../gauge.ts";

describe("gaugeMarkCount", () => {
  it("counts a bar gauge's bars", () => {
    assert.equal(gaugeMarkCount({ type: "bars", barCount: 5 }), 5);
  });

  it("reads a needle gauge in eighths", () => {
    assert.equal(gaugeMarkCount({ type: "needle" }), 8);
  });
});
