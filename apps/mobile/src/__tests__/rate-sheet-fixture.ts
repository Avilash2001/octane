import { checkRateSheet, type RateSheet } from "@octane/core";
import fixtureJson from "./fixtures/rate-sheet-2026-12-10.json" with { type: "json" };

/**
 * A fixed Rate Sheet for tests: the Bundled Rate Sheet as it stood for PPAC's
 * 10 Dec 2026 posting, checked 11 Dec 2026 00:00 UTC (commit 228e558). The
 * daily workflow rewrites the bundled sheet, so a test that asserts a price or
 * a date reads this one, and hands it to the store as `bundledRateSheet`.
 */
export const RATE_SHEET_10_DEC: RateSheet = (() => {
  const result = checkRateSheet(fixtureJson);
  if (!result.ok) throw new Error(`The test Rate Sheet fixture is invalid: ${result.reason}`);
  return result.sheet;
})();
