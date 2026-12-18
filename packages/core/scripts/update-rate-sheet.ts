/**
 * The daily Rate Sheet update, run by `.github/workflows/rate-sheet.yml` on
 * Node 24 (which runs this TypeScript directly) with poppler's `pdftotext`:
 *
 *   node packages/core/scripts/update-rate-sheet.ts [--listing-url URL]
 *     [--write-root DIR] [--report-dir DIR]
 *
 * 1. Loads PPAC's metro price listing page and picks the current PDF link.
 * 2. Downloads the PDF and runs `pdftotext -layout`.
 * 3. Calls `updateRateSheet` on the Rate Sheet in this repo.
 * 4. On success, writes the new sheet to both copies under --write-root
 *    (default: this repo) and exits 0. On a fail-closed result or any error,
 *    writes nothing and exits 1.
 *
 * Into --report-dir (default: $RUNNER_TEMP/rate-sheet) it writes `ppac.txt`
 * (the `pdftotext` output), `broken.md` on failure and `prices-moved.md` when
 * the "Prices moved" issue is due. With $GITHUB_OUTPUT set it also writes the
 * step outputs the workflow reads. Committing and opening issues are left to
 * the workflow.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { readPpacMetroTopRow, updateRateSheet } from "../src/ppac-update.ts";
import { checkRateSheet, type RateSheet } from "../src/rate-sheet.ts";
import {
  PPAC_LISTING_URL,
  RATE_SHEET_PATHS,
  brokenFeedReport,
  commitMessage,
  pickPpacMetroPdfLink,
  pricesMovedIssue,
  serializeRateSheet,
} from "./rate-sheet-workflow.ts";

const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const FETCH_TIMEOUT_MS = 60_000;
const HEADERS = { "user-agent": "Mozilla/5.0 (compatible; rate-sheet-update/1.0)" };

const { values: args } = parseArgs({
  options: {
    "listing-url": { type: "string" },
    "write-root": { type: "string" },
    "report-dir": { type: "string" },
  },
});
const listingUrl = args["listing-url"]?.trim() || PPAC_LISTING_URL;
const writeRoot = args["write-root"] || REPO_ROOT;
const reportDir = args["report-dir"] || join(process.env.RUNNER_TEMP || tmpdir(), "rate-sheet");
const runUrl = process.env.GITHUB_RUN_ID
  ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
  : "(a local run)";

/** Sets a step output for the workflow; a no-op outside GitHub Actions. */
function output(name: string, value: string | boolean) {
  const file = process.env.GITHUB_OUTPUT;
  if (file) appendFileSync(file, `${name}=${String(value).replace(/\r?\n/g, " ")}\n`);
}

function report(name: string, text: string) {
  writeFileSync(join(reportDir, name), text);
}

async function download(url: string, what: string): Promise<Response> {
  const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`the ${what} answered HTTP ${response.status}: ${url}`);
  return response;
}

function readPreviousSheet(): RateSheet {
  const bundled = readFileSync(join(REPO_ROOT, RATE_SHEET_PATHS.bundled), "utf8");
  const pages = readFileSync(join(REPO_ROOT, RATE_SHEET_PATHS.pages), "utf8");
  if (bundled !== pages) {
    throw new Error(`${RATE_SHEET_PATHS.bundled} and ${RATE_SHEET_PATHS.pages} differ; make them byte-identical by PR`);
  }
  const checked = checkRateSheet(JSON.parse(bundled));
  if (!checked.ok) throw new Error(`the Rate Sheet in the repo is invalid: ${checked.reason}`);
  return checked.sheet;
}

function writePricesMoved(sheet: RateSheet, previous: RateSheet, revised: boolean, now: Date) {
  const issue = pricesMovedIssue({ sheet, previous, revised, now });
  report("prices-moved.md", issue.body);
  output("prices_moved", true);
  console.log(`"${issue.title}" is due (revised: ${revised}).`);
}

/** An error's message, with its cause: fetch's "fetch failed" alone says nothing. */
function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  return error.cause ? `${error.message} (${describeError(error.cause)})` : error.message;
}

async function main(): Promise<number> {
  mkdirSync(reportDir, { recursive: true });
  output("prices_moved", false);
  const now = new Date();
  let pdfUrl: string | undefined;

  const fail = (reason: string) => {
    const escaped = reason.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
    console.error(`::error title=Rate Sheet not updated::${escaped}`);
    report("broken.md", brokenFeedReport({ reason, now, runUrl, listingUrl, pdfUrl }));
    output("result", "fail-closed");
    return 1;
  };

  try {
    const previous = readPreviousSheet();
    console.log(`Previous sheet: checked ${previous.checkedAt}, PPAC posting ${previous.lastPostingDate}.`);

    console.log(`Listing page: ${listingUrl}`);
    const html = await (await download(listingUrl, "listing page")).text();
    const link = pickPpacMetroPdfLink(html, listingUrl);
    if (!link.ok) {
      report("listing.html", html);
      return fail(link.reason);
    }
    pdfUrl = link.url;
    output("pdf_url", pdfUrl);
    console.log(`PDF: ${pdfUrl}`);

    const pdf = Buffer.from(await (await download(pdfUrl, "PDF link")).arrayBuffer());
    if (pdf.subarray(0, 5).toString("latin1") !== "%PDF-") {
      return fail(`the PDF link didn't return a PDF (${pdf.length} bytes starting "${pdf.subarray(0, 16).toString("latin1")}")`);
    }
    const pdfPath = join(reportDir, "ppac.pdf");
    writeFileSync(pdfPath, pdf);
    const text = execFileSync("pdftotext", ["-layout", "-enc", "UTF-8", pdfPath, "-"], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    report("ppac.txt", text);

    const top = readPpacMetroTopRow(text);
    console.log(top.ok ? `Top row: ${JSON.stringify(top.row)}` : `Top row: unreadable (${top.reason})`);

    const update = updateRateSheet(previous, text, now);
    if (update.result === "fail-closed") {
      if (update.manualRateOverdue) writePricesMoved(previous, previous, false, now);
      return fail(`${update.failure}: ${update.reason}`);
    }

    const bytes = serializeRateSheet(update.sheet);
    for (const path of Object.values(RATE_SHEET_PATHS)) {
      const target = join(writeRoot, path);
      mkdirSync(join(target, ".."), { recursive: true });
      writeFileSync(target, bytes);
    }
    output("result", update.result);
    output("posting_date", update.sheet.lastPostingDate);
    output("checked_at", update.sheet.checkedAt);
    output("commit_message", commitMessage(update.result, update.sheet));
    console.log(`${update.result}: checked ${update.sheet.checkedAt}, posting ${update.sheet.lastPostingDate}. Wrote both copies under ${writeRoot}.`);

    if (update.revised || update.manualRateOverdue) {
      writePricesMoved(update.sheet, previous, update.revised, now);
    }
    return 0;
  } catch (error) {
    return fail(describeError(error));
  }
}

process.exitCode = await main();
