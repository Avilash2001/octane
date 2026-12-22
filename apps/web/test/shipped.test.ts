// The shipped log (spec #63, stories 45 and 46): every release so far, newest
// first, each in a line or two and linked to its spec, or to the change itself
// when nothing specced it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { builtPage, textOf } from "./built-site.ts";

/**
 * What shipped, and when, from docs/RELEASE_HANDOFF.md ("Completed Builds") and
 * the closed specs. It is written out here, not read from the site's content.
 */
const RELEASES = [
  { version: "0.4.0", date: "22 Dec 2026", says: [/over the air/i, /Fuel Economy/, /10\.0/, /Issue #102/], spec: 102 },
  { version: "0.4.0", date: "22 Dec 2026", says: [/over the air/i, /Seal Fill-Up/, /keyboard/, /privacy policy/], change: "2d36da9" },
  { version: "0.4.0", date: "19 Dec 2026", says: [/Scan/, /Android 8\.0 or later/], spec: 47 },
  { version: "0.3.0", date: "19 Dec 2026", says: [/over the air/i, /Settings/, /About/], spec: 47 },
  { version: "0.3.0", date: "19 Dec 2026", says: [/over the air/i, /Economy Range/], spec: 32 },
  { version: "0.3.0", date: "19 Dec 2026", says: [/over the air/i, /Local Benchmark Price/], spec: 22 },
  { version: "0.3.0", date: "14 Dec 2026", says: [/Erase Data/, /Account Deletion/], spec: 7 },
  { version: "0.2.0", date: "13 Dec 2026", says: [/redesign/i, /0\.2\.1/, /approximate location/i], spec: 1 },
  // Built before there were specs: it links to the first one, which it led to.
  { version: "0.1.0", date: "2 Dec 2026", says: [/first/i], spec: 1 },
];

const shippedLog = () => {
  const section = builtPage("before-production", "/")
    .doc.querySelectorAll("section")
    .find((s) => s.querySelectorAll("h2").some((h) => textOf(h) === "Shipped"));
  assert.ok(section, 'the landing page has a "Shipped" section');
  return section;
};

test("the shipped log lists every release from 0.4.0 back to 0.1.0, each linking to its spec or its change", () => {
  const entries = shippedLog().querySelectorAll("ol > li");
  assert.equal(entries.length, RELEASES.length);
  RELEASES.forEach(({ version, date, says, spec, change }, i) => {
    const entry = entries[i]!;
    const text = textOf(entry);
    const name = `entry ${i + 1}, ${version} of ${date}`;
    assert.ok(text.startsWith(version), `${name}: opens with its version, not "${text.slice(0, 20)}"`);
    assert.ok(text.includes(date), `${name}: says when it shipped`);
    for (const words of says) assert.match(text, words, name);
    const links = entry.querySelectorAll("a").map((a) => a.getAttribute("href"));
    const source = change ? `commit/${change}` : `issues/${spec}`;
    assert.deepEqual(links, [`https://github.com/Avilash2001/octane/${source}`], `${name}: links to where it came from`);
  });
});
