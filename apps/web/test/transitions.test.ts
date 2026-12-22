// Moving between the landing page and the other pages is a smooth transition
// (spec #63, story 69), done by the browser's cross-page View Transitions. A
// browser runs one only when both the page left and the page entered opt in.
// How it looks, and its reduced-motion version, are checked by eye.
import assert from "node:assert/strict";
import { test } from "node:test";
import { builtFiles, builtPages, type BuiltPage } from "./built-site.ts";

/** All the CSS a page applies: its own <style> blocks and its linked stylesheets. */
function cssOf(page: BuiltPage): string {
  const sheets = builtFiles("before-production", ".css");
  const linked = page.doc
    .querySelectorAll('link[rel="stylesheet"]')
    .map((l) => sheets.find((s) => `/${s.path}` === l.getAttribute("href"))?.text ?? "");
  return [...page.doc.querySelectorAll("style").map((s) => s.text), ...linked].join("\n");
}

for (const page of builtPages("before-production")) {
  test(`${page.url} opts in to page transitions`, () => {
    assert.match(cssOf(page), /@view-transition\s*\{\s*navigation:\s*auto;?\s*\}/);
  });
}
