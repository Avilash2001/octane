// The four pillars (spec #63, stories 15 and 16): what each one promises, the
// phone screen beside it, and privacy claims the optional Sync Profile never
// breaks.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parse } from "node-html-parser";
import { builtPage, textOf } from "./built-site.ts";

const home = () => builtPage("before-production", "/").doc;

/** The chapter whose heading is a pillar's title. */
function pillar(title: string) {
  const chapter = home()
    .querySelectorAll("[data-screen]")
    .find((c) => c.querySelectorAll("h2").some((h) => textOf(h) === title));
  assert.ok(chapter, `a chapter headed "${title}"`);
  return chapter;
}

const PILLARS = ["Yours, on your phone", "Numbers you can trust", "Nothing extra", "Free, and open"];

test("the story has the four pillars, in order, each with a phone screen of its own", () => {
  const titles = home()
    .querySelectorAll("[data-screen] h2")
    .map(textOf)
    .filter((t) => PILLARS.includes(t));
  assert.deepEqual(titles, PILLARS);
  const screens = PILLARS.map((title) => pillar(title).getAttribute("data-screen"));
  assert.equal(new Set(screens).size, 4, `four different screens, not ${screens.join(", ")}`);
});

/** What the pillar's phone screen says, with a space where one element meets the next. */
function screenText(title: string): string {
  const name = pillar(title).getAttribute("data-screen");
  const screen = home().querySelector(`[data-phone-screen="${name}"]`);
  assert.ok(screen, `the phone has a "${name}" screen`);
  return textOf(parse(screen.innerHTML.replaceAll("<", " <")));
}

test("the privacy claims are exact: what stays, what sync changes, and when photos go", () => {
  const claims = textOf(pillar("Yours, on your phone"));
  assert.match(claims, /Your Vehicles and Fill-Ups stay on your phone unless you choose to sync\./);
  assert.match(claims, /No account needed\. Approximate location only\./);
  // ADR 0002: another phone keeps what was changed on it since its own last sync.
  assert.match(claims, /Erase Data [^.]*your other phones drop their synced copies when they next sync\./);
  assert.match(claims, /photos [^.]*deleted once the Fill-Up is sealed or discarded\./);
});

test("the Your data screen shows each promise, and that sync is a choice", () => {
  const screen = screenText("Yours, on your phone");
  for (const row of [
    /Your data/,
    /Stays on this phone\. Unless you choose to sync\./,
    /Sync Profile Optional/,
    /Location Approximate/,
    /Benchmark City Kolkata/,
    /Erase Data This phone and the cloud/,
    /Delete Account In the app/,
  ]) {
    assert.match(screen, row);
  }
});

test("no pillar, screen or description makes a claim the optional Sync Profile breaks", () => {
  for (const title of PILLARS) {
    const said = `${textOf(pillar(title))} ${screenText(title)}`;
    assert.doesNotMatch(said, /\beverything stays\b|\bnever leaves?\b/i, `${title}: absolute, but syncing sends data to the cloud`);
    assert.doesNotMatch(said, /\bno account\b(?! needed)/i, `${title}: a Sync Profile is an account; say "No account needed"`);
    assert.doesNotMatch(said, /once scan ships/i, `${title}: Scan has shipped`);
  }
});

/** The first number after some words in a text: 4027 for ("Cost 4027 INR", "Cost"). */
function figureAfter(words: string, text: string): number {
  const found = text.match(new RegExp(`${words}\\s*\u20b9?([\\d,.]*\\d)`, "i"));
  assert.ok(found, `a figure after "${words}" in: ${text}`);
  return Number(found[1]!.replaceAll(",", ""));
}

test("numbers you can trust: a range, sourced prices with the date they were checked, and flagged Conflicts", () => {
  const claims = textOf(pillar("Numbers you can trust"));
  assert.match(claims, /An Economy Range instead of a fake exact figure\./);
  assert.match(claims, /labelled by its source, with the date prices were checked\./, "one date for the whole Rate Sheet, not one per price");
  assert.match(claims, /Conflicts are flagged, never hidden\./);
  assert.match(claims, /Your entries are never rewritten\./);
});

test("the Live Readout screen names its price source and shows a Conflict in the app's words", () => {
  const screen = screenText("Numbers you can trust");
  assert.match(screen, /Pump unit price \u20b9112\.49 \/L/i);
  assert.match(screen, /Source PPAC Checked 19 Dec/);
  assert.match(screen, /Conflict on 24 Nov/);
  // The app's hint for more fuel burned than the tank held (conflict-hint.ts)
  assert.match(screen, /A Fill-Up before this looks unlogged, or the odometer looks too high\./);
  assert.match(screen, /Your entries are untouched\./);
});

test("the Live Readout's saving is the one its two prices give", () => {
  const screen = screenText("Numbers you can trust");
  const paid = figureAfter("Pump unit price", screen);
  const benchmark = figureAfter("Local benchmark", screen);
  const below = Number(screen.match(/([\d.]+)% below/)![1]);
  assert.equal(below, Number((((benchmark - paid) / benchmark) * 100).toFixed(1)));
});

test("the sample Fill-Up and Kolkata's benchmark are the same wherever the page shows them", () => {
  const doc = home();
  // Kolkata's petrol price from PPAC when the Rate Sheet was checked on 19 Dec 2026 (docs/rate-sheet-v1.json).
  const benchmark = "\u20b9113.51";
  assert.ok(textOf(doc.querySelector('[data-phone-screen="overview"]')!).includes(benchmark), "the Overview");
  assert.ok(screenText("Numbers you can trust").includes(benchmark), "the Live Readout");

  const elsewhere = {
    "the feature explorer": doc.querySelectorAll("[data-vignette]").find((v) => /Pump Unit Price/.test(textOf(v)))!,
    "the Scan spotlight": doc.querySelector('[aria-labelledby="scan-title"]')!,
  };
  for (const [name, section] of Object.entries(elsewhere)) {
    assert.match(textOf(section), /112\.49/, `${name}'s Pump Unit Price`);
    assert.match(textOf(section), /\u20b94,027/, `${name}'s cost`);
  }
});

test("nothing extra: three numbers make a Fill-Up, and the phone shows just those three", () => {
  const claims = textOf(pillar("Nothing extra"));
  assert.match(claims, /Fuel, cost, odometer\. That is a Fill-Up\./);
  assert.match(claims, /no bloat\./);
  assert.match(claims, /Premium through restraint\./);

  const screen = screenText("Nothing extra");
  assert.match(screen, /^Log Fill-Up Fuel 35\.8 L Cost 4027 INR Odometer 20415 km Three numbers\. That is a Fill-Up\. Seal Fill-Up$/);
});

test("a screen reader hears the figures the screens show", () => {
  const heard = (title: string) => textOf(pillar(title)).split("On the phone: ")[1]!;
  for (const figure of ["\u20b9112.49", "\u20b9113.51", "0.9% below", "PPAC", "19 Dec", "24 Nov"]) {
    assert.ok(screenText("Numbers you can trust").includes(figure), `the Live Readout shows ${figure}`);
  }
  assert.match(heard("Numbers you can trust"), /\u20b9112\.49 .*0\.9% below .*\u20b9113\.51.* PPAC.* 19 December.* 24 November/);
  assert.match(heard("Nothing extra"), /35\.8 litres.* \u20b94,027.* 20,415 km/);
});

test("the Fill-Up being logged is the one the Live Readout prices", () => {
  const form = screenText("Nothing extra");
  const paidPerLitre = figureAfter("Cost", form) / figureAfter("Fuel", form);
  assert.equal(Number(paidPerLitre.toFixed(2)), figureAfter("Pump unit price", screenText("Numbers you can trust")));
});

test("free, and open: the licence screen shows the price, the licence and the source", () => {
  const claims = textOf(pillar("Free, and open"));
  assert.match(claims, /Never charged for\. No ads\./);
  assert.match(claims, /MIT-licensed\. Read every line\./);
  assert.match(claims, /Built by one developer and given away\./);

  const screen = screenText("Free, and open");
  for (const row of [/\u20b90 forever/, /Licence MIT/, /Ads None/, /Source github\.com\/Avilash2001\/octane/]) assert.match(screen, row);
});

test("the licence screen names the app's current version", () => {
  const { expo } = JSON.parse(readFileSync(new URL("../../mobile/app.json", import.meta.url), "utf8"));
  assert.ok(screenText("Free, and open").includes(`Octane ${expo.version}`), `Octane ${expo.version}`);
});
