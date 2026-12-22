// The pages people read that moved here from GitHub Pages (spec #63, stories
// 63–66; ADR 0006).
import assert from "node:assert/strict";
import { test } from "node:test";
import { builtPage, builtPages, isIndexable, textOf } from "./built-site.ts";
import { RATE_SHEET_URL } from "./outside-world.ts";

test("the privacy policy is at /privacy, and search engines may index it", () => {
  const page = builtPage("before-production", "/privacy/");
  assert.equal(textOf(page.doc.querySelector("h1")!), "Privacy Policy");
  assert.match(textOf(page.doc), /Effective Date: December 19, 2026/);
  assert.ok(isIndexable(page));
});

test("the privacy policy names the GitHub Pages host the app downloads prices from, and says the download sends no personal data", () => {
  const text = textOf(builtPage("before-production", "/privacy/").doc);
  assert.match(text, /GitHub Pages/);
  assert.ok(text.includes(new URL(RATE_SHEET_URL).host), "names the Rate Sheet's host");
  assert.match(text, /public price file/);
  assert.match(text, /sends no personal data/);
});

test("the privacy policy says Scan photos are read on the phone and deleted, never uploaded", () => {
  const text = textOf(builtPage("before-production", "/privacy/").doc);
  assert.match(text, /when you Scan .* read on your phone and deleted, never uploaded/);
});

test("the privacy policy leads to the Account Deletion page", () => {
  const main = builtPage("before-production", "/privacy/").doc.querySelector("main")!;
  assert.ok(main.querySelector('a[href="/delete-account"]'), "a link in the policy itself");
});

const DELETION_EMAIL = "mailto:avilashghosh2001@gmail.com?subject=Octane%20Account%20Deletion%20Request";
const REPO_ISSUES = "https://github.com/Avilash2001/octane/issues";

test("Account Deletion is at /delete-account, and search engines may index it", () => {
  const page = builtPage("before-production", "/delete-account/");
  assert.equal(textOf(page.doc.querySelector("h1")!), "Account & Data Deletion");
  assert.ok(isIndexable(page));
});

test("Account Deletion names the app and its developer as the Play listing does", () => {
  const main = textOf(builtPage("before-production", "/delete-account/").doc.querySelector("main")!);
  assert.match(main, /Octane — Fuel & Mileage Tracker, published on Google Play by Avilash2001/);
});

test("Account Deletion gives the self-serve steps for Delete Account and Erase Data", () => {
  const main = builtPage("before-production", "/delete-account/").doc.querySelector("main")!;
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
  const main = builtPage("before-production", "/delete-account/").doc.querySelector("main")!;
  const button = main.querySelectorAll(`a[href="${DELETION_EMAIL}"]`).find((a) => /Email a request/i.test(textOf(a)));
  assert.ok(button, "an 'Email a request' button with the address and subject filled in");
  assert.match(textOf(main), /within 7 days/);
  assert.ok(main.querySelector(`a[href="${REPO_ISSUES}"]`), "the GitHub fallback");
  assert.match(textOf(main), /GitHub issues are public, so don't post your email address there/);
});

test("Account Deletion leads back to the privacy policy", () => {
  const main = builtPage("before-production", "/delete-account/").doc.querySelector("main")!;
  assert.ok(main.querySelector('a[href="/privacy"]'));
});

test("the email-confirmed page is at /email-confirmed, kept out of search", () => {
  const page = builtPage("before-production", "/email-confirmed/");
  assert.equal(textOf(page.doc.querySelector("h1")!), "Email confirmed");
  assert.ok(!isIndexable(page), "noindex");
});

test("the email-confirmed page has an 'Open Octane' button that opens the app", () => {
  const main = builtPage("before-production", "/email-confirmed/").doc.querySelector("main")!;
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
