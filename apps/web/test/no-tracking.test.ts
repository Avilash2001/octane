// No cookies, no third-party scripts, and no outside origins except the Rate
// Sheet (spec #63, "No tracking", stories 61–62).
import assert from "node:assert/strict";
import { test } from "node:test";
import { LAUNCH_STAGES, builtFiles, builtPages } from "./built-site.ts";
import {
  RATE_SHEET_URL,
  absoluteUrlsIn,
  isAllowedOutsideLink,
  isConsoleNotice,
  isOwnUrl,
  isXmlNamespace,
} from "./outside-world.ts";

const TEXT_FILES = [".html", ".css", ".js", ".mjs", ".svg", ".json", ".xml", ".txt", ".webmanifest"];

/** Attributes that make a browser fetch something. */
const FETCHING = [
  ["script", "src"],
  ["link", "href"],
  ["img", "src"],
  ["img", "srcset"],
  ["source", "src"],
  ["source", "srcset"],
  ["video", "src"],
  ["video", "poster"],
  ["audio", "src"],
  ["track", "src"],
  ["iframe", "src"],
  ["embed", "src"],
  ["object", "data"],
  ["image", "href"],
  ["use", "href"],
  ["form", "action"],
] as const;

/** Links that only name a page (canonical, alternate) rather than load it. */
const NAMING_RELS = new Set(["canonical", "alternate"]);

const isOnSite = (value: string) => {
  const v = value.trim();
  return v.startsWith("data:") || (!/^[a-z][a-z0-9+.-]*:/i.test(v) && !v.startsWith("//")) || isOwnUrl(v);
};

for (const stage of LAUNCH_STAGES) {
  test(`${stage}: pages load scripts, styles, fonts and images only from the site`, () => {
    const offenders: string[] = [];
    for (const page of builtPages(stage)) {
      for (const [tag, attr] of FETCHING) {
        for (const el of page.doc.querySelectorAll(`${tag}[${attr}]`)) {
          if (tag === "link" && NAMING_RELS.has((el.getAttribute("rel") ?? "").toLowerCase())) continue;
          const value = el.getAttribute(attr) ?? "";
          const urls = attr === "srcset" ? value.split(",").map((s) => s.trim().split(/\s+/)[0] ?? "") : [value];
          for (const url of urls) if (!isOnSite(url)) offenders.push(`${page.url}: <${tag} ${attr}="${url}">`);
        }
      }
    }
    for (const css of builtFiles(stage, ".css")) {
      for (const m of css.text.matchAll(/(?:url\(\s*["']?|@import\s+["'])([^"')]+)/g)) {
        if (!isOnSite(m[1]!)) offenders.push(`${css.path}: ${m[1]}`);
      }
    }
    assert.deepEqual(offenders, []);
  });

  test(`${stage}: nothing sets or reads a cookie`, () => {
    for (const file of builtFiles(stage, ".html", ".js", ".mjs")) {
      assert.doesNotMatch(file.text, /document\s*\.\s*cookie|cookieStore/, `${file.path} touches cookies`);
      assert.doesNotMatch(file.text, /http-equiv\s*=\s*["']?set-cookie/i, `${file.path} sets a cookie`);
    }
  });

  test(`${stage}: the only outside origin referenced is the Rate Sheet, besides links`, () => {
    const offenders: string[] = [];
    for (const file of builtFiles(stage, ...TEXT_FILES)) {
      for (const url of absoluteUrlsIn(file.text)) {
        if (isOwnUrl(url) || isXmlNamespace(url) || url === RATE_SHEET_URL || isAllowedOutsideLink(url)) continue;
        if (isConsoleNotice(file.path, url)) continue;
        offenders.push(`${file.path}: ${url}`);
      }
    }
    assert.deepEqual(offenders, []);
  });
}
