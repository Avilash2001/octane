// The landing page: it exists and opens on the hero (spec #63, story 3).
import assert from "node:assert/strict";
import { test } from "node:test";
import { builtPage, textOf } from "./built-site.ts";

test("the landing page opens on one headline and its subline", () => {
  const { doc } = builtPage("before-production", "/");
  const headings = doc.querySelectorAll("h1");
  assert.equal(headings.length, 1, "exactly one h1");
  assert.equal(textOf(headings[0]!), "Every litre, accounted for.");
  assert.match(
    textOf(doc),
    /A private, bloat-free fuel log that learns what your vehicle really returns\. Free, open source, and on your phone, not someone's cloud\./,
  );
});
