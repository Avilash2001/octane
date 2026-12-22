/// <reference types="node" />
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

/**
 * The privacy policy, Account Deletion and email-confirmed pages live on the
 * landing site (ADR 0006), whose own tests check their content. What stays in
 * docs/ is served at the addresses given out before the move, and sends people on.
 */
const SITE = "https://octane.avilash.org";
const docsFile = (name: string) => new URL(`../../../../docs/${name}`, import.meta.url);

/** Old address under avilash2001.github.io/octane/ → new address. */
const forwards = {
  "index.html": `${SITE}/privacy`,
  "privacy-policy.html": `${SITE}/privacy`,
  "delete-account.html": `${SITE}/delete-account`,
  "email-confirmed.html": `${SITE}/email-confirmed`,
};

const attributesOf = (tag: string): Record<string, string> =>
  Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1]!, m[2]!]));

const tags = (html: string, name: string) =>
  [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "g"))].map((m) => attributesOf(m[0]));

describe("the old privacy policy, Account Deletion and email-confirmed addresses", () => {
  for (const [name, target] of Object.entries(forwards)) {
    it(`${name} forwards immediately to ${target}`, () => {
      const html = readFileSync(docsFile(name), "utf8");
      const refresh = tags(html, "meta").find((m) => m["http-equiv"]?.toLowerCase() === "refresh");
      assert.equal(refresh?.content, `0; url=${target}`);
    });

    it(`${name} declares ${target} as canonical, and links to it`, () => {
      const html = readFileSync(docsFile(name), "utf8");
      const canonical = tags(html, "link").filter((l) => l.rel === "canonical");
      assert.deepEqual(canonical.map((l) => l.href), [target]);
      assert.deepEqual(tags(html, "a").map((a) => a.href), [target]);
    });
  }

  it("keeps no second copy of the policy", () => {
    assert.ok(!existsSync(docsFile("privacy-policy.md")), "docs/privacy-policy.md is retired");
    for (const name of Object.keys(forwards)) {
      assert.doesNotMatch(readFileSync(docsFile(name), "utf8"), /Effective Date|Row-Level Security/);
    }
  });
});
