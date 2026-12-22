// The portrait setting (spec #63, story 14): the owner's photo beside the
// letter once there is one (#83), and never a placeholder before that.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { parse, type HTMLElement } from "node-html-parser";
import { buildSite, builtPage } from "./built-site.ts";

/** Every picture in the letter: the chapter that is signed, and any other beside it. */
function letterImages(doc: HTMLElement): HTMLElement[] {
  const signature = doc.querySelector("[data-signature]");
  assert.ok(signature, "the letter is signed");
  return signature.closest("section")!.querySelectorAll("img, picture");
}

test("with no portrait supplied, the letter shows no image at all", () => {
  assert.equal(letterImages(builtPage("before-production", "/").doc).length, 0);
});

test("with a portrait supplied, it shows beside the letter", () => {
  // Any picture the site already serves stands in for the photo.
  const photo = "/social-preview.png";
  const dir = buildSite("before-production", { name: "with-portrait", env: { OCTANE_PORTRAIT: photo } });
  const images = letterImages(parse(readFileSync(path.join(dir, "index.html"), "utf8")));
  assert.equal(images.length, 1);
  const [portrait] = images;
  assert.equal(portrait!.getAttribute("src"), photo);
  assert.ok(existsSync(path.join(dir, ...photo.split("/"))), "and the page can load it");
  assert.match(portrait!.getAttribute("alt") ?? "", /Avilash Ghosh/, "with words for a reader who cannot see it");
  for (const side of ["width", "height"]) {
    assert.match(portrait!.getAttribute(side) ?? "", /^\d+$/, `its ${side} is set, so the letter does not jump when it loads`);
  }
});
