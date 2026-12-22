// The pinned phone stage (spec #63, "One pinned phone, many screens", stories
// 4, 7 and 77): the hero opens it on the Overview screen, and every chapter
// shows a screen the phone has, with its description in words.
import assert from "node:assert/strict";
import { test } from "node:test";
import { builtPage, textOf } from "./built-site.ts";

const home = () => builtPage("before-production", "/").doc;

test("the phone opens on the Overview screen, with a Vehicle Pass in the Collector Vault's five finishes", () => {
  const shown = home().querySelectorAll("[data-phone-screen].is-on");
  assert.equal(shown.length, 1, "one screen is on before any script runs");
  assert.equal(shown[0]!.getAttribute("data-phone-screen"), "overview");
  const text = textOf(shown[0]!);
  for (const finish of ["Obsidian Brass", "Brushed Titanium", "British Racing", "Cobalt Carbon", "Crimson Satin"]) {
    assert.ok(text.includes(finish), `a Vehicle Pass in ${finish}`);
  }
  assert.match(text, /Log Fill-Up/);
  assert.match(text, /Fill-Up ledger/);
});

test("every chapter shows a screen the phone has", () => {
  const doc = home();
  const screens = doc.querySelectorAll("[data-phone-screen]").map((el) => el.getAttribute("data-phone-screen"));
  assert.equal(new Set(screens).size, screens.length, "each screen is on the phone once");
  const chapters = doc.querySelectorAll("[data-screen]");
  assert.ok(chapters.length > 0, "the story has chapters");
  for (const chapter of chapters) {
    assert.ok(screens.includes(chapter.getAttribute("data-screen")), `the phone has a "${chapter.getAttribute("data-screen")}" screen`);
  }
});

test("a screen reader meets the phone's screens as words in the story, not as loose fragments", () => {
  const doc = home();
  const chapters = doc.querySelectorAll("[data-screen]");
  const screens = doc.querySelectorAll("[data-phone-screen]");
  assert.ok(screens.length > 0, "the phone has screens");
  for (const screen of screens) {
    const name = screen.getAttribute("data-phone-screen")!;
    assert.ok(screen.closest('[aria-hidden="true"]'), `the drawn "${name}" screen is hidden from screen readers`);
    assert.equal(screen.querySelectorAll("a, button, input, [tabindex]").length, 0, `nothing in "${name}" takes focus`);
    assert.ok(
      chapters.some((c) => c.getAttribute("data-screen") === name && /On the phone: \S/.test(textOf(c))),
      `a chapter describes the "${name}" screen`,
    );
  }
});
