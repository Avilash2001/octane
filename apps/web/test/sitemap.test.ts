// Sitemap and robots.txt (issue #96): search engines should find every
// indexable page, at the same address as its canonical link, and no other page.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { SITE_ORIGIN, builtPages, isIndexable, outPath } from "./built-site.ts";

const BUILD = "before-production";

test("the sitemap lists exactly the indexable pages, at their canonical addresses", () => {
  const sitemap = readFileSync(outPath(BUILD, "sitemap.xml"), "utf8");
  const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort();

  // The 404 page is not noindex, but it is not a page meant for search.
  const expected = builtPages(BUILD)
    .filter((page) => isIndexable(page) && page.url !== "/404")
    .map((page) => page.doc.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? "")
    .sort();

  assert.ok(expected.length > 0, "there are indexable pages to list");
  assert.deepEqual(listed, expected);
});

test("robots.txt allows everything and points to the sitemap", () => {
  const robots = readFileSync(outPath(BUILD, "robots.txt"), "utf8");
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/$/m);
  assert.match(robots, new RegExp(`^Sitemap: ${SITE_ORIGIN}/sitemap\\.xml$`, "m"));
});
