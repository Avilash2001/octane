// Every link leads somewhere on the site or into the outside-link set
// (spec #63, "Outside links").
import assert from "node:assert/strict";
import { test } from "node:test";
import { LAUNCH_STAGES, builtPages } from "./built-site.ts";
import { isAllowedOutsideLink, isOwnUrl } from "./outside-world.ts";

/** Schemes that open an app rather than a web page: the email route and the Octane app. */
const APP_SCHEMES = ["mailto:", "octane:"];

for (const stage of LAUNCH_STAGES) {
  test(`${stage}: every outside link is in the allowed set`, () => {
    const offenders: string[] = [];
    for (const page of builtPages(stage)) {
      for (const a of page.doc.querySelectorAll("a[href], area[href]")) {
        const href = (a.getAttribute("href") ?? "").trim();
        const isRelative = !/^[a-z][a-z0-9+.-]*:/i.test(href) && !href.startsWith("//");
        if (isRelative) continue;
        if (APP_SCHEMES.some((s) => href.toLowerCase().startsWith(s))) continue;
        if (/^https:\/\//.test(href) && (isOwnUrl(href) || isAllowedOutsideLink(href))) continue;
        offenders.push(`${page.url}: ${href}`);
      }
    }
    assert.deepEqual(offenders, [], "links outside the allowed set");
  });
}
