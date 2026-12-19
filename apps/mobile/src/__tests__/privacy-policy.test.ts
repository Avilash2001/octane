/// <reference types="node" />
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { RATE_SHEET_URL } from "../services/rate-sheet-port.ts";

const docs = {
  "privacy-policy.md": readFileSync(
    new URL("../../../../docs/privacy-policy.md", import.meta.url),
    "utf8"
  ),
  "index.html": readFileSync(new URL("../../../../docs/index.html", import.meta.url), "utf8"),
};

describe("privacy policy", () => {
  for (const [name, text] of Object.entries(docs)) {
    it(`${name} declares the Rate Sheet download from GitHub Pages and that it sends no personal data`, () => {
      assert.match(text, /GitHub Pages/);
      assert.ok(text.includes(new URL(RATE_SHEET_URL).host), "names the host the app downloads from");
      assert.match(text, /public price file/);
      assert.match(text, /sends no personal data/);
    });

    it(`${name} says Scan photos are read on the phone and deleted, never uploaded`, () => {
      assert.match(text, /Scan/);
      assert.match(text, /read on your phone and deleted, never uploaded/);
    });
  }
});
