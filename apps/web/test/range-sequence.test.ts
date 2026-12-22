// "Sharper with every fill." (spec #63, story 17): five Fill-Ups land one by
// one, each with its caption, the Economy Range narrows, and the chapter ends
// on "Fill-Up Sealed". The figures are the demo model's (demo-model.test.ts);
// here they are read off the built page.
import assert from "node:assert/strict";
import { test } from "node:test";
import { TextNode, type Node } from "node-html-parser";
import { commutePulsar, pulsarFillUps } from "../src/content/commute-pulsar.ts";
import { samplePasses } from "../src/content/vehicle-passes.ts";
import { formatDistance, playFillUps } from "../src/demo/demo-model.ts";
import { builtPage, textOf } from "./built-site.ts";

const home = () => builtPage("before-production", "/").doc;
const chapters = (screen: string) => home().querySelectorAll(`[data-screen="${screen}"]`);
/** What a phone screen says, piece by piece: its parts are laid out in columns, not separated by spaces. */
const onPhone = (screen: string) => pieces(home().querySelector(`[data-phone-screen="${screen}"]`)!).join(" ");
const pieces = (node: Node): string[] =>
  node instanceof TextNode ? [node.text.replace(/\s+/g, " ").trim()].filter(Boolean) : node.childNodes.flatMap(pieces);

test("the five steps are told in order, each with the range after that Fill-Up and its caption", () => {
  const steps = chapters("range");
  assert.equal(textOf(steps[0]!.querySelector("h2")!), "Sharper with every fill.");
  assert.deepEqual(
    steps.map((step) => textOf(step.querySelector("p")!)),
    [
      "Fill 1 · No Economy Range yet The first Fill-Up. Octane knows nothing about this Pulsar yet, so it says so.",
      "Fill 2 · 30–50 km/L · learning One Interval in. A first range, but it is still learning.",
      "Fill 3 · 31–47 km/L · learning A fill of XP95. Different grade, same honesty.",
      "Fill 4 · 34–46 km/L · learning Four fills. The span has shrunk by more than a third.",
      "Fill 5 · 42 km/L ± 3 Five fills, and it has earned a figure.",
    ],
  );
});

test("then the story ends on the Peak-End verdict", () => {
  const all = home().querySelectorAll("[data-screen]").map((chapter) => chapter.getAttribute("data-screen"));
  assert.equal(all.lastIndexOf("range") + 1, all.indexOf("verdict"), "straight after the fifth Fill-Up");
  assert.match(textOf(chapters("verdict")[0]!), /^The Peak-End verdict .* here, narrowed to 42 km\/L ± 3\./);
});

test("the phone's ledger holds the five Fill-Ups, newest first", () => {
  const text = onPhone("range");
  const rows = [
    /1 Dec 8\.6 L Petrol 13,388 km · \+340 km ₹906\.54 42 km\/L ± 3/,
    /24 Nov 9\.0 L Petrol 13,048 km · \+392 km ₹950 34–46 km\/L/,
    /16 Nov 9\.3 L XP95 12,656 km · \+407 km ₹1,050 31–47 km\/L/,
    /9 Nov 12\.8 L Petrol 12,249 km · \+416 km ₹1,350 30–50 km\/L/,
    /2 Nov 9\.5 L Petrol 11,833 km · first fill ₹1,000/,
  ].map((row) => text.search(row));
  assert.ok(!rows.includes(-1), `every Fill-Up is in the ledger: ${text}`);
  assert.deepEqual(rows, [...rows].sort((a, b) => a - b));
});

test("the phone ends on Fill-Up Sealed: the range, how it moved, and what the fill saved", () => {
  assert.equal(
    onPhone("verdict"),
    "Fill-Up Sealed Commute Pulsar Economy Range 42 km/L ± 3 Narrowed to 42 km/L ± 3 ₹4.20 saved 0.5% below the Local Benchmark Price",
  );
});

test("the hero's Vehicle Pass shows the same Pulsar the sequence ends on", () => {
  const pass = samplePasses.find(({ nickname }) => nickname === commutePulsar.name)!;
  const steps = playFillUps(commutePulsar, pulsarFillUps);
  const { range, fillUp } = steps.at(-1)!;
  assert.equal(pass.model, commutePulsar.makeModel);
  assert.equal(`${pass.economy} ${pass.spread}`, `${range.value} ${range.spread}`);
  assert.equal(pass.odometer, formatDistance(fillUp.odometer, commutePulsar));
  assert.equal(pass.fillUps, steps.length);
});

test("a reader who cannot see the phone hears what each Fill-Up changed", () => {
  const heard = chapters("range").map((step) => textOf(step).split("On the phone: ")[1]);
  assert.equal(heard[0], "9.5 L for ₹1,000 at 11,833 km lands in the ledger. There is no Economy Range yet.");
  assert.equal(heard[1], "12.8 L for ₹1,350 at 12,249 km lands in the ledger. The Economy Range is 30–50 km/L, still learning.");
  assert.equal(heard[4], "8.6 L for ₹906.54 at 13,388 km lands in the ledger. The Economy Range is 42 km/L ± 3.");
});

test("each step carries the ends of its range, for the band and the gauge dial", () => {
  const bands = playFillUps(commutePulsar, pulsarFillUps).map((step) => step.range.band);
  const carried = [...chapters("range"), ...chapters("verdict")].map((chapter) => {
    const low = chapter.getAttribute("data-range-low");
    return low === undefined ? null : { low: Number(low), high: Number(chapter.getAttribute("data-range-high")) };
  });
  assert.deepEqual(carried, [...bands, bands.at(-1)]);
});
