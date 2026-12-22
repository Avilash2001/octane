// The pages around the landing page: the three that moved here from GitHub Pages
// (spec #63, stories 63–66; ADR 0006) and the 404 page (story 70).
import assert from "node:assert/strict";
import { test } from "node:test";
import { builtPage, builtPages, isIndexable, textOf } from "./built-site.ts";
import { RATE_SHEET_URL } from "./outside-world.ts";

const DELETION_EMAIL = "mailto:avilashghosh2001@gmail.com?subject=Octane%20Account%20Deletion%20Request";
const REPO_ISSUES = "https://github.com/Avilash2001/octane/issues";

/** A page's own content, without the header and footer every page shares. */
const mainOf = (url: string) => {
  const main = builtPage("before-production", url).doc.querySelector("main");
  assert.ok(main, `${url} has a main element`);
  return main;
};

test("the privacy policy is at /privacy, and search engines may index it", () => {
  const page = builtPage("before-production", "/privacy/");
  assert.equal(textOf(page.doc.querySelector("h1")!), "Privacy Policy");
  assert.match(textOf(page.doc), /Effective Date: December 22, 2026/);
  assert.ok(isIndexable(page));
});

test("the privacy policy names the GitHub Pages host the app downloads prices from, and says the download sends no personal data", () => {
  const text = textOf(mainOf("/privacy/"));
  assert.match(text, /GitHub Pages/);
  assert.ok(text.includes(new URL(RATE_SHEET_URL).host), "names the Rate Sheet's host");
  assert.match(text, /public price file/);
  assert.match(text, /sends no personal data/);
});

test("the privacy policy says Scan photos are read on the phone and deleted, never uploaded", () => {
  const text = textOf(mainOf("/privacy/"));
  assert.match(text, /when you Scan .* read on your phone and deleted, never uploaded/);
});

test("the privacy policy says the phone's location service may send approximate coordinates to Google to find the city", () => {
  const text = textOf(mainOf("/privacy/"));
  assert.match(text, /phone.s own location service.* may send the approximate coordinates to Google/);
  assert.doesNotMatch(text, /location are never sent anywhere/);
});

test("the privacy policy covers this website, and names the one note it keeps in the browser", () => {
  const text = textOf(mainOf("/privacy/"));
  assert.match(text, /octane\.avilash\.org sets no cookies and has no analytics/);
  assert.match(text, /octane-intro-seen/);
  assert.match(text, /Vercel, which hosts the site/);
});

test("the privacy policy leads to the Account Deletion page", () => {
  assert.ok(mainOf("/privacy/").querySelector('a[href="/delete-account"]'), "a link in the policy itself");
});

test("the privacy policy gives the same email and GitHub routes for deletion as the Account Deletion page", () => {
  for (const page of ["/privacy/", "/delete-account/"]) {
    for (const route of [DELETION_EMAIL, REPO_ISSUES]) {
      assert.ok(mainOf(page).querySelector(`a[href="${route}"]`), `${page} links to ${route}`);
    }
  }
});

test("Account Deletion is at /delete-account, and search engines may index it", () => {
  const page = builtPage("before-production", "/delete-account/");
  assert.equal(textOf(page.doc.querySelector("h1")!), "Account & Data Deletion");
  assert.ok(isIndexable(page));
});

test("Account Deletion names the app and its developer as the Play listing does", () => {
  const main = textOf(mainOf("/delete-account/"));
  assert.match(main, /Octane — Fuel & Mileage Tracker, published on Google Play by Avilash2001/);
});

test("Account Deletion gives the self-serve steps for Delete Account and Erase Data", () => {
  const main = mainOf("/delete-account/");
  const steps = main.querySelectorAll("ol > li").map(textOf);
  for (const step of [
    /Settings → Danger Zone → Delete Account/,
    /Enter your Sync Profile password/,
    /also erase data on this phone/,
    /Settings → Danger Zone → Erase Data/,
    /tap Erase\./,
  ]) {
    assert.ok(steps.some((s) => step.test(s)), `a numbered step matching ${step}`);
  }
});

test("Account Deletion can be asked for by email within 7 days, or on GitHub", () => {
  const main = mainOf("/delete-account/");
  const button = main.querySelectorAll(`a[href="${DELETION_EMAIL}"]`).find((a) => /Email a request/i.test(textOf(a)));
  assert.ok(button, "an 'Email a request' button with the address and subject filled in");
  assert.match(textOf(main), /within 7 days/);
  assert.ok(main.querySelector(`a[href="${REPO_ISSUES}"]`), "the GitHub fallback");
  assert.match(textOf(main), /GitHub issues are public, so don't post your email address there/);
});

test("Account Deletion leads back to the privacy policy", () => {
  const main = mainOf("/delete-account/");
  assert.ok(main.querySelector('a[href="/privacy"]'));
});

test("the email-confirmed page is at /email-confirmed, kept out of search", () => {
  const page = builtPage("before-production", "/email-confirmed/");
  assert.equal(textOf(page.doc.querySelector("h1")!), "Email confirmed");
  assert.ok(!isIndexable(page), "noindex");
});

test("the email-confirmed page has an 'Open Octane' button that opens the app", () => {
  const main = mainOf("/email-confirmed/");
  const button = main.querySelectorAll("a").find((a) => textOf(a) === "Open Octane");
  assert.equal(button?.getAttribute("href"), "octane://");
  assert.match(textOf(main), /sign in with the same email and password to start syncing/);
});

test("a mistyped address gets a designed 404 page that leads home (story 70)", () => {
  const page = builtPage("before-production", "/404");
  assert.match(textOf(page.doc.querySelector("title")!), /not found/i);
  assert.equal(page.doc.querySelectorAll("h1").length, 1);
  const main = page.doc.querySelector("main")!;
  assert.match(textOf(main), /404/);
  assert.match(textOf(main.querySelector('a[href="/"]')!), /Octane/, "a way home from the page itself");
});

test("only the email-confirmed page is kept out of search (story 80)", () => {
  const hidden = builtPages("before-production").filter((p) => !isIndexable(p)).map((p) => p.url);
  assert.deepEqual(hidden, ["/email-confirmed/"]);
});
