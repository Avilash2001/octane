# PPAC fixtures

Saved `pdftotext -layout` text of PPAC's "RSP of Petrol and Diesel in Metro Cities since 16.6.2017" PDF. They are kept as text, not the 3.3 MB PDF.

- `ppac-metro-2026-12-10.txt`: the whole real output for the PDF posted 10 Dec 2026.
  - Source: `https://ppac.gov.in/uploads/page-images/1796882559_PP_9_a_DailyPriceMSHSD_Metro_10.12.2026.pdf`, downloaded 19 Dec 2026.
  - PDF sha256: `3d8c2c9b4c7c925bd919f78036d19909b0279bfe8284f3468cc34c0e11cec9f8` (35 pages).
  - Extracted with xpdf `pdftotext` 4.06 on Windows. CRLF was converted to LF and nothing else changed.
  - The daily workflow runs poppler's `pdftotext` on Ubuntu instead. The parser splits on whitespace, so a difference in column spacing doesn't matter. If poppler groups the top row differently, the update fails closed, and this fixture should be replaced with poppler's output.
- `ppac-metro-split-rows-2026-04-to-06.txt`: lines 201–352 of the file above, unchanged. It covers 12 Jun back to 28 Mar 2026, where rows split across lines and the petrol and diesel date columns disagree. It also includes the page break where the heading's row runs into the data.

The revision and fail-closed cases are built in `ppac-update.test.ts` from these files, by changing one value in the real top row or in the previous Rate Sheet. They are not separate hand-written PDFs.

# Rate Sheet fixture

- `rate-sheet-2026-12-10.json`: the Bundled Rate Sheet as it stood for PPAC's 10 Dec 2026 posting, checked 11 Dec 2026 00:00 UTC (`packages/core/src/rate-sheet-v1.json` at commit 228e558), unchanged. `rate-sheet-fixture.ts` loads it as `RATE_SHEET_10_DEC`.
  - The daily workflow rewrites the bundled sheet whenever PPAC posts, so tests that assert a price or a date read this file instead. Tests about the bundled sheet itself (it passes the check, both copies agree) still read the bundled sheet.
  - Never update it to follow the bundled sheet. `apps/mobile/src/__tests__/fixtures/` holds an identical copy for the app's tests.
