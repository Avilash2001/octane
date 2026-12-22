// The portrait setting (spec #63, story 14): the owner's photo beside the
// letter once there is one (#83), and never a placeholder before that.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSite, builtPage, hasBuiltFile, type BuildName } from "./built-site.ts";

/** Every picture in the chapter of the letter that is signed. */
function letterImages(build: BuildName) {
  const signature = builtPage(build, "/").doc.querySelector("[data-signature]");
  assert.ok(signature, "the letter is signed");
  return signature.closest("section")!.querySelectorAll("img, picture");
}

test("with no portrait supplied, the letter shows no image at all", () => {
  assert.equal(letterImages("before-production").length, 0);
});

test("with a portrait supplied, it shows beside the letter", () => {
  // Any picture the site already serves stands in for the photo.
  const photo = "social-preview.png";
  buildSite("before-production", "with-portrait", { OCTANE_PORTRAIT: `/${photo}` });
  const images = letterImages("with-portrait");
  assert.equal(images.length, 1);
  const [portrait] = images;
  assert.equal(portrait!.getAttribute("src"), `/${photo}`);
  assert.ok(hasBuiltFile("with-portrait", photo), "and the page can load it");
  assert.match(portrait!.getAttribute("alt") ?? "", /Avilash Ghosh/, "with words for a reader who cannot see it");
  for (const side of ["width", "height"]) {
    assert.match(portrait!.getAttribute(side) ?? "", /^\d+$/, `its ${side} is set, so the letter does not jump when it loads`);
  }
});
