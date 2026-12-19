# Octane

**Every litre, accounted for.**

A private, bloat-free fuel log that learns what your vehicle really returns. Free, open source, and on your phone, not someone's cloud.

[octane.avilash.org](https://octane.avilash.org) · [Join the closed test on Google Play](https://play.google.com/apps/testing/com.octane.fueltracker) · [Contributor guide](CONTRIBUTING.md)

Octane is an Android app for drivers and riders, India first. A Fill-Up is three numbers at the pump: fuel, cost and odometer. From them Octane learns what your vehicle really returns, what you really spend, and how your fuel choices affect you. Avilash Ghosh built it in Kolkata, for himself first.

## Four pillars

### Yours, on your phone

- Your Vehicles and Fill-Ups stay on your phone unless you choose to sync. No account needed: the optional Sync Profile only keeps your phones in step.
- Approximate location only, and only to find your Benchmark City. You can pick the city yourself instead.
- Erase Data removes your Vehicles and Fill-Ups from this phone and, if you sync, from the cloud, and from your other phones when they next sync. Account Deletion is in the app.
- Scan's photos are read on your phone, never uploaded, and deleted once the Fill-Up is sealed or discarded.

### Numbers you can trust

- An Economy Range instead of a fake exact figure: "30–50 km/L · learning" at first, narrowing to "42 km/L ± 3" as you log. It works with partial fills.
- Every price is labelled by its source ("PPAC", "Estimated" or "Checked by hand"), with the date prices were last checked.
- Conflicts, such as a missed Fill-Up or a mistyped odometer, are flagged, never hidden.
- Your entries are never rewritten.

### Nothing extra

- Fuel, cost, odometer. That is a Fill-Up.
- No feeds, no streaks, no badges, no bloat.

### Free, and open

- Never charged for. No ads.
- MIT-licensed, so you can read every line and check every claim.
- Built by one developer and given away.

## What it does

- **Logging at the pump:** the Live Readout shows the Pump Unit Price, how it compares with your city's price, and the distance since the last Fill-Up as you type. Fuel Variant pills, an optional station, note and date, a "Tank full" guess (an odd auto-stop amount means full, a round amount partial), an optional Gauge Reading, and "Seal Fill-Up" with the Peak-End verdict. Past Fill-Ups can be edited.
- **Scan:** a Dashboard Photo when you pull in fills the odometer and Gauge Reading and picks the matching Vehicle; a Pump Photo after fuelling fills fuel and cost. Filled fields are tagged "Scanned", a Vehicle with no gauge type is asked for one inline, and the Dashboard Layout learns where the odometer and gauge sit, on this phone only. The Fill-Up Draft keeps a half-done Scan across the fuelling, gallery photos work too, and the app icon has a "Scan Fill-Up" shortcut. It works offline.
- **The Economy Range engine:** the Economy Range, Fuel Left, the Gauge Curve, Riding Variation, Conflict hints and the Drift card. Exact per-fill economy only between two Full Fills, and older history counts straight away.
- **Garage and Vehicles:** many Vehicles, each with its own units and currency; the Collector Vault's five metallic finishes; Model Profiles for popular Indian models; Tank Capacity with a one-time Capacity Nudge; editing a Vehicle.
- **Overview and Insights:** the Vault Deck, the overview strip (total spent, Local Benchmark Price, cost per km), the Fill-Up ledger, the Club Welcome with a sample garage, scrubber charts for Monthly Spend and the Economy Range, the Fuel Variant breakdown, Pump Unit Price against Local Benchmark Price, and the cadence strip.
- **Honest local fuel prices:** your Pump Unit Price against the Local Benchmark Price on every Fill-Up, from a Rate Sheet published every day for 14 Benchmark Cities, with an India (Avg) fallback. Each price is labelled "PPAC", "Estimated" or "Checked by hand". Choose your Benchmark City, or let approximate location pick it.
- **Privacy, your data and optional sync:** no signup, works offline, the optional Sync Profile, the Location Primer, Erase Data on every synced phone, Account Deletion in the app, and Settings from the gear on every tab.
- **Polish and updates:** a seamless launch, over-the-air fixes with an "Update ready · Restart" pill, Play in-app updates, the Obsidian and NeoPOP look, Reduce Motion respected, and an About section in Settings.

The full tour, with each feature linked to the GitHub issue that specced it, is on [octane.avilash.org](https://octane.avilash.org).

## Status

Version 0.4.0, with Scan, is on Google Play's closed test (Android 8.0 or later, India). Production follows once the 14-day closed test is done. To get it now, [join the closed test](https://play.google.com/apps/testing/com.octane.fueltracker); testers can send notes with the [tester feedback form](https://github.com/Avilash2001/octane/issues/new?template=tester_feedback.yml).

## Monorepo layout

- `apps/mobile` — the Octane app: Expo SDK 58 and Expo Router.
- `apps/web` — the landing site at [octane.avilash.org](https://octane.avilash.org): Astro, static, hosted on Vercel.
- `packages/core` — domain types, unit conversions, the Economy Range estimation engine, and the Rate Sheet and fuel-price logic. Pure TypeScript, shared by the app and the site.
- `packages/sync` — the optional Supabase client, sync engine and SQL schema (`packages/sync/supabase/schema.sql`).

Domain terms (Fill-Up, Economy Range, Full Fill, Benchmark City and the rest) are defined in [`GLOSSARY.md`](GLOSSARY.md). Decisions are recorded in [`docs/adr/`](docs/adr/).

## Getting started

```bash
pnpm install
pnpm test
pnpm typecheck
pnpm --filter @octane/mobile start
```

The app runs fully on the phone with no setup. To try the optional sync:

1. Create a Supabase project and run [`packages/sync/supabase/schema.sql`](packages/sync/supabase/schema.sql) in the SQL Editor.
2. Copy `apps/mobile/.env.example` to `apps/mobile/.env` and fill in `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.

## Build it with me

Octane is open source. Pull requests are welcome.

- **Contribute:** start with the [contributor guide](CONTRIBUTING.md) and the [`good first issue` list](https://github.com/Avilash2001/octane/labels/good%20first%20issue).
- **Suggest a feature:** the [feature-request form](https://github.com/Avilash2001/octane/issues/new?template=feature_request.yml).
- **Report a bug:** the [bug-report form](https://github.com/Avilash2001/octane/issues/new?template=bug_report.yml).
- **[Star Octane on GitHub](https://github.com/Avilash2001/octane)**, or **[follow on GitHub](https://github.com/Avilash2001)** to see what I build next.
- **Buy me a coffee:** Octane is free and always will be. If it's saved you a few rupees, you can [buy me a coffee](https://buymeacoffee.com/avilashghop).

## License

[MIT](LICENSE) © 2026 Avilash Ghosh
