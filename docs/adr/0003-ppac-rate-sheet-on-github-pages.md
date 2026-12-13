# ADR 0003: Benchmark prices come from PPAC, are published by GitHub Actions to GitHub Pages, and are never scraped

- **Status:** Accepted
- **Date:** 2026-12-14

The **Local Benchmark Price** used to come from a hard-coded table that went about seven months stale (issue #20). It now comes from a daily GitHub Actions workflow in this public repo. The workflow reads PPAC's daily metro price PDF, works out the other Benchmark Cities from Delhi's change, and commits a JSON file under `docs/`. GitHub Pages serves that file, and the app downloads it with a plain `fetch`. Research and sources: `docs/research/live-fuel-prices.md`.

- **PPAC is the only automated source.** It is official and free to reproduce with attribution. It gives exact petrol and diesel prices for Delhi, Mumbai, Chennai and Kolkata only. The other ten Benchmark Cities move by Delhi's change on the day prices are revised, so they are approximate and labelled that way. Premium grades and E20 stay worked out from normal petrol or diesel. CNG is kept by hand.
- **No scraping, ever.** The trackers (goodreturns, CarDekho, mypetrolprice) forbid commercial reuse, and CarDekho bans scraping outright. The oil and gas companies offer no feed a server may read. Reverse-engineering their apps is ruled out too. A missing city or grade is labelled an estimate, not filled in by a scraper.
- **₹0 running cost.** No paid price API.

## Considered Options

- **Supabase Edge Function on pg_cron, writing a public-read table** (the research report's recommendation). Rejected for three reasons. Parsing a 35-page PDF risks the 2 s Edge Function CPU limit. Free projects pause after a week of low activity, which would stop the job without anyone noticing. And every user, signed in or not, would contact Supabase, which breaks the privacy policy's promise that the app talks to Supabase only when you sign in.
- **A paid API** (API Express, Zyla, Surepass). It would give exact prices for every city and include CNG. Rejected because it costs money, its upstream source is undisclosed, and some providers' terms ban redistribution or forbid using the data after you unsubscribe.
- **Keep the static table and set a refresh reminder.** Rejected because this is exactly how issue #20 happened.

## Consequences

- Git history is the price audit trail, and a failed workflow run emails the repo owner without extra setup.
- GitHub turns off scheduled workflows in a public repo after 60 days with no activity, and the workflow pushes to `main`, so `main` must stay writable by the workflow's token.
- The app contacts GitHub Pages and nothing else for prices. The request carries no user data.
- Moving the source later, for example to a paid API, changes only the workflow. The JSON file is the contract with the app.
