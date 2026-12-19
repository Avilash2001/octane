// The three typefaces are self-hosted, Latin only, with no Google Fonts
// requests (spec #63, "Design tokens come from the app").
import assert from "node:assert/strict";
import { test } from "node:test";
import { builtFiles, builtPages, hasBuiltFile } from "./built-site.ts";

/** Google Fonts' Latin subset, plus the rupee sign. */
const LATIN: ReadonlyArray<readonly [number, number]> = [
  [0x0000, 0x00ff], [0x0131, 0x0131], [0x0152, 0x0153], [0x02bb, 0x02bc], [0x02c6, 0x02c6],
  [0x02da, 0x02da], [0x02dc, 0x02dc], [0x0304, 0x0304], [0x0308, 0x0308], [0x0329, 0x0329],
  [0x2000, 0x206f], [0x20ac, 0x20ac], [0x2122, 0x2122], [0x2191, 0x2191], [0x2193, 0x2193],
  [0x2212, 0x2212], [0x2215, 0x2215], [0xfeff, 0xfeff], [0xfffd, 0xfffd],
  [0x20b9, 0x20b9], // ₹
];

interface FontFace {
  family: string;
  src: string[];
  ranges: Array<[number, number]>;
}

const parseRange = (r: string): [number, number] => {
  const [lo, hi = lo] = r.trim().replace(/^U\+/i, "").split("-");
  return [parseInt(lo!, 16), parseInt(hi!, 16)];
};

/** Every @font-face in the build's stylesheets and in the pages' own <style> blocks. */
function fontFaces(): FontFace[] {
  const css = [
    ...builtFiles("before-production", ".css").map((f) => f.text),
    ...builtPages("before-production").flatMap((p) => p.doc.querySelectorAll("style").map((s) => s.text)),
  ].join("\n");
  return [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, body]) => {
    const prop = (name: string) => new RegExp(`${name}\\s*:\\s*([^;]+)`, "i").exec(body!)?.[1]?.trim() ?? "";
    return {
      family: prop("font-family").replace(/["']/g, ""),
      src: [...prop("src").matchAll(/url\(\s*["']?([^"')]+)/g)].map((m) => m[1]!),
      ranges: prop("unicode-range").split(",").filter(Boolean).map(parseRange),
    };
  });
}

test("the three typefaces are declared", () => {
  const families = new Set(fontFaces().map((f) => f.family));
  for (const family of ["Playfair Display", "Plus Jakarta Sans", "JetBrains Mono"]) {
    assert.ok(families.has(family), `${family} is declared`);
  }
});

test("every font file is served by the site, as woff2", () => {
  const faces = fontFaces();
  assert.ok(faces.length > 0);
  for (const face of faces) {
    assert.ok(face.src.length > 0, `${face.family} has a source`);
    for (const src of face.src) {
      assert.match(src, /^\/[^/]/, `${face.family} loads ${src} from the site`);
      assert.match(src, /\.woff2$/, `${src} is woff2`);
      assert.ok(hasBuiltFile("before-production", src.slice(1)), `the build has ${src}`);
    }
  }
});

test("every face covers Latin characters only", () => {
  for (const face of fontFaces()) {
    assert.ok(face.ranges.length > 0, `${face.family} declares its characters`);
    for (const [lo, hi] of face.ranges) {
      assert.ok(
        LATIN.some(([a, b]) => lo >= a && hi <= b),
        `${face.family} covers U+${lo.toString(16)}-${hi.toString(16)}, outside the Latin subset`,
      );
    }
  }
});

test("nothing asks Google Fonts for anything", () => {
  for (const file of builtFiles("before-production", ".html", ".css", ".js")) {
    assert.doesNotMatch(file.text, /fonts\.(googleapis|gstatic)\.com/, file.path);
  }
});
