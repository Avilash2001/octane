# Product

<!-- impeccable:product-schema 1 -->

<!-- Drawn from spec #63 (the owner's design interview) and GLOSSARY.md on 19 Dec 2026, then confirmed by the owner. Brought in line with the spec's later updates the same day: no WebGL (the Vehicle Pass stays CSS), and Scan shipped in 0.4.0. -->

## Platform

web

## Stack

Astro, static output, in the pnpm workspace at `apps/web`, hosted on Vercel at `octane.avilash.org` (spec #63). Motion: GSAP with ScrollTrigger and SplitText, Lenis, CSS View Transitions. No WebGL: the metallic Vehicle Pass is CSS.

## Users

- **Indian drivers and riders** on mid-range to high-end Android phones on 5G, the audience CRED targets. They hear about Octane or find it on Google Play and want to know what it is, why it exists and who made it before installing.
- **Sceptical, privacy-minded visitors** who will check claims: they follow links to the code and to the GitHub issue behind each feature.
- **Would-be contributors** on GitHub, looking for where to start.
- **Award juries** judging on desktop at 1440–1920px.

## Product Purpose

Octane is a private, bloat-free fuel log. A Fill-Up is three numbers at the pump (fuel, cost, odometer). From them Octane learns what the vehicle really returns (the Economy Range), what the owner really spends, and how fuel choices affect them. Everything stays on the phone unless the owner turns on the optional Sync Profile. It is free forever and open source under MIT, built by one developer, Avilash Ghosh, in Kolkata, for himself first.

The landing site succeeds when a visitor understands Octane in one breath, trusts it because every claim is checkable, and installs it (or joins the closed test before production).

## Positioning

- An **Economy Range that admits what it does not know yet** ("30–50 km/L · learning" narrowing to "42 km/L ± 3"), instead of a fake exact figure. It works with partial fills.
- **Honest local prices**: the pump price compared with a Local Benchmark Price from a daily PPAC Rate Sheet, each labelled by source ("PPAC", "Estimated", "Checked by hand") and date.
- **No account, no cloud by default, no charge, no ads**, and the code is open, so every claim can be checked.
- India-first: ₹, km/L, Indian Fuel Variants (Petrol, XP95, XP100, Diesel, CNG, E20), 14 Benchmark Cities.

## Operating Context

- Logging happens standing at a fuel pump, phone in one hand, in daylight or under pump canopy lights.
- The app is dark-only (Obsidian & Warm Champagne). The site is dark-only too, including legal pages.
- The site also hosts the privacy policy, Account Deletion and email-confirmed pages (ADR 0006). The Rate Sheet stays on GitHub Pages.

## Capabilities and Constraints

- Shipped in 0.3.0 and its over-the-air updates: the Fill-Up with Live Readout and Peak-End verdict, the Economy Range engine (Fuel Left, Gauge Curve, Riding Variation, Conflicts, Drift), the Collector Vault Garage with five metallic finishes, Insights with scrubber charts, the daily Rate Sheet, Erase Data, Account Deletion, optional sync, OTA and Play in-app updates, the Settings gear on every tab and the About section.
- **New in 0.4.0 (19 Dec 2026):** Scan. A Dashboard Photo and a Pump Photo fill the Fill-Up; it works offline, asks for the camera only on first tap, and photos are never kept. Android 8.0 or later.
- **Building now:** making Scan sharper (a set of real photos and a 90% accuracy bar), and Google Play production once the 14-day closed test is done.
- **Later, undated:** export and backup, automatic background sync, more cities and closer-to-home prices, comparing economy by fuel grade.
- Not on Google Play production yet. The site launches with "Coming to Google Play" and "Join the closed test"; one setting flips it to "Get it on Google Play".
- No cookies, no analytics, no third-party scripts. The only third-party runtime request is the Rate Sheet from GitHub Pages.
- No iOS anywhere. No Hindi (the typefaces have no Devanagari).
- Terms follow `GLOSSARY.md` (Fill-Up, Economy Range, Full Fill, Fuel Left, Conflict, Drift, Benchmark City, Rate Sheet, Vehicle Pass, Collector Vault).

## Brand Commitments

- Name: **Octane**, secondary line "Fuel & Mileage Tracker". Headline: "Every litre, accounted for."
- The app's palette, metallic finishes, Fuel Variant tones and three typefaces (Playfair Display, Plus Jakarta Sans, JetBrains Mono), used the way the app uses them.
- The Octane mark (gilded octagon, gauge sweep, fuel drop) from `apps/mobile/src/components/octane-logo.tsx`.
- The NeoPOP tactile button press.
- The owner's signed letter, final copy in spec #63.
- Voice: short, declarative, precise. Privacy claims are exact ("stays on your phone unless you choose to sync").

## Evidence on Hand

- Real app UI to rebuild in HTML (not screenshots): Vehicle Pass, Live Readout, Peak-End verdict, Economy Range band, Fill-Up ledger rows, scrubber chart.
- Store screenshots in `docs/store-assets/screenshots/` (social preview only).
- Every feature and release, and everything being built now, links to a real GitHub issue. The four "Later" ideas have none yet, and carry no dates.
- The owner's portrait beside the signed letter: their own photo, cropped and colour-corrected, with a plain dark background in place of the wall (#83).
- **Absent, never to be fabricated:** testimonials, logo strips, star, follower or download counts, invented stats.

## Product Principles

1. Every claim on the page is true and checkable.
2. Show the product doing its job, not a mood about it.
3. Premium through restraint: nothing extra.
4. The numbers are honest about uncertainty.
5. Motion is purposeful, and every effect has a designed calm version.

## Accessibility & Inclusion

Lighthouse accessibility 100. Fully usable by keyboard and screen reader, every live demo operable without a pointer, text alternatives for the phone screens and charts. A designed reduced-motion state for every effect. Content readable with JavaScript off.
