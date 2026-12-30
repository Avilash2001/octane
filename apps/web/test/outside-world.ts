// What the site may point at outside itself (spec #63, "Outside links" and
// "No tracking"). This list is the spec's, written out independently of the
// site's own src/site/links.ts, so a link added there that the spec does not
// allow fails the tests.
import { SITE_ORIGIN } from "./built-site.ts";

/** The one third-party request the site makes: the Rate Sheet on GitHub Pages (ADR 0006). */
export const RATE_SHEET_URL = "https://avilash2001.github.io/octane/rate-sheet-v1.json";

const REPO = "https://github.com/Avilash2001/octane";

/** A URL equal to `base`, or under it (a path, query or fragment after it). */
const atOrUnder = (url: string, base: string) =>
  url === base || ["/", "?", "#"].some((sep) => url.startsWith(base + sep));

/** The outside-link set: where a link on the site may lead. */
export function isAllowedOutsideLink(url: string): boolean {
  return (
    // the repo, its issues and issue forms, the good first issue list, the contributor guide
    atOrUnder(url, REPO) ||
    // the owner's GitHub profile
    url === "https://github.com/Avilash2001" ||
    // the owner's site
    atOrUnder(url, "https://avilash.org") ||
    // Buy Me a Coffee
    url === "https://buymeacoffee.com/avilashghop" ||
    // Google Play: the store page and the closed-test opt-in
    url === "https://play.google.com/store/apps/details?id=com.octane.fueltracker" ||
    url.startsWith("https://play.google.com/store/apps/details?id=com.octane.fueltracker&") ||
    url === "https://play.google.com/apps/testing/com.octane.fueltracker" ||
    // the closed test's Google Group, which testers join first
    url === "https://groups.google.com/g/octane-india-testers" ||
    // PPAC, the price source
    atOrUnder(url, "https://ppac.gov.in") ||
    atOrUnder(url, "https://www.ppac.gov.in")
  );
}

/** Addresses on the site itself. */
export const isOwnUrl = (url: string) => atOrUnder(url, SITE_ORIGIN);

/** XML namespace names: identifiers in SVG and scripts, never fetched. */
export const isXmlNamespace = (url: string) =>
  /^http:\/\/www\.w3\.org\/(2000\/svg|1999\/xlink|1999\/xhtml|XML\/1998\/namespace|2000\/xmlns\/?)$/.test(url) ||
  url === "http://www.sitemaps.org/schemas/sitemap/0.9";

/** An address GSAP prints in a console warning ("GSAP target … not found. https://gsap.com"): never fetched, never a link. */
export const isConsoleNotice = (file: string, url: string) => file.endsWith(".js") && url === "https://gsap.com";

/** Every absolute http(s) address written anywhere in a text, with HTML's &amp; decoded. */
export function absoluteUrlsIn(text: string): string[] {
  return [...text.matchAll(/https?:\/\/[^\s"'`<>()\\]+/g)].map((m) =>
    m[0].replace(/&amp;/g, "&").replace(/[.,;:!]+$/, ""),
  );
}
