// The end of the page: "Build it with me" and the closing call to action
// (spec #63, stories 47–59).
import assert from "node:assert/strict";
import { test } from "node:test";
import { builtPage, textOf, type LaunchStage } from "./built-site.ts";

const REPO = "https://github.com/Avilash2001/octane";
const TESTERS_GROUP = "https://groups.google.com/g/octane-india-testers";

/** The section of the landing page under this h2. (The hero says the headline too, but as the h1.) */
function sectionUnder(stage: LaunchStage, title: string) {
  const heading = builtPage(stage, "/").doc.querySelectorAll("h2").find((h2) => textOf(h2) === title);
  const section = heading?.closest("section");
  assert.ok(section, `the landing page has a section titled "${title}"`);
  return section;
}

const buildWithMe = () => sectionUnder("before-production", "Build it with me");
const closing = (stage: LaunchStage) => sectionUnder(stage, "Every litre, accounted for.");

test("'Build it with me' has six rows, in the app's words, each leading to its target", () => {
  const expected: [label: string, ...targets: string[]][] = [
    ["Star Octane on GitHub", REPO],
    ["Follow on GitHub", "https://github.com/Avilash2001"],
    ["Share an idea or a review", `${REPO}/issues/new?template=feature_request.yml`],
    ["Report a bug", `${REPO}/issues/new?template=bug_report.yml`],
    ["Contribute", `${REPO}/blob/main/CONTRIBUTING.md`, `${REPO}/labels/good%20first%20issue`],
    ["Buy me a coffee", "https://buymeacoffee.com/avilashghop"],
  ];
  const rows = buildWithMe().querySelectorAll("li");
  assert.equal(rows.length, expected.length);
  for (const [i, [label, ...targets]] of expected.entries()) {
    assert.ok(textOf(rows[i]!).startsWith(`${label} `), `row ${i + 1} is "${label}"`);
    assert.deepEqual(rows[i]!.querySelectorAll("a").map((a) => a.getAttribute("href")), targets, label);
  }
});

test("the closing states the facts anyone can check", () => {
  const facts = closing("before-production").querySelectorAll("ul li").map(textOf);
  assert.deepEqual(facts, ["Open source, MIT", "No ads", "No account needed", "Works offline", "Free"]);
});

test("the closing's call to action follows the launch setting", () => {
  const linkNames = (stage: LaunchStage) => closing(stage).querySelectorAll("a").map(textOf);
  assert.match(textOf(closing("before-production")), /Coming to Google Play/);
  assert.deepEqual(linkNames("before-production"), ["Join the closed test", "Octane India Testers"]);
  assert.deepEqual(linkNames("in-production"), ["Get it on Google Play", "Rate it on Google Play"]);
});

test("before production, the closing gives the steps to join the closed test; in production they are gone", () => {
  const joinSteps = closing("before-production").querySelector("ol")!;
  const steps = joinSteps.querySelectorAll("li").map(textOf);
  assert.equal(steps.length, 3);
  assert.match(steps[0]!, /Google Group.*Octane India Testers.*Google account/, "membership comes first");
  assert.deepEqual(joinSteps.querySelectorAll("a").map((a) => [textOf(a), a.getAttribute("href")]), [
    ["Octane India Testers", TESTERS_GROUP],
  ]);
  assert.match(steps[1]!, /Join the closed test.*same account/);
  assert.match(steps[2]!, /Install Octane from Google Play/);
  assert.match(textOf(closing("before-production")), /India.*Android 8\.0 or later/, "who can join");

  assert.equal(closing("in-production").querySelectorAll("ol").length, 0);
  assert.doesNotMatch(textOf(closing("in-production")), /closed test|Testers/i);
});

test("the invitation to contribute and the coffee link use the agreed words", () => {
  const text = textOf(buildWithMe());
  assert.ok(text.includes("Octane is open source. Pull requests are welcome."));
  assert.ok(
    text.includes(
      "Octane is free and always will be. If it's saved you a few rupees, you can buy me a coffee.",
    ),
  );
});

test("the end of the page shows no counts, testimonials or logos", () => {
  for (const section of [closing("before-production"), closing("in-production"), buildWithMe()]) {
    assert.doesNotMatch(
      textOf(section),
      /\d[\d.,]*\s*[km]?\+?\s*(stars?|followers?|forks?|downloads?|installs?|users?|testers?|ratings?|reviews?|contributors?)\b/i,
    );
    assert.equal(section.querySelectorAll("blockquote, q, img, picture").length, 0);
  }
});
