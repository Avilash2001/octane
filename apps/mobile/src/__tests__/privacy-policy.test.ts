/// <reference types="node" />
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { describe, it } from "node:test";

/**
 * GitHub Pages serves docs/ for the Rate Sheet alone. The privacy policy,
 * Account Deletion and email-confirmed pages live on the landing site
 * (ADR 0006), whose own tests check them.
 */
const docs = new URL("../../../../docs/", import.meta.url);

describe("what GitHub Pages serves from docs/", () => {
  it("is no page for people to read: those are on octane.avilash.org", () => {
    assert.deepEqual(readdirSync(docs).filter((name) => name.endsWith(".html")), []);
    assert.ok(!existsSync(new URL("privacy-policy.md", docs)), "and no second copy of the policy");
  });

  it("still holds the Rate Sheet, which every build in use downloads", () => {
    assert.ok(existsSync(new URL("rate-sheet-v1.json", docs)));
  });
});
