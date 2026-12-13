# Octane Release & Infrastructure Handoff

Persistent project memory for continuing work in Claude Code or any future agent session.

---

## 1. Repository & GitHub Pages
- **GitHub Repo:** `https://github.com/Avilash2001/octane` (public, default branch `main`)
- **Active Feature Branch (as of 2026-12-13):** `feat/obsidian-neopop-redesign` (has uncommitted UI redesign work in `apps/mobile/`).
- **GitHub Pages:** Enabled on `main` → `/docs` (`https_enforced: true`).
  - **Privacy Policy URL:** `https://avilash2001.github.io/octane/` (`docs/index.html`, `docs/privacy-policy.md`)
  - **Account & Data Deletion URL:** `https://avilash2001.github.io/octane/delete-account.html` (`docs/delete-account.html`)
- **Agent / Engineering Setup:** Configured in `AGENTS.md`, `GLOSSARY.md`, `docs/adr/0001-local-first-sqlite-and-optional-supabase-sync.md`, and `docs/agents/*.md` (`gh` issues + 5 canonical triage labels on GitHub).

---

## 2. Live Supabase Project (Cloud Sync)
- **Organization:** `Avilash2001's Org` (`xruppprdupqseynhrpma`)
- **Project Name / Ref:** `octane` / `vytirfithszetpbdkuhx`
- **Region:** `ap-south-1` (Mumbai, India)
- **API URL:** `https://vytirfithszetpbdkuhx.supabase.co`
- **Client Env File:** `apps/mobile/.env` (gitignored, populated with `EXPO_PUBLIC_SUPABASE_URL` and publishable `EXPO_PUBLIC_SUPABASE_ANON_KEY`).
- **Database Schema & RLS:** Migration `init_octane_schema` applied (source: `packages/sync/supabase/schema.sql`):
  - `public.vehicles` and `public.fill_ups` with `rowsecurity = true`
  - Granular `SELECT` / `INSERT` / `UPDATE` / `DELETE` policies scoped `TO authenticated` using `(select auth.uid()) = user_id`
  - Indexes: `vehicles_user_updated_idx`, `fill_ups_user_updated_idx`, `fill_ups_vehicle_odometer_idx`
- **Play Console Review Demo Account:**
  - User ID: `e1ef0071-63a3-4d18-9d9e-87cdf8982a30`
  - Email: `avilashghosh2001+playreview@gmail.com` (email-confirmed in `auth.users`; password entered in Play Console Sign-in details—do not commit passwords into this public repo).

---

## 3. Expo & EAS Build (`@avixion/octane`)
- **Expo Account:** `avixion` (`avilashghosh2001@gmail.com`)
- **EAS Project ID:** `265d9049-d62b-48ab-86e9-e6e57a7e59e3` (`https://expo.dev/accounts/avixion/projects/octane`)
- **Android Package Name:** `com.octane.fueltracker`
- **EAS Config:** `apps/mobile/eas.json`
  - `preview`: internal `.apk`
  - `production`: Play Store `.aab` (`autoIncrement: true`, `appVersionSource: "remote"`)
  - `submit.internal` / `submit.production`: Android Play Store tracks
- **EAS Environment Variables:** `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are set on `@avixion/octane` for both `preview` and `production` environments.
- **EAS Build Exclusions:** `apps/mobile/.easignore` excludes `.env`, `.env.*`, keystores, and service-account JSONs.
- **Workaround in `pnpm-workspace.yaml`:** `minimumReleaseAgeExclude: ["node-releases"]` prevents `ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION` during EAS `pnpm install --frozen-lockfile`.
- **Android Signing:** Cloud-managed Android keystore generated on Expo (`Build Credentials zTppZ4PPyZ`).
- **Completed Builds (from `main` commit `da7494c`):**
  - Preview `.apk` (`versionCode: 1`): `ced9501e-4f1a-423a-a407-56cc83cfb1fd` → saved locally in `builds/octane-preview.apk` (gitignored)
  - Production `.aab` (`versionCode: 3`): `5faffd5a-fa44-461c-97df-c886f495a718` → saved locally in `builds/octane-production.aab` (gitignored)

---

## 4. Google Play Console Status (`com.octane.fueltracker`)
- **Play Console IDs:** Developer `6608665895264393942` / App `4974908111655915914`
- **Listing Copy & Assets:**
  - Copy-paste sheet: `docs/play-store-listing.md`
  - 512×512 Store Icon: `docs/store-assets/play-icon-512.png`
  - 1024×500 Feature Graphic: `docs/store-assets/feature-graphic.png`
- **Completed Console Steps (as of 2026-12-02):**
  - App created (`Octane: Fuel & Mileage Tracker`, `com.octane.fueltracker`)
  - Privacy Policy URL, Sign-in details (demo account), Ads (`No`), Advertising ID (`No`), Content Rating, Target Audience, Data Safety (`Approximate location`, `Email address`, `User IDs`, delete-account URL), Store Settings (`Auto & vehicles`, tags, contact email), and Default Store Listing completed.
  - Closed Testing (`Closed testing - Alpha`): Release `3 (0.1.0)` uploaded & sent for review; Google Group **Octane India Testers** created and linked on the **Testers** tab.
- **Remaining Steps to Publish to Production:**
  1. Ensure **Octane India Testers** Google Group allows **Anyone on the web** to join, confirm any pending testers accepted, and confirm the **Testers** tab + feedback contact are saved in Play Console.
  2. Share the Google Group link + Play Store closed-testing opt-in link so **12+ real Android users stay opted in for 14 consecutive days**.
  3. After finishing and merging UI/feature changes from `feat/obsidian-neopop-redesign` to `main`, build a fresh `.aab` with `pnpm mobile:aab` and upload it (or configure a Google Play service-account key via `npx --yes eas-cli@latest credentials -p android` and run `pnpm mobile:submit:internal`).
  4. Once the 14-day closed test finishes, click **Apply for production** in Play Console.

---

## 5. Product & Architecture Notes
- **India-First Localization:** Fuel grades (`petrol_normal`, `petrol_xp95`, `petrol_xp100`, `diesel_normal`, `diesel_premium`, `cng`, `e20`), `INR` (`₹`, `en-IN`), metric `km`/`L` defaults, and 14 Indian city fuel rates in `packages/core/src/fuel-prices.ts`.
- **Storage Split:** `apps/mobile/src/services/storage.ts` uses `expo-sqlite` on iOS/Android, while `storage.web.ts` uses `localStorage` so Metro web bundling avoids `wa-sqlite.wasm`.
- **Commands:**
  - `pnpm test` — unit tests in `@octane/core` and `@octane/sync` (plus any mobile tests added on feature branches)
  - `pnpm typecheck` — workspace TypeScript checks
  - `pnpm mobile:apk` / `pnpm mobile:aab` — EAS Android builds
