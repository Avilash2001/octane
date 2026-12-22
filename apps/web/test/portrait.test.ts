// The portrait setting (spec #63, story 14): the owner's photo beside the
// letter (#83), and never a placeholder.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildSite, builtPage, hasBuiltFile, outPath, type BuildName } from "./built-site.ts";

/** The one picture in the chapter of the letter that is signed. */
function letterPortrait(build: BuildName) {
  const signature = builtPage(build, "/").doc.querySelector("[data-signature]");
  assert.ok(signature, "the letter is signed");
  const images = signature.closest("section")!.querySelectorAll("img");
  assert.equal(images.length, 1);
  const attribute = (name: string) => images[0]!.getAttribute(name) ?? "";
  return { file: attribute("src").replace(/^\//, ""), alt: attribute("alt"), width: attribute("width"), height: attribute("height") };
}

test("the owner's portrait shows beside the letter", () => {
  const { file, alt, width, height } = letterPortrait("before-production");
  assert.ok(hasBuiltFile("before-production", file), "and the page can load it");
  assert.match(alt, /Avilash Ghosh/, "with words for a reader who cannot see it");
  assert.deepEqual([width, height], ["320", "400"], "its size is set, so the letter does not jump when it loads");
});

test("the portrait carries no metadata, such as where it was taken", () => {
  const { file } = letterPortrait("before-production");
  const photo = new URL("../src/chapters/letter/portrait.jpg", import.meta.url);
  for (const picture of [photo, outPath("before-production", file)]) {
    // How JPEG and WebP files mark camera data, places and editing history
    assert.doesNotMatch(readFileSync(picture, "latin1"), /Exif\0\0|EXIF|XMP |ns\.adobe\.com|Photoshop 3\.0/, `${picture} has none`);
  }
});

test("a build can try another photo", () => {
  // Any picture the site already serves stands in for the photo.
  const photo = "social-preview.png";
  buildSite("before-production", "with-portrait", { OCTANE_PORTRAIT: `/${photo}` });
  const { file, alt, width, height } = letterPortrait("with-portrait");
  assert.equal(file, photo);
  assert.match(alt, /Avilash Ghosh/);
  for (const side of [width, height]) assert.match(side, /^\d+$/);
});
