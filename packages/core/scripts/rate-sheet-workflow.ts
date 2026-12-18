import { overdueManualRates } from "../src/ppac-update.ts";
import type { RateKind, RateSheet, RateSheetFuel } from "../src/rate-sheet.ts";

/**
 * The pure parts of the daily Rate Sheet workflow (`.github/workflows/rate-sheet.yml`):
 * finding the PDF link, and the text of commits and issues. The downloading,
 * `pdftotext` and file writing live in `update-rate-sheet.ts`; `gh` and `git`
 * live in the workflow.
 */

/** PPAC's "RSP of Petrol and Diesel in Metro Cities since 16.6.2017" listing page. */
export const PPAC_LISTING_URL =
  "https://ppac.gov.in/retail-selling-price-rsp-of-petrol-diesel-and-domestic-lpg/rsp-of-petrol-and-diesel-in-metro-cities-since-16-6-2017";

/** The one "Prices moved" issue's title; the workflow opens it only when none is open. */
export const PRICES_MOVED_TITLE = "Prices moved: check derived cities and CNG";
/** The one `price-feed-broken` issue's title; later failures comment on it. */
export const PRICE_FEED_BROKEN_TITLE = "Price feed broken: the daily Rate Sheet update failed";

/** Both copies of the Rate Sheet, relative to the repo root. They must stay byte-identical. */
export const RATE_SHEET_PATHS = {
  bundled: "packages/core/src/rate-sheet-v1.json",
  pages: "docs/rate-sheet-v1.json",
} as const;

/** The exact bytes both Rate Sheet copies hold. */
export function serializeRateSheet(sheet: RateSheet): string {
  return `${JSON.stringify(sheet, null, 2)}\n`;
}

export type PdfLinkResult = { ok: true; url: string } | { ok: false; reason: string };

/** The metro PDF's file name: "<upload id>_PP_9_a_DailyPriceMSHSD_Metro_18.12.2026.pdf". */
const METRO_PDF_NAME = /DailyPriceMSHSD_Metro[^/]*\.pdf$/i;
const PDF_DATE = /_(\d{2})\.(\d{2})\.(\d{4})\.pdf$/i;
const LINK_ATTRIBUTE = /(?:^|\s)(?:href|src)\s*=\s*(["'])(.*?)\1/gis;

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function isPpacHost(url: URL): boolean {
  return url.protocol === "https:" && (url.hostname === "ppac.gov.in" || url.hostname.endsWith(".ppac.gov.in"));
}

/** "…_18.12.2026.pdf" → "2026-12-18", or null. */
function pdfDate(url: string): string | null {
  const match = PDF_DATE.exec(url);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : null;
}

/**
 * Finds the current metro price PDF on PPAC's listing page. Its file name
 * changes every day, so it can't be guessed. Only https links on PPAC's own
 * site count. Several different links are allowed only if each carries a
 * date in its name and one date is the latest; anything else fails, so the
 * workflow never reads a PDF it isn't sure of.
 */
export function pickPpacMetroPdfLink(html: string, listingUrl: string): PdfLinkResult {
  const links = new Set<string>();
  for (const match of html.matchAll(LINK_ATTRIBUTE)) {
    let url: URL;
    try {
      url = new URL(decodeEntities(match[2]!.trim()), listingUrl);
    } catch {
      continue;
    }
    if (isPpacHost(url) && METRO_PDF_NAME.test(url.pathname)) links.add(url.href);
  }

  const found = [...links];
  if (found.length === 0) {
    return { ok: false, reason: `the listing page has no link to the metro price PDF (…DailyPriceMSHSD_Metro….pdf on ppac.gov.in)` };
  }
  if (found.length === 1) return { ok: true, url: found[0]! };

  const dated = found.map((url) => ({ url, date: pdfDate(url) }));
  const undated = dated.find((d) => d.date === null);
  if (undated) {
    return { ok: false, reason: `the listing page links ${found.length} metro PDFs and ${undated.url} has no DD.MM.YYYY date to tell them apart` };
  }
  const latest = dated.reduce((a, b) => (b.date! > a.date! ? b : a)).date;
  const newest = dated.filter((d) => d.date === latest);
  if (newest.length > 1) {
    return { ok: false, reason: `${newest.length} links share the latest date ${latest}: ${newest.map((d) => d.url).join(", ")}` };
  }
  return { ok: true, url: newest[0]!.url };
}

const KIND_LABELS: Record<RateKind, string> = {
  published: "PPAC",
  derived: "Estimated",
  manual: "Checked by hand",
};
const FUEL_NAMES: Record<RateSheetFuel, string> = { petrol: "petrol", diesel: "diesel", cng: "CNG" };
const UNITS: Record<RateSheetFuel, string> = { petrol: "L", diesel: "L", cng: "kg" };

const rupees = (value: number) => `₹${value.toFixed(2)}`;
const signedRupees = (value: number) => `${value < 0 ? "−" : "+"}₹${Math.abs(value).toFixed(2)}`;
/** Subtracts in whole paise, as the update does. */
const changeOf = (after: number, before: number) => (Math.round(after * 100) - Math.round(before * 100)) / 100;

export interface PricesMovedInput {
  /** The sheet to check against: the new one, or the previous one when the run failed closed. */
  sheet: RateSheet;
  /** The sheet before this run, for the revision's Delhi change. */
  previous: RateSheet;
  revised: boolean;
  now: Date;
}

/**
 * The "Prices moved: check derived cities and CNG" issue: why it opened, the
 * 14 Benchmark Cities as a checklist with what the sheet says now, where to
 * check (official channels only, ADR 0003) and how to correct a price by PR.
 */
export function pricesMovedIssue({ sheet, previous, revised, now }: PricesMovedInput): {
  title: string;
  body: string;
} {
  const why: string[] = [];
  if (revised) {
    const before = previous.cities.find((c) => c.city === "Delhi");
    const after = sheet.cities.find((c) => c.city === "Delhi");
    const moves =
      before && after
        ? (["petrol", "diesel"] as const).map((fuel) => {
            const from = before[fuel].value;
            const to = after[fuel].value;
            return ` Delhi ${fuel} ${rupees(from)} → ${rupees(to)} (${signedRupees(changeOf(to, from))})`;
          })
        : [];
    why.push(
      `- **PPAC posted new prices on ${sheet.lastPostingDate}.**${moves.join(",")}${moves.length ? "." : ""} The 4 metros now carry PPAC's prices; the other 10 cities moved by Delhi's change and are Estimated (Derived Rates), which drift from the real pump price over time.`
    );
  }
  const overdue = overdueManualRates(sheet, now);
  if (overdue.length > 0) {
    const list = overdue.map((o) => `${o.city} ${FUEL_NAMES[o.fuel]}, set ${o.rate.setOn}`).join("; ");
    why.push(`- **Some prices checked by hand were set more than 60 days ago:** ${list}.`);
  }

  const checklist = sheet.cities.map((c) => {
    const rates = (["petrol", "diesel", "cng"] as const).map((fuel) => {
      const rate = c[fuel];
      return `${FUEL_NAMES[fuel]} ${rupees(rate.value)}/${UNITS[fuel]} (${KIND_LABELS[rate.kind]}, set ${rate.setOn})`;
    });
    return `- [ ] **${c.city}** (${c.state}): ${rates.join(" · ")}`;
  });

  const body = [
    "The daily Rate Sheet workflow opened this issue because:",
    "",
    ...why,
    "",
    "## Check each city",
    "",
    "Compare what the Rate Sheet says now with an official price, and tick the city once it matches or a fix is in a PR.",
    "",
    ...checklist,
    "",
    "## Where to check (official channels only)",
    "",
    "- **Petrol and diesel:** the IndianOil ONE app, or IndianOil's SMS price service, for a pump in that city.",
    "- **CNG:** the city gas company's own site (for example IGL for Delhi, MGL for Mumbai).",
    "- Never a price tracker or aggregator site, and no scraping (ADR 0003).",
    "",
    "## How to correct a price",
    "",
    `Open a PR that edits **both** \`${RATE_SHEET_PATHS.bundled}\` and \`${RATE_SHEET_PATHS.pages}\`, which must stay byte-identical (two-space JSON with a final newline). For each corrected price set \`"value"\` to the checked price, \`"kind": "manual"\` and \`"setOn"\` to the date you checked it. Run \`pnpm test\`, merge, and close this issue. A hand-checked petrol or diesel price goes back to following Delhi's change at the next PPAC revision.`,
    "",
    "_Opened by the daily Rate Sheet workflow. Another one opens only after this one is closed._",
  ].join("\n");

  return { title: PRICES_MOVED_TITLE, body };
}

export interface BrokenFeedInput {
  reason: string;
  now: Date;
  runUrl: string;
  listingUrl: string;
  pdfUrl?: string;
}

/** The body of the `price-feed-broken` issue, or of a comment on the open one. */
export function brokenFeedReport({ reason, now, runUrl, listingUrl, pdfUrl }: BrokenFeedInput): string {
  const when = `${now.toISOString().slice(0, 16).replace("T", " ")} UTC`;
  return [
    `**The daily Rate Sheet update failed on ${when}.** Nothing was written or committed, so the app keeps the last good Rate Sheet.`,
    "",
    `- **Reason:** ${reason}`,
    `- **Run:** ${runUrl}`,
    `- **Listing page:** ${listingUrl}`,
    ...(pdfUrl ? [`- **PDF:** ${pdfUrl}`] : []),
    "",
    "If PPAC changed its page or PDF format, update the link picker (`packages/core/scripts/rate-sheet-workflow.ts`) or the parser (`packages/core/src/ppac-update.ts`) and its fixtures. The run's `rate-sheet-run` artifact holds the `pdftotext` output. Close this issue once a run succeeds again.",
  ].join("\n");
}

/** The commit message for a successful run. */
export function commitMessage(result: "revision" | "no-price-change", sheet: RateSheet): string {
  return result === "revision"
    ? `feat(rate-sheet): PPAC revision posted ${sheet.lastPostingDate}`
    : `chore(rate-sheet): checked PPAC, no price change (posted ${sheet.lastPostingDate})`;
}
