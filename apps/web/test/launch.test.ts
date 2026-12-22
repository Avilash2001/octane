// The launch setting's two values give the two calls to action (spec #63,
// stories 55–57, "Launch setting").
import assert from "node:assert/strict";
import { test } from "node:test";
import { builtPage, builtPages, textOf, type BuiltPage } from "./built-site.ts";

const STORE_PAGE = "https://play.google.com/store/apps/details?id=com.octane.fueltracker";
const CLOSED_TEST = "https://play.google.com/apps/testing/com.octane.fueltracker";

const linksNamed = (page: BuiltPage, name: string) =>
  page.doc.querySelectorAll("a").filter((a) => textOf(a) === name);

test("before production: a 'Coming to Google Play' badge that is not a link, and 'Join the closed test'", () => {
  const home = builtPage("before-production", "/");
  assert.match(textOf(home.doc), /Coming to Google Play/);
  for (const a of home.doc.querySelectorAll("a")) {
    assert.doesNotMatch(textOf(a), /Coming to Google Play/, "the badge is not a link");
  }
  // The hero's leads to the steps, because the test turns away anyone who has not
  // joined the Google Group first. The one beside the steps opens the test. A
  // screen reader's list of links tells the two apart.
  const [closing, ...others] = linksNamed(home, "Join the closed test");
  assert.equal(closing?.getAttribute("href"), CLOSED_TEST);
  assert.equal(others.length, 0);
  const [hero] = linksNamed(home, "Join the closed test (steps below)");
  assert.match(hero?.getAttribute("href") ?? "", /^#./);
  const steps = home.doc.querySelector(hero!.getAttribute("href")!);
  assert.match(textOf(steps!), /How to join the closed test.*Google Group.*Octane India Testers/);
});

test("before production: no page links to the Play store page", () => {
  for (const page of builtPages("before-production")) {
    for (const a of page.doc.querySelectorAll("a")) {
      assert.ok(
        !(a.getAttribute("href") ?? "").startsWith("https://play.google.com/store"),
        `${page.url} links to the store page before production`,
      );
    }
    assert.equal(linksNamed(page, "Get it on Google Play").length, 0);
    assert.equal(linksNamed(page, "Rate it on Google Play").length, 0);
  }
});

test("in production: 'Get it on Google Play' and 'Rate it on Google Play' link to the store page", () => {
  const home = builtPage("in-production", "/");
  for (const name of ["Get it on Google Play", "Rate it on Google Play"]) {
    const found = linksNamed(home, name);
    assert.ok(found.length > 0, `a '${name}' link`);
    for (const a of found) assert.equal(a.getAttribute("href"), STORE_PAGE);
  }
});

test("in production: no 'Coming to Google Play' badge and no closed-test link", () => {
  for (const page of builtPages("in-production")) {
    assert.doesNotMatch(textOf(page.doc), /Coming to Google Play/);
    assert.equal(linksNamed(page, "Join the closed test").length, 0);
    assert.equal(page.doc.querySelectorAll(`a[href="${CLOSED_TEST}"]`).length, 0);
  }
});
