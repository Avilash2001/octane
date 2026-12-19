// Titles, descriptions and social preview tags (spec #63, stories 79–80).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { SITE_ORIGIN, builtPage, builtPages, hasBuiltFile, isIndexable, outPath, textOf, type BuiltPage } from "./built-site.ts";

const meta = (page: BuiltPage, key: string): string => {
  const el =
    page.doc.querySelector(`meta[property="${key}"]`) ?? page.doc.querySelector(`meta[name="${key}"]`);
  const content = el?.getAttribute("content")?.trim() ?? "";
  assert.ok(content, `${page.url} has ${key}`);
  return content;
};

const withoutTrailingSlash = (url: string) => url.replace(/\/+$/, "");

/** Width and height from a PNG's header. */
const pngSize = (file: string) => {
  const bytes = readFileSync(file);
  assert.equal(bytes.toString("latin1", 1, 4), "PNG", `${file} is a PNG`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
};

const indexable = builtPages("before-production").filter(isIndexable);

test("there is at least one indexable page to check", () => {
  assert.ok(indexable.some((p) => p.url === "/"), "the landing page is indexable");
});

for (const page of indexable) {
  test(`${page.url} has a title, a description and a canonical address`, () => {
    assert.ok(textOf(page.doc.querySelector("title")!), "a title");
    meta(page, "description");
    const canonical = page.doc.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? "";
    assert.equal(withoutTrailingSlash(canonical), withoutTrailingSlash(SITE_ORIGIN + page.url));
  });

  test(`${page.url} has social preview tags with an image on the site`, () => {
    for (const key of ["og:type", "og:site_name", "og:title", "og:description", "og:image:alt", "twitter:title", "twitter:description"]) {
      meta(page, key);
    }
    assert.equal(withoutTrailingSlash(meta(page, "og:url")), withoutTrailingSlash(SITE_ORIGIN + page.url));
    assert.equal(meta(page, "twitter:card"), "summary_large_image");

    const image = meta(page, "og:image");
    assert.equal(meta(page, "twitter:image"), image);
    assert.ok(image.startsWith(SITE_ORIGIN + "/"), `the preview image is served by the site: ${image}`);
    const file = image.slice(SITE_ORIGIN.length + 1);
    assert.ok(hasBuiltFile("before-production", file), `the build has ${file}`);
    const size = pngSize(outPath("before-production", file));
    assert.equal(String(size.width), meta(page, "og:image:width"));
    assert.equal(String(size.height), meta(page, "og:image:height"));
    assert.ok(size.width >= 1200 && Math.abs(size.width / size.height - 1.91) < 0.05, "a 1.91:1 image at least 1200 wide");
  });
}

test("the landing page is titled with the name and described by the subline", () => {
  const home = builtPage("before-production", "/");
  assert.match(textOf(home.doc.querySelector("title")!), /^Octane/);
  assert.equal(
    meta(home, "description").replace(/\u2019/g, "'"),
    "A private, bloat-free fuel log that learns what your vehicle really returns. Free, open source, and on your phone, not someone's cloud.",
  );
});
