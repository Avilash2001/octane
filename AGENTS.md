# Octane

Octane is a local-first React Native (Expo) monorepo for multi-vehicle refueling logs, fuel efficiency & spend telemetry, and regional fuel price insights — with optional Supabase cloud sync.

## Monorepo Layout

- `apps/mobile` — Expo Router React Native app (iOS, Android, Web)
- `apps/web` — Astro landing site for `octane.avilash.org` (static, on Vercel; spec #63). `apps/web/DESIGN.md` and `apps/web/PRODUCT.md` are its design authority; its tests build the site and read the output (`apps/web/test/`)
- `packages/core` — Pure TypeScript domain models, fuel analytics engine, unit conversions, and location fuel-price intelligence
- `packages/sync` — Optional Supabase client, auth session bridge, and local-to-cloud sync engine + SQL migrations

## Commands

- `pnpm install` — Install workspace dependencies
- `pnpm test` — Run unit tests across workspace packages
- `pnpm typecheck` — Run TypeScript checks across workspace packages
- `pnpm --filter @octane/mobile start` — Start Expo dev server
- `pnpm web` — Start the landing site's dev server at `http://localhost:4321`

## Agent skills

### Issue tracker

GitHub Issues (`Avilash2001/octane`) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` and `docs/adr/` at repo root). See `docs/agents/domain.md`.

### Release & Live Setup Handoff

Live Supabase project, EAS build/signing setup, GitHub Pages URLs, and Google Play Console status live in `docs/RELEASE_HANDOFF.md`.

