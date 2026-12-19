# Rate Sheet fixture

`rate-sheet-2026-12-10.json` is a copy of `packages/core/src/__tests__/fixtures/rate-sheet-2026-12-10.json`: the Bundled Rate Sheet for PPAC's 10 Dec 2026 posting, checked 11 Dec 2026 00:00 UTC. `../rate-sheet-fixture.ts` loads it as `RATE_SHEET_10_DEC`.

The daily workflow rewrites the real bundled sheet, so tests that assert a price or a date use this one, and give it to the store through `OctaneStoreProvider`'s `bundledRateSheet` prop. Never update it to follow the bundled sheet.
