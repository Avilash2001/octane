import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { RateSheet } from "../src/rate-sheet.ts";
import { RATE_SHEET_10_DEC } from "../src/__tests__/rate-sheet-fixture.ts";
import {
  PPAC_LISTING_URL,
  PRICES_MOVED_TITLE,
  brokenFeedReport,
  commitMessage,
  pickPpacMetroPdfLink,
  pricesMovedIssue,
  serializeRateSheet,
} from "./rate-sheet-workflow.ts";

const PDF_18_DEC =
  "https://ppac.gov.in/uploads/page-images/1797574293_PP_9_a_DailyPriceMSHSD_Metro_18.12.2026.pdf";

/** The listing page's link to the metro PDF, as served on 19 Dec 2026. */
const REAL_LINK = `<li class="wow fadeInUp animated" style="visibility: visible;"><a class="fz18 fw400 my-4 mb-auto" href="${PDF_18_DEC}" target="_BLANK">Current </a></li>`;
/** Other PDFs the same page links from its menus. */
const OTHER_PDFS = `
  <a href="https://ppac.gov.in/download.php?file=menu/1796124665_WEB_UPLOAD_FLASH_REPORT_NOV26.pdf">Flash report</a>
  <a href="https://ppac.gov.in/uploads/page-images/25_PDF_SIGNED_PPAC_CERTIFICATE_1.pdf">Certificate</a>`;

const page = (...parts: string[]) => `<html><body>${OTHER_PDFS}${parts.join("\n")}</body></html>`;

function assertPicked(html: string, url: string) {
  const picked = pickPpacMetroPdfLink(html, PPAC_LISTING_URL);
  assert.deepEqual(picked, { ok: true, url });
}

function assertNoPick(html: string, reasonPart: RegExp) {
  const picked = pickPpacMetroPdfLink(html, PPAC_LISTING_URL);
  assert.equal(picked.ok, false);
  if (!picked.ok) assert.match(picked.reason, reasonPart);
}

describe("pickPpacMetroPdfLink", () => {
  it("picks the metro PDF from the real listing page's link, ignoring the other PDFs", () => {
    assertPicked(page(REAL_LINK), PDF_18_DEC);
  });

  it("resolves a relative link against the listing page", () => {
    assertPicked(
      page(`<a href='/uploads/page-images/1_PP_9_a_DailyPriceMSHSD_Metro_19.12.2026.pdf'>Current</a>`),
      "https://ppac.gov.in/uploads/page-images/1_PP_9_a_DailyPriceMSHSD_Metro_19.12.2026.pdf"
    );
  });

  it("accepts the same link repeated", () => {
    assertPicked(page(REAL_LINK, REAL_LINK), PDF_18_DEC);
  });

  it("picks the latest date when the page links several days", () => {
    const older = PDF_18_DEC.replace("18.12.2026", "17.12.2026").replace("1797574293", "1797487893");
    const newer = PDF_18_DEC.replace("18.12.2026", "02.01.2027").replace("1797574293", "1798000000");
    assertPicked(page(`<a href="${older}">`, `<a href="${newer}">`, REAL_LINK), newer);
  });

  it("fails when the page has no metro PDF link", () => {
    assertNoPick(page(), /no link to the metro price PDF/);
  });

  it("fails when two different links carry the same latest date", () => {
    const twin = PDF_18_DEC.replace("1797574293", "1797574999");
    assertNoPick(page(REAL_LINK, `<a href="${twin}">`), /2 links share the latest date/);
  });

  it("fails when one of several links has no date to compare", () => {
    const undated = "https://ppac.gov.in/uploads/page-images/PP_9_a_DailyPriceMSHSD_Metro.pdf";
    assertNoPick(page(REAL_LINK, `<a href="${undated}">`), /no DD\.MM\.YYYY date/);
  });

  it("ignores data-href and data-src attributes", () => {
    const decoy = PDF_18_DEC.replace("18.12.2026", "19.12.2026");
    assertPicked(page(`<a data-href="${decoy}" href="${PDF_18_DEC}">`), PDF_18_DEC);
  });

  it("ignores a metro PDF link on a host that isn't PPAC's", () => {
    assertNoPick(
      page(`<a href="https://example.com/PP_9_a_DailyPriceMSHSD_Metro_18.12.2026.pdf">`),
      /no link to the metro price PDF/
    );
  });
});

describe("serializeRateSheet", () => {
  it("writes the sheet as two-space JSON with a final newline", () => {
    const text = serializeRateSheet(RATE_SHEET_10_DEC);
    assert.equal(text, `${JSON.stringify(RATE_SHEET_10_DEC, null, 2)}\n`);
  });
});

describe("pricesMovedIssue", () => {
  const NOW = new Date("2026-12-19T07:30:00.000Z");
  const revisedSheet: RateSheet = {
    ...structuredClone(RATE_SHEET_10_DEC),
    lastPostingDate: "2026-12-18",
  };
  const delhi = revisedSheet.cities.find((c) => c.city === "Delhi")!;
  delhi.petrol = { value: 104.62, kind: "published", setOn: "2026-12-18" };
  delhi.diesel = { value: 96.2, kind: "published", setOn: "2026-12-18" };

  it("has the one fixed title", () => {
    const issue = pricesMovedIssue({
      sheet: revisedSheet,
      previous: RATE_SHEET_10_DEC,
      revised: true,
      now: NOW,
    });
    assert.equal(issue.title, PRICES_MOVED_TITLE);
    assert.equal(PRICES_MOVED_TITLE, "Prices moved: check derived cities and CNG");
  });

  it("lists all 14 Benchmark Cities as unticked checklist items, in sheet order", () => {
    const { body } = pricesMovedIssue({ sheet: revisedSheet, previous: RATE_SHEET_10_DEC, revised: true, now: NOW });
    const items = body.split("\n").filter((line) => line.startsWith("- [ ] "));
    assert.equal(items.length, 14);
    assert.deepEqual(
      items.map((line) => /^- \[ \] \*\*(.+?)\*\*/.exec(line)?.[1]),
      revisedSheet.cities.map((c) => c.city)
    );
    assert.match(items[0]!, /Delhi.*petrol ₹104\.62\/L \(PPAC, set 2026-12-18\)/);
    assert.match(body, /CNG ₹\d+(\.\d+)?\/kg \(Checked by hand, set 2026-12-11\)/);
  });

  it("says what moved on a revision", () => {
    const { body } = pricesMovedIssue({ sheet: revisedSheet, previous: RATE_SHEET_10_DEC, revised: true, now: NOW });
    assert.match(body, /PPAC posted new prices on 2026-12-18/);
    assert.match(body, /Delhi petrol ₹102\.12 → ₹104\.62 \(\+₹2\.50\)/);
    assert.match(body, /Delhi diesel ₹95\.20 → ₹96\.20 \(\+₹1\.00\)/);
  });

  it("names the overdue Manual Rates when they are the reason", () => {
    const { body } = pricesMovedIssue({
      sheet: RATE_SHEET_10_DEC,
      previous: RATE_SHEET_10_DEC,
      revised: false,
      now: new Date("2027-02-10T07:30:00Z"),
    });
    assert.doesNotMatch(body, /PPAC posted new prices/);
    assert.match(body, /more than 60 days ago/);
    assert.match(body, /Pune CNG, set 2026-12-11/);
  });

  it("sends the checker to official channels only and asks for a PR as Manual Rates", () => {
    const { body } = pricesMovedIssue({ sheet: revisedSheet, previous: RATE_SHEET_10_DEC, revised: true, now: NOW });
    assert.match(body, /IndianOil ONE/);
    assert.match(body, /SMS/);
    assert.match(body, /city gas company's own site/);
    assert.match(body, /never a price tracker/i);
    assert.match(body, /"kind": "manual"/);
    assert.match(body, /packages\/core\/src\/rate-sheet-v1\.json/);
    assert.match(body, /docs\/rate-sheet-v1\.json/);
  });
});

describe("brokenFeedReport", () => {
  it("says what failed, where it looked and which run to read", () => {
    const body = brokenFeedReport({
      reason: "no-top-row: no \"Table Posted\" line on the first page",
      now: new Date("2026-12-19T07:31:02.000Z"),
      runUrl: "https://github.com/Avilash2001/octane/actions/runs/42",
      listingUrl: PPAC_LISTING_URL,
      pdfUrl: PDF_18_DEC,
    });
    assert.match(body, /no-top-row: no "Table Posted" line/);
    assert.match(body, /2026-12-19 07:31 UTC/);
    assert.match(body, /actions\/runs\/42/);
    assert.ok(body.includes(PPAC_LISTING_URL));
    assert.ok(body.includes(PDF_18_DEC));
    assert.match(body, /Nothing was written or committed/);
  });

  it("leaves out the PDF line when the run never found one", () => {
    const body = brokenFeedReport({
      reason: "the listing page answered HTTP 404",
      now: new Date("2026-12-19T07:31:02.000Z"),
      runUrl: "https://github.com/Avilash2001/octane/actions/runs/42",
      listingUrl: "https://ppac.gov.in/nope",
    });
    assert.doesNotMatch(body, /PDF:/);
  });
});

describe("commitMessage", () => {
  it("names the result and the posting date", () => {
    assert.equal(
      commitMessage("no-price-change", RATE_SHEET_10_DEC),
      "chore(rate-sheet): checked PPAC, no price change (posted 2026-12-10)"
    );
    assert.equal(
      commitMessage("revision", RATE_SHEET_10_DEC),
      "feat(rate-sheet): PPAC revision posted 2026-12-10"
    );
  });
});
