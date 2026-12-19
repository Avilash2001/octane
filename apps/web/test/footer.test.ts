// The footer (spec #63, stories 60–62).
import assert from "node:assert/strict";
import { test } from "node:test";
import { builtPage, textOf } from "./built-site.ts";

const footer = () => {
  const found = builtPage("before-production", "/").doc.querySelector("footer");
  assert.ok(found, "the landing page has a footer");
  return found;
};

const linkTo = (href: string) => {
  const a = footer().querySelector(`a[href="${href}"]`);
  assert.ok(a, `the footer links to ${href}`);
  return a;
};

test("the footer credits the maker, linking to avilash.org", () => {
  assert.match(textOf(footer()), /Designed and built by Avilash Ghosh/);
  assert.equal(textOf(linkTo("https://avilash.org")), "Avilash Ghosh");
});

test("the footer has the Buy Me a Coffee link", () => {
  assert.match(textOf(linkTo("https://buymeacoffee.com/avilashghop")), /coffee/i);
});

test("the footer says the site sets no cookies", () => {
  assert.match(textOf(footer()), /This site sets no cookies/);
});

test("the footer links to the privacy policy, Account Deletion and the GitHub repo", () => {
  assert.match(textOf(linkTo("/privacy")), /privacy/i);
  assert.match(textOf(linkTo("/delete-account")), /Account Deletion/);
  assert.match(textOf(linkTo("https://github.com/Avilash2001/octane")), /GitHub/);
});
