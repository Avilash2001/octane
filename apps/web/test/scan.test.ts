// "New in 0.4.0: Scan", Building now and Later (spec #63, stories 39–44).
import assert from "node:assert/strict";
import { test } from "node:test";
import type { HTMLElement } from "node-html-parser";
import { LAUNCH_STAGES, builtPage, textOf, type LaunchStage } from "./built-site.ts";

/** The section of the landing page under the given heading. */
function sectionUnder(heading: string, stage: LaunchStage = "before-production"): HTMLElement {
  const { doc } = builtPage(stage, "/");
  const title = doc.querySelectorAll("h2").find((h) => textOf(h) === heading);
  assert.ok(title, `a section headed "${heading}"`);
  const section = title.closest("section");
  assert.ok(section, `"${heading}" heads a section`);
  return section;
}

const scan = (stage?: LaunchStage) => sectionUnder("New in 0.4.0: Scan", stage);

test("the Scan spotlight says what Scan is, as something the app already does", () => {
  const section = scan();
  const text = textOf(section);
  assert.match(text, /Dashboard Photo/);
  assert.match(text, /Pump Photo/);
  assert.match(text, /you check it and seal it/);
  assert.doesNotMatch(text, /not shipped|coming in|once Scan ships/i);
  assert.ok(
    section.querySelector('a[href="https://github.com/Avilash2001/octane/issues/47"]'),
    "it links to the issue where Scan was specced",
  );
});

test("Scan's guarantees are stated as facts: offline, camera only on first tap, photos never kept", () => {
  const text = textOf(scan());
  assert.match(text, /Works offline/);
  assert.match(text, /Asks for the camera only the first time you tap Scan\b/);
  // ADR 0005: deleted when the draft is sealed, discarded or expires.
  assert.match(text, /Photos are never kept\b.*deleted once the Fill-Up is sealed or discarded\b.*\bexpires\b/);
});

test("the spotlight's phone shows Scan's camera reading Fuel and Cost off a pump display, in words too", () => {
  const section = scan();
  const drawing = section.querySelector('[aria-hidden="true"]');
  assert.ok(drawing, "the drawn camera view, hidden from screen readers");
  // The pump's own figures, and what Scan reads off them.
  const drawn = textOf(drawing);
  for (const figure of ["3634.00", "35.80", "101.51", "Fuel 35.8 L", "Cost \u20b93,634"]) {
    assert.ok(drawn.includes(figure), `the drawing shows ${figure}: ${drawn}`);
  }
  assert.equal(drawing.querySelectorAll("a, button, input, [tabindex]").length, 0, "nothing drawn takes focus");
  // A reader who cannot see the drawing hears the same two readings.
  drawing.remove();
  assert.match(textOf(section), /camera on a fuel pump's display\. .*Fuel, 35\.8 L.*Cost, \u20b93,634/);
});

/** The list under a small heading of the section. */
function listUnder(heading: string, stage?: LaunchStage): HTMLElement[] {
  const title = scan(stage).querySelectorAll("h3").find((h) => textOf(h) === heading);
  assert.ok(title, `a heading "${heading}"`);
  const list = title.nextElementSibling;
  assert.equal(list?.tagName, "UL", `a list under "${heading}"`);
  return list!.querySelectorAll("li");
}

const linksIn = (el: HTMLElement) => el.querySelectorAll("a").map((a) => a.getAttribute("href"));

test("Building now: each item links to the issues where the work is tracked", () => {
  const items = listUnder("Building now");
  assert.equal(items.length, 2);
  const [sharper, play] = items as [HTMLElement, HTMLElement];
  assert.match(textOf(sharper), /^Making Scan sharper\b.*real photos.*90% accuracy bar/);
  assert.deepEqual(linksIn(sharper), [
    "https://github.com/Avilash2001/octane/issues/51",
    "https://github.com/Avilash2001/octane/issues/61",
  ]);
  assert.match(textOf(play), /^Coming to Google Play\b.*14-day closed test/);
  for (const item of items) {
    assert.ok(linksIn(item).length > 0, `"${textOf(item)}" links somewhere`);
    for (const href of linksIn(item)) assert.match(href!, /^https:\/\/github\.com\/Avilash2001\/octane\/issues\/\d+$/);
  }
});

test("in production, Building now no longer says the app is coming to Google Play", () => {
  assert.deepEqual(
    listUnder("Building now", "in-production").map((item) => textOf(item.querySelector("b")!)),
    ["Making Scan sharper"],
  );
});

test("Later lists what is planned, with no dates and no promises to click on", () => {
  const items = listUnder("Later, no dates");
  assert.deepEqual(items.map(textOf), [
    "Export and backup",
    "Automatic background sync",
    "More cities, and prices closer to home",
    "Comparing economy by fuel grade",
  ]);
  assert.deepEqual(items.flatMap(linksIn), []);
});

test("the landing page never mentions iOS", () => {
  for (const stage of LAUNCH_STAGES) {
    const { doc } = builtPage(stage, "/");
    doc.querySelectorAll("script, style").forEach((el) => el.remove());
    // The markup, not only the text: labels, alt text and the page's description count too.
    assert.doesNotMatch(doc.toString(), /\b(iOS|iPhone|iPad|App Store|TestFlight)\b/i);
  }
});
