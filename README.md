# Octane

Sleek, local-first React Native (Expo) monorepo for multi-vehicle refueling logs, elapsed-time efficiency telemetry, and regional fuel price insights — with optional multi-phone Supabase cloud sync.

## Features

- **3-Input Refueling Flow**: Enter **fuel added**, **total cost**, and **odometer reading** — Octane automatically captures the timestamp and calculates elapsed time between every fill-up.
- **Multi-Vehicle Garage**: Track cars, motorcycles, SUVs, and fleet vehicles independently with per-vehicle units (`km/L`, `MPG`, `L`, `gal`, currency) and default fuel grades.
- **Fuel Variant & Location Price Intelligence**: Choose the exact fuel variant (`Regular 87`, `Midgrade 89`, `Premium 91`, `Super 93`, `RON 95/98`, `Diesel`, `E10`, `E85`, `CNG`) and compare your pump price against current regional fuel prices in your location.
- **Zero-Auth Local-First**: Every analytics and tracking feature works immediately on-device via `expo-sqlite` (with web `localStorage` support) with zero signup wall.
- **Optional Multi-Phone Cloud Sync**: Sign up or sign in anytime in the **Cloud** tab to sync your local history across multiple phones via Supabase.

## Monorepo Structure

- `apps/mobile` — Expo SDK 58 + Expo Router app (iOS, Android, Web)
- `packages/core` — Domain types, unit conversions, elapsed-time & fuel analytics engine, and location fuel price resolver
- `packages/sync` — Optional Supabase client, last-write-wins sync engine, and SQL schema (`packages/sync/supabase/schema.sql`)

## Getting Started

```bash
pnpm install
pnpm test
pnpm typecheck
pnpm --filter @octane/mobile start
```

### Optional Cloud Sync Setup

1. Create a Supabase project and run [`packages/sync/supabase/schema.sql`](packages/sync/supabase/schema.sql) in the SQL Editor.
2. Copy `apps/mobile/.env.example` to `apps/mobile/.env` and fill in `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.

## Contributing & Feedback

Octane is open source. Found a bug, have an idea, or tested the app? Open an issue using one of the [issue forms](https://github.com/Avilash2001/octane/issues/new/choose): bug report, feature idea, or tester feedback.

## License

[MIT](LICENSE) © 2026 Avilash Ghosh
