// The letter (spec #63, stories 10–14): the owner's words exactly, three
// questions the phone answers, and the signature.
import assert from "node:assert/strict";
import { test } from "node:test";
import { builtPage, textOf } from "./built-site.ts";

const home = () => builtPage("before-production", "/").doc;

/** The final copy, from the end of spec #63. */
const LETTER = [
  "I like knowing exactly where my things stand. What my vehicle really returns on a litre. What I actually spend on fuel. Whether a different fuel is worth the extra, or just a better story.",
  "I wanted a tool that gave me that, and nothing else. No bloat. No account. No company holding my data, or charging me for a look at my own numbers.",
  "I'm a software developer and a designer, so I built it myself. Octane keeps everything on your phone unless you ask it to sync. Its numbers admit what they don't know yet, and get sharper with every fill.",
  "It costs nothing, and it always will. The code is open, so you can check every claim on this page, or make it your own.",
];

test("the page as served holds the letter word for word, in order, signed with name and city", () => {
  const doc = home();
  const paragraphs = doc.querySelectorAll("p").filter((p) => !p.closest('[hidden], [aria-hidden="true"], noscript'));
  const places = LETTER.map((paragraph) => paragraphs.findIndex((p) => textOf(p) === paragraph));
  places.forEach((place, i) => assert.ok(place >= 0, `paragraph ${i + 1} is on the page: "${LETTER[i]}"`));
  assert.deepEqual(places, places.toSorted((a, b) => a - b), "the paragraphs are in order");

  const ending = textOf(paragraphs[places.at(-1)!]!.closest("section")!);
  assert.match(ending, /Avilash Ghosh Software developer and designer · Kolkata/);
});

test("each of the letter's three questions has its answer on the phone's Insights screen", () => {
  const doc = home();
  const questions = doc.querySelectorAll("[data-question]");
  assert.deepEqual(questions.map(textOf), [
    "What my vehicle really returns on a litre.",
    "What I actually spend on fuel.",
    "Whether a different fuel is worth the extra, or just a better story.",
  ]);
  for (const question of questions) {
    const chapter = question.closest("[data-screen]")!;
    assert.equal(chapter.getAttribute("data-screen"), "insights", "the phone shows Insights beside the question");
  }

  const answers = doc.querySelectorAll('[data-phone-screen="insights"] [data-answer]');
  assert.deepEqual(
    answers.map((a) => a.getAttribute("data-answer")),
    questions.map((q) => q.getAttribute("data-question")),
    "one answer each, in the order they are asked",
  );
  const [returns, spend, fuel] = answers.map(textOf);
  assert.match(returns!, /Economy Range ?16 km\/L ± 1$/);
  assert.match(spend!, /Monthly Spend ?₹3,998/);
  assert.match(spend!, /Dec 2026 · 1 Fill-Up · 35\.2 L/);
  assert.match(fuel!, /Petrol .*₹113\.51\/L.*XP95 .*₹121\.69\/L$/);
});

test("neither Insights chart shows what the app's Insights does not: a cost per km chart, or what one grade cost over another", () => {
  const doc = home();
  for (const place of ['[data-phone-screen="insights"]', "#features-insights [data-vignette]"]) {
    const words = textOf(doc.querySelector(place)!);
    assert.match(words, /Monthly Spend/, place);
    assert.doesNotMatch(words, /per km|\/ ?km\b|more than Petrol/i, place);
  }
});

test("the Insights screen agrees with the Overview about the same Vehicle, and claims no economy per Fuel Variant", () => {
  const doc = home();
  const screen = (name: string) => textOf(doc.querySelector(`[data-phone-screen="${name}"]`)!);
  const insights = screen("insights");
  const overview = screen("overview");
  for (const shared of ["Daily Creta", "16 km/L ± 1", "₹3,998"]) {
    assert.ok(insights.includes(shared), `Insights shows ${shared}`);
    assert.ok(overview.includes(shared), `the Overview shows ${shared}`);
  }
  assert.equal(insights.match(/km\/L/g)?.length, 1, "the Economy Range is the only economy on it");
  const grades = textOf(doc.querySelector('[data-phone-screen="insights"] [data-answer="fuel"]')!);
  const byGrade = [...grades.matchAll(/(\d+) Fill-Ups? · [\d.]+ L/g)].map((m) => Number(m[1]));
  assert.equal(byGrade.reduce((sum, n) => sum + n, 0), 4, "the grades' Fill-Ups add up to the Vehicle's 4");

  // Each grade's litres at its average price come to the total spent, give or take the rounding.
  const spent = [...grades.matchAll(/· ([\d.]+) L ?₹([\d.]+)/g)].reduce((sum, m) => sum + Number(m[1]) * Number(m[2]), 0);
  assert.ok(Math.abs(spent - 16643) < 1, `the grades come to ₹${spent.toFixed(2)}`);

  const inWords = textOf(doc.querySelector('[data-screen="insights"] .sr-only:last-child')!);
  for (const figure of insights.match(/₹[\d,.]*\d/g)!) {
    assert.ok(inWords.includes(figure), `a reader who cannot see the screen hears ${figure} too`);
  }
  const byMonth = [...inWords.matchAll(/₹([\d,]+) from \d+ Fill-Ups?/g)].map((m) => Number(m[1]!.replace(",", "")));
  assert.equal(byMonth.reduce((sum, n) => sum + n, 0), 16643, "the months come to the Overview's total spent");
});

test("the rest of the letter plays beside the maker's screen, and ends with a drawn signature", () => {
  const doc = home();
  const ending = doc.querySelectorAll("p").find((p) => textOf(p) === LETTER.at(-1))!.closest("[data-screen]")!;
  assert.equal(ending.getAttribute("data-screen"), "maker");

  const maker = textOf(doc.querySelector('[data-phone-screen="maker"]')!);
  assert.match(maker, /Made in Kolkata by ?Avilash Ghosh/);
  for (const fact of ["Free", "MIT", "No account needed"]) assert.ok(maker.includes(fact), `the maker's screen says ${fact}`);

  const signature = ending.querySelector("[data-signature]");
  assert.ok(signature, "the letter is signed");
  assert.ok(signature.querySelectorAll("path").length > 0, "with a drawn signature");
  assert.equal(signature.getAttribute("aria-hidden"), "true", "and screen readers get the name instead");
});
