// "N things Octane does" (spec #63, stories 29–38 with 30a and 32a): every
// shipped feature, in eight groups, each linking to the issue it was specced in.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { HTMLElement } from "node-html-parser";
import { builtPage, textOf } from "./built-site.ts";

const ISSUE = /^https:\/\/github\.com\/Avilash2001\/octane\/issues\/(\d+)$/;

/**
 * What the spec asks each group to explain, written out from its stories and
 * not from the site's own list. Where the spec names an issue, the feature must
 * link to that one.
 */
const SPEC: { group: string; explains: { about: RegExp; issue?: number }[] }[] = [
  {
    group: "Logging at the pump", // story 32
    explains: [
      { about: /fuel, cost and odometer/i },
      { about: /live readout/i },
      { about: /fuel variant pills/i },
      { about: /station, note and date/i },
      { about: /seal fill-up.*peak-end verdict/i },
      { about: /tank full/i },
      { about: /gauge reading/i },
      { about: /edit a past fill-up/i },
    ],
  },
  {
    group: "Scan", // story 32a
    explains: [
      { about: /pump photo.*fuel and cost.*scanned/i, issue: 52 },
      { about: /dashboard photo.*odometer.*either slot/i, issue: 53 },
      { about: /gauge reading.*bars.*eighths.*reserve/i, issue: 56 },
      { about: /no gauge type.*asks/i, issue: 57 },
      { about: /vehicle.*odometer/i, issue: 55 },
      { about: /fill-up draft/i, issue: 54 },
      { about: /dashboard layout.*on this phone only/i, issue: 58 },
      { about: /gallery.*date/i, issue: 59 },
      { about: /scan fill-up.*app icon/i, issue: 60 },
    ],
  },
  {
    group: "The Economy Range engine", // story 33
    explains: [
      { about: /economy range.*partial fills/i },
      { about: /fuel left/i },
      { about: /gauge curve/i },
      { about: /riding variation/i },
      { about: /conflict hints/i },
      { about: /drift/i },
      { about: /only between two full fills/i },
      { about: /history.*straight away/i },
    ],
  },
  {
    group: "Garage and Vehicles", // story 34
    explains: [
      { about: /vehicles.*units and currency/i },
      { about: /collector vault.*five/i },
      { about: /model profiles.*popular indian models/i },
      { about: /tank capacity.*capacity nudge/i },
      { about: /edit a vehicle/i },
    ],
  },
  {
    group: "Overview and Insights", // story 35
    explains: [
      { about: /vault deck/i },
      { about: /overview strip/i },
      { about: /fill-up ledger/i },
      { about: /club welcome.*sample garage/i },
      { about: /scrubber charts/i },
      { about: /fuel variant breakdown/i },
      { about: /pump unit price.*local benchmark price/i },
      { about: /cadence strip/i },
    ],
  },
  {
    group: "Honest local fuel prices", // story 36
    explains: [
      { about: /pump-price comparison/i },
      { about: /14 benchmark cities.*india \(avg\)/i },
      { about: /rate sheet.*ppac/i },
      { about: /ppac, estimated or checked by hand/i },
      { about: /your benchmark city/i },
    ],
  },
  {
    group: "Privacy, your data and optional sync", // story 37
    explains: [
      { about: /no signup.*offline/i },
      { about: /sync profile.*optional/i },
      { about: /location primer/i },
      { about: /erase data.*every synced phone/i },
      { about: /account deletion.*inside the app/i },
      { about: /settings.*gear on every tab/i, issue: 48 },
    ],
  },
  {
    group: "Polish and updates", // story 38
    explains: [
      { about: /seamless launch/i },
      { about: /over-the-air.*update ready \u00b7 restart/i },
      { about: /play in-app updates/i },
      { about: /obsidian and neopop/i },
      { about: /reduce motion/i },
      { about: /about.*star, follow.*settings/i, issue: 49 },
    ],
  },
];

const section = (): HTMLElement => {
  const found = builtPage("before-production", "/").doc.querySelector("#features");
  assert.ok(found, "the landing page has the features section");
  return found;
};
const groups = () => section().querySelectorAll("[data-feature-group]");
const featuresIn = (el: HTMLElement) => el.querySelectorAll("[data-feature]");

test("every feature the spec names is explained in its group", () => {
  assert.deepEqual(
    groups().map((g) => textOf(g.querySelector("h3")!)),
    SPEC.map((s) => s.group),
  );
  const missing: string[] = [];
  groups().forEach((group, i) => {
    for (const { about, issue } of SPEC[i]!.explains) {
      const explained = featuresIn(group).some(
        (feature) =>
          about.test(textOf(feature)) &&
          (issue === undefined || feature.querySelector("a")?.getAttribute("href")?.endsWith(`/issues/${issue}`)),
      );
      if (!explained) missing.push(`${SPEC[i]!.group}: ${about}${issue ? ` (#${issue})` : ""}`);
    }
  });
  assert.deepEqual(missing, []);
});

test("the count in “N things Octane does” is the number of features on the page", () => {
  const heading = textOf(section().querySelector("h2")!);
  assert.match(heading, /^\d+ things Octane does$/);
  assert.equal(Number.parseInt(heading, 10), featuresIn(section()).length);
});

test("every feature links to a GitHub issue, by number and by the feature's name", () => {
  for (const feature of featuresIn(section())) {
    const links = feature.querySelectorAll("a");
    assert.equal(links.length, 1, `one link in: ${textOf(feature)}`);
    const [, number] = ISSUE.exec(links[0]!.getAttribute("href") ?? "") ?? [];
    assert.ok(number, `an issue link in: ${textOf(feature)}`);
    // The link says which issue of which feature, so it stands on its own in a screen reader's list of links.
    assert.match(textOf(links[0]!), new RegExp(`^\\S.*, issue #${number}$`));
  }
});

test("without scripts, every group is on the page to read, and the list leads to each", () => {
  const list = section().querySelector('nav[aria-label="Feature groups"]')!;
  const entries = list.querySelectorAll("a").map((a) => ({ to: a.getAttribute("href"), text: textOf(a) }));
  assert.deepEqual(
    entries,
    groups().map((g) => ({
      to: `#${g.id}`,
      text: `${textOf(g.querySelector("h3")!)} ${String(featuresIn(g).length).padStart(2, "0")}`,
    })),
  );
  for (const group of groups()) assert.equal(group.closest("[hidden]"), null, `"${group.id}" is not hidden`);
});

test("the phones' switcher names the group in view, with buttons for the previous, the next and the full list", () => {
  const switcher = section().querySelector("[data-group-switcher]")!;
  const buttons = switcher.querySelectorAll("button");
  const named = (name: RegExp) => buttons.find((b) => name.test(b.getAttribute("aria-label") ?? textOf(b)));
  assert.ok(named(/^Previous group$/) && named(/^Next group$/), "previous and next buttons");
  const current = named(/^01 \/ 08 Logging at the pump$/);
  assert.ok(current, "the group in view, with its place among the eight");
  const list = switcher.querySelector(`#${current.getAttribute("aria-controls")}`)!;
  assert.equal(current.getAttribute("aria-expanded"), "false");
  assert.ok(list.hasAttribute("hidden"), "the list starts closed");
  assert.deepEqual(
    list.querySelectorAll("button").map((b) => textOf(b).replace(/ \d\d$/, "")),
    groups().map((g) => textOf(g.querySelector("h3")!)),
  );
});

/** A group's slice of the app: the drawing's text, and what it says to a reader who cannot see it. */
function sliceOf(title: string): { drawn: string; said: string } {
  const group = groups().find((g) => textOf(g.querySelector("h3")!) === title)!;
  const slice = group.querySelector("[data-vignette]");
  assert.ok(slice, `"${title}" opens on a slice of the app`);
  return { drawn: textOf(slice.querySelector('[aria-hidden="true"]')!), said: textOf(slice.querySelector("figcaption")!) };
}

test("the logging group opens on the Live Readout and the three fields", () => {
  const { drawn, said } = sliceOf("Logging at the pump");
  const number = (pattern: RegExp) => {
    const found = pattern.exec(drawn);
    assert.ok(found, `${pattern} in: ${drawn}`);
    return Number(found[1]);
  };
  // The Pump Unit Price is the cost over the fuel (GLOSSARY.md), so the figures must agree.
  const fuel = number(/Fuel ([\d.]+) L/);
  const cost = number(/Cost ([\d.]+) INR/);
  assert.equal(number(/Pump Unit Price \u20b9([\d.]+)\s*\/L/i), Number((cost / fuel).toFixed(2)));
  assert.match(drawn, /% below the Local Benchmark Price/);
  assert.match(drawn, /Odometer \d+ km/);
  assert.match(said, /Live Readout/);
});

test("the Economy Range group opens on the range with its spread, and Fuel Left as a span", () => {
  const { drawn, said } = sliceOf("The Economy Range engine");
  assert.match(drawn, /Economy Range 42 km\/L \u00b1 3/);
  assert.match(drawn, /Fuel Left \d+\.\d\u2013\d+\.\d L/);
  assert.match(drawn, /Reserve near [\d,]+\u2013[\d,]+ km/, "Reserve is a span too, never one exact reading");
  assert.match(said, /Economy Range/);
  assert.match(said, /Fuel Left/);
});

test("a slice of the app says it is rebuilt with sample data, on the page and to a screen reader", () => {
  const slices = section().querySelectorAll("[data-vignette]");
  assert.ok(slices.length > 0);
  for (const slice of slices) {
    assert.match(textOf(slice.querySelector('[aria-hidden="true"]')!), /Rebuilt from the app \u00b7 sample data/);
    assert.match(textOf(slice.querySelector("figcaption")!), /sample data/);
    assert.equal(slice.querySelectorAll("a, button, input, [tabindex]").length, 0, "nothing drawn takes focus");
  }
});
