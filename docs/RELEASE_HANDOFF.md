# Octane Release & Infrastructure Handoff

Persistent project memory for continuing work in Claude Code or any future agent session.

---

## 1. Repository, Landing Site & GitHub Pages
- **GitHub Repo:** `https://github.com/Avilash2001/octane` (public, default branch `main`)
- **Redesign status (as of 2026-12-13):** the CRED-inspired Obsidian & NeoPOP redesign (spec #1, tickets #2–#6, all closed) is merged and pushed to `main`, followed by a visual audit pass and new brand assets. `feat/obsidian-neopop-redesign` is fully merged and no longer needed.
- **Issue forms:** `.github/ISSUE_TEMPLATE/` holds bug report, feature idea and tester feedback forms; new issues get the `needs-triage` label.
- **Landing site (`apps/web`, ADR 0006):** `https://octane.avilash.org`, on Vercel. It owns the pages people read:
  - **Privacy Policy URL:** `https://octane.avilash.org/privacy` (`apps/web/src/content/privacy-policy.md`, the policy's only source). Google Play wants it linked inside the app too: that is Settings > About > Privacy policy (`apps/mobile/src/components/settings/about-section.tsx`)
  - **Account & Data Deletion URL:** `https://octane.avilash.org/delete-account` (`apps/web/src/pages/delete-account.astro`)
  - **Email confirmed (Supabase Site URL):** `https://octane.avilash.org/email-confirmed` (`apps/web/src/pages/email-confirmed.astro`)
  - **Hosting (since 2026-12-22, #81):** Vercel project `octane` (Hobby plan), root directory `apps/web`, Astro preset; every push to `main` deploys. The domain is a Cloudflare `CNAME octane` to the address shown in the project's Settings > Domains (each project has its own; not `cname.vercel-dns.com`), set to DNS only.
  - **Registered addresses (#82):** the Supabase Site URL was switched on 2026-12-22. In Play Console the store website is published. The Privacy Policy URL, both Data Safety links (delete account, delete data), the rewritten listing, the eight screenshots and the feature graphic were submitted together and published on 2026-12-22. The Data Safety form in it also adds synced fuel purchases and notes.
- **GitHub Pages:** Enabled on `main` → `/docs` (`https_enforced: true`). It serves the Rate Sheet, which must stay there. The old policy, deletion and email-confirmed pages, and the pages that forwarded from their addresses, are gone (2026-12-22).
- **Agent / Engineering Setup:** Configured in `AGENTS.md`, `GLOSSARY.md`, `docs/adr/0001-local-first-sqlite-and-optional-supabase-sync.md`, and `docs/agents/*.md` (`gh` issues + 5 canonical triage labels on GitHub).

### Daily Rate Sheet workflow (live fuel prices, spec #22, ADR 0003)
- **What it publishes:** the Rate Sheet, `https://avilash2001.github.io/octane/rate-sheet-v1.json` (`docs/rate-sheet-v1.json`). The app downloads it about every 6 hours. `packages/core/src/rate-sheet-v1.json` is the Bundled Rate Sheet and must stay byte-identical to it (a core test checks).
- **Workflow:** `.github/workflows/rate-sheet.yml`, "Rate Sheet". It runs daily at 07:30 UTC (13:00 IST) and on demand (Actions → Rate Sheet → Run workflow, or `gh workflow run rate-sheet.yml --ref main`). Permissions: `contents: write` and `issues: write` only. `main` must stay writable by the workflow token (it is unprotected).
- **Each run** (`packages/core/scripts/update-rate-sheet.ts`, on Node 24 with poppler's `pdftotext`): it loads PPAC's [metro price listing page](https://ppac.gov.in/retail-selling-price-rsp-of-petrol-diesel-and-domestic-lpg/rsp-of-petrol-and-diesel-in-metro-cities-since-16-6-2017), picks the `…DailyPriceMSHSD_Metro_DD.MM.YYYY.pdf` link (its name changes daily), runs `pdftotext -layout`, calls `updateRateSheet` (`packages/core/src/ppac-update.ts`), writes both copies and commits them to `main` as `github-actions[bot]`. A successful run commits every day, even when only `checkedAt` moved: that is the "Prices checked" date in the app, and it stops GitHub disabling the schedule after 60 days without activity. The run's `rate-sheet-run` artifact keeps the `pdftotext` output for 14 days.
- **Dispatch input `listing_url`:** blank means PPAC's real page. Any other URL is read instead, which is how to test the broken path (for example `gh workflow run rate-sheet.yml --ref main -f listing_url=https://ppac.gov.in/`).
- **Fail closed:** if the page, PDF or top row doesn't parse, a metro price is outside ₹60–200/L or moves more than ₹10/L, or the posting date goes backwards, the run writes and commits nothing, and the app keeps its last good sheet. PPAC posts on working days, so a weekend posting date 2–3 days old is normal.
- **Issue: `price-feed-broken`.** On any failure (fail-closed, network, push) the workflow opens one issue labelled `price-feed-broken`, or comments on the one already open, with the reason and the run link. The run also fails, so GitHub emails the owner. Fix the cause (a PPAC format change means updating the link picker in `packages/core/scripts/rate-sheet-workflow.ts` or the parser and its fixtures in `packages/core/src/__tests__/fixtures/`), re-run, and close the issue once a run succeeds.
- **Issue: "Prices moved: check derived cities and CNG"** (label `prices-moved`, assigned to the owner). It opens when PPAC posts a revision, or when any Manual Rate was set more than 60 days ago, unless one is already open. It lists the 14 Benchmark Cities as a checklist. Check prices only through official channels: the IndianOil ONE app or IndianOil's SMS service for a pump in that city, and the city gas company's own site for CNG. Never use a price tracker, and never scrape anything (ADR 0003).
- **Correcting a price (a Manual Rate) by PR:** edit the city's `petrol`, `diesel` or `cng` entry in **both** `docs/rate-sheet-v1.json` and `packages/core/src/rate-sheet-v1.json`. Set `value`, `"kind": "manual"` and `setOn` to the date you checked it, keeping two-space JSON with a final newline. Run `pnpm test`, then merge. The next run carries the correction forward, and a hand-checked petrol or diesel price follows Delhi's change again at the next PPAC revision. Close the "Prices moved" issue when every city is ticked.
- **Pages build:** pushes made with the workflow token start the branch-based Pages build. The workflow's last check waits up to 10 minutes for the Pages URL to serve the new `checkedAt`, and warns if it doesn't. If that warning keeps appearing, add `pages: write` to the workflow's permissions and a step after the commit that runs `gh api -X POST "repos/${GITHUB_REPOSITORY}/pages/builds"`.
- **poppler vs xpdf:** the parser's fixtures were made with xpdf `pdftotext` 4.06 on Windows; the workflow runs poppler. The parser splits on whitespace, so spacing differences don't matter. On the first live run, download the `rate-sheet-run` artifact (`gh run download <run id> -n rate-sheet-run`) and check that the first 10 lines of `ppac.txt` hold the same heading and a one-line top row as `packages/core/src/__tests__/fixtures/ppac-metro-2026-12-10.txt`. If poppler lays them out differently, the run fails closed with `no-top-row`; then replace the fixture with poppler's output and adjust the parser.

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
- **Erase Point (0.3.0):** `packages/sync/supabase/migrations/20261214000000_erase_point.sql` applied on 2026-12-14 with `supabase db query --remote=vytirfithszetpbdkuhx -f ...`. It adds `public.erase_points` (RLS on, 3 policies) and the `erase_data()` RPC, which runs as the caller (not security definer). It's safe to re-run.
- **Fuel estimate fields (spec #32):** `packages/sync/supabase/migrations/20261219000000_fuel_estimate_fields.sql` applied on 2026-12-19 with `supabase db query --remote=vytirfithszetpbdkuhx --yes -f ...` (the CLI needs `--yes` for a production write from an agent run). It adds the nullable `fill_ups.full_fill`, `fill_ups.gauge_reading`, `vehicles.gauge_type` and `vehicles.gauge_bar_count`, with no backfill. It's safe to re-run. Older apps leave these columns out of their upserts, so Postgres keeps their values.
- **Edge Function `delete-account` (0.3.0):** deployed on 2026-12-14 (version 1, `verify_jwt = true`) from `packages/sync` with `supabase functions deploy delete-account --remote=vytirfithszetpbdkuhx --use-api`. No secrets to set; an unauthenticated call returns 401.
- **Deletion requests by email/GitHub** (the no-app route on `https://octane.avilash.org/delete-account`, promised within 7 days): confirm the sender owns the Sync Profile's email, then find the user ID in Authentication → Users.
  - *Full deletion:* delete the user there (cascades to `vehicles`, `fill_ups`, `erase_points`, and ends their sessions), the same as the in-app Delete Account.
  - *Cloud data only:* run in the SQL editor, the same as the `erase_data` RPC, so the user's other phones erase too (the trigger stamps the Erase Point with `now()`; needs the Erase Point migration applied):
    ```sql
    begin;
    delete from public.fill_ups where user_id = '<user-id>';
    delete from public.vehicles where user_id = '<user-id>';
    insert into public.erase_points (user_id) values ('<user-id>')
      on conflict (user_id) do update set erase_point = excluded.erase_point;
    commit;
    ```
  - Reply to the requester when done. Keep the page (`apps/web/src/pages/delete-account.astro`) and the policy (`apps/web/src/content/privacy-policy.md`) in step if what either action deletes changes.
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
- **Workarounds in `pnpm-workspace.yaml`:**
  - `minimumReleaseAgeExclude: ["node-releases"]` prevents `ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION` during EAS `pnpm install --frozen-lockfile`.
  - `overrides` (`react-dom: 19.3.0`) lives here, not in the root `package.json` `"pnpm"` field, which EAS's pnpm no longer reads (it failed with `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH`). The root `package.json` pins `packageManager: pnpm@10.23.0`.
- **Android Signing:** Cloud-managed Android keystore generated on Expo (`Build Credentials zTppZ4PPyZ`).
- **Completed Builds:**
  - Preview `.apk` (`versionCode: 1`, from `da7494c`): `ced9501e-4f1a-423a-a407-56cc83cfb1fd` → `builds/octane-preview.apk` (gitignored)
  - Production `.aab` 0.1.0 (`versionCode: 3`, from `da7494c`): `5faffd5a-fa44-461c-97df-c886f495a718` → `builds/octane-production.aab` (gitignored)
  - Production `.aab` 0.2.0 (`versionCode: 4`): failed in Install dependencies (the pnpm overrides mismatch above).
  - Production `.aab` 0.2.0 (`versionCode: 5`, from `00c781a`): build `3ab6a86a`, the redesign with new brand assets.
  - Production `.aab` 0.2.1 (`versionCode: 6`, from `e7c93e8`): redesign plus coarse-only location. `ACCESS_FINE_LOCATION` is listed in `android.blockedPermissions` because the expo-location plugin adds it otherwise.
  - Production `.aab` 0.3.0 (`versionCode: 7`): cancelled, superseded by 8.
  - Production `.aab` 0.3.0 (`versionCode: 8`, build `96b6c44c`): splash handoff, Location Primer, Erase Data, Account Deletion, OTA and Play in-app updates (spec #7).
  - OTA to 0.3.0 on `production` (2026-12-19, from `468f83f`): update group `9d1caf48-73c9-4d82-89cf-b922ad3bb520`, runtime `0279cc2a…`. Live benchmark prices from the daily PPAC Rate Sheet (spec #22).
  - OTA to 0.3.0 on `production` (2026-12-19, from `bae05cf`): update group `bbed2564-5c0a-4816-b601-9be42e7899e3`, runtime `0279cc2a…`. The fuel-level estimation engine (spec #32): Economy Range, the Tank full toggle and gauge row, Fuel Left, Gauge Curve, Conflict hints and Drift. `fingerprint:compare` matched the 0.3.0 build first.
  - OTA to 0.3.0 on `production` (2026-12-19, from `470743c`): update group `a365fe63-264c-495b-9382-edd670e1a7ce`, runtime `0279cc2a…`. Settings gear in the tab header and the About section in Settings (#48, #49). Published from a detached checkout of `470743c`, the last commit before Scan's native modules; `fingerprint:compare` matched the 0.3.0 build first. From now on `main` has a new fingerprint, so 0.3.x OTAs must come from a branch cut at or before `470743c`.
  - Production `.aab` 0.4.0 (`versionCode: 9`, from `0f5f6a6`): build `0389a65b-0f0a-4537-acd5-a89e9625bb2e`. Scan (spec #47).
  - Production `.aab` 0.4.0 (`versionCode: 10`, from `16de006`): build `d17b3dea-7c87-4849-b3a6-08e9c0031968`. Fixes a crash in 9: tapping a Scan photo slot closed the app, because R8 stripped ML Kit internals and `TextRecognition.getClient()` threw. Keep rules for ML Kit, Firebase components, Nitro and VisionCamera are now in `extraProguardRules`. Also fixes the slot title overlapping the gallery button at Samsung's default text size, and the torch failing on cameras without a flash.
  - OTA to 0.4.0 on `production` (2026-12-22, from `8ab74e8`): update group `9904b1c4-cd36-446d-8c58-8c75f2f2a616`, runtime `f465c236…`, which only versionCode 10 has. Seal Fill-Up and Save Vehicle no longer open off-screen on Android, forms stay above the keyboard, and Settings > About links the privacy policy.
  - OTA to 0.4.0 on `production` (2026-12-22, from `4d86f05`): update group `ef98d7e4-1678-4b27-9a58-6e2f4435d585`, runtime `f465c236…`, versionCode 10 only. A Fuel Economy just under 10 reads "10", not "10.0", and a "±" just under 1 reads "1" (#102). `fingerprint:compare` matched build `d17b3dea` first.
- **Check a release-mode build before shipping native modules.** Jest and the web preview never run R8. Build a preview APK (`eas build -p android --profile preview`, which minifies like production), install it on the `Pixel_9_Pro_XL_API_35` emulator, open the feature and read `adb logcat` for `ReactNativeJS` errors. To match a Galaxy S24, set `adb shell wm size 1080x2340`, `wm density 450` and `settings put system font_scale 1.1`. JS-only follow-ups can reach that APK as an `eas update --channel preview`.
- **Manual upload:** no Play service-account key is configured, so `.aab` files are downloaded from EAS and uploaded in Play Console by hand.
- **0.4.0 (Scan, spec #47) drops Android 7.x:** `expo-build-properties` sets `android.minSdkVersion: 26` (Android 8.0) in `apps/mobile/app.json`, up from Expo SDK 58's default of 24. `react-native-vision-camera-ocr-plus` needs API 26: its native code uses `AHardwareBuffer`, which arrived in API 26, and its own default minSdk is 26. Keep it at 26. Play stops offering 0.4.0 to Android 7.0/7.1 phones; any still on 0.3.0 stay there. It's a native change, so it ships only in the 0.4.0 store build, never by OTA.

### EAS Update (over-the-air, from 0.3.0)
- **Config:** `expo-updates` with `runtimeVersion: { policy: "fingerprint" }` and `updates.url` `https://u.expo.dev/265d9049-d62b-48ab-86e9-e6e57a7e59e3` in `apps/mobile/app.json`. `updates.checkAutomatically` is `NEVER`: the app checks once per cold launch after the store hydrates, and from Settings → Check for update (`apps/mobile/src/services/updater.ts`). A downloaded update applies when the user taps the "Update ready · Restart" pill, or on the next cold launch.
- **Channels:** each EAS build profile builds into its own channel (`eas.json`): `development`, `preview`, `production`. Only builds from 0.3.0 on have `expo-updates`, so OTA updates never reach 0.2.x.
- **Runtime safety:** the `fingerprint` runtime version hashes the native project. An update only reaches builds with the same fingerprint, so any native change (a new native package, an `app.json` native field, an SDK bump) needs a new store build instead of an OTA update. Before publishing, run `npx eas-cli@latest fingerprint:compare --build-id <build id>` in `apps/mobile` against the installed build and expect "matches". The 0.3.0 build (versionCode 8, `96b6c44c-f08c-4e47-bdd2-1e2efdff7a9f`) has runtime version `0279cc2a9b9b99d83ea25e05a05b8f0d7bfbb20b`.
- **Line endings:** the fingerprint hashes `apps/mobile/.gitignore` byte for byte, and EAS builds it with LF. On Windows with `core.autocrlf=true`, a CRLF copy gives another runtime version (`18837936…` instead of `0279cc2a…`), and an update published from that copy never reaches the build. `.gitattributes` pins that file to LF, but a checkout made before that rule keeps its CRLF copy until you check the file out again: `Remove-Item apps/mobile/.gitignore; git checkout -- apps/mobile/.gitignore`.
- **One-time setup:** the `production` channel and branch were created by the 0.3.0 build on 2026-12-14; `preview` is created by the first preview build. The first `eas build` with a `channel` creates that channel and its branch on EAS. If a channel is missing when publishing, create it with `eas channel:create production` (and `preview`).
- **Publishing a fix** (from `apps/mobile`; `--environment` pulls the `EXPO_PUBLIC_SUPABASE_*` variables from EAS, which are not in the repo):
  - Testers on the Play closed test: `npx eas-cli@latest update --channel production --environment production --platform android --message "<what changed>"`
  - Internal APKs: `npx eas-cli@latest update --channel preview --environment preview --platform android --message "<what changed>"`
  - Then add the update to the top of the site's shipped log, `apps/web/src/content/shipped.ts`, and to its test. Every release and over-the-air update has an entry there.
  - Roll back a bad update with `npx eas-cli@latest update:republish` (an earlier group) or `npx eas-cli@latest update:roll-back-to-embedded`.
- **Free plan:** 1,000 update MAUs, plenty for the closed test.

### Google Play In-App Updates (Android, from 0.3.0)
- **How it works:** `expo-in-app-updates` (flexible flow) is the second source in `apps/mobile/src/services/updater.ts`. Each check asks EAS Update first and only asks Play when there is no compatible OTA update. When Play has a newer `versionCode`, Play shows its own "Update available" prompt. Once the user accepts, the build downloads in the background and the app shows the same "Update ready · Restart" pill. Tapping it calls Play's complete-update, which installs the build and restarts the app. If the user closes the pill, the downloaded build waits with Play and the pill comes back on the next cold launch. If the user says no to Play's prompt, Settings reports nothing and the next launch asks again. iOS gets OTA only.
- **Patched package:** `expo-in-app-updates@0.13.0` is patched through `patchedDependencies` in `pnpm-workspace.yaml` (`patches/expo-in-app-updates@0.13.0.patch`). The patch stops it installing a finished download straight away, adds `completeUpdate()` and the `downloaded`/`downloading` flags, and sends an `updateFailed` event instead of opening the Play Store. The version is pinned exactly; to upgrade, re-create the patch with `pnpm patch expo-in-app-updates@<version>`.
- **Testing it** (Play only answers builds it installed, for an account that owns the app; a sideloaded APK or `eas build --profile preview` build always hears "no update" from Play):
  1. On the phone, turn on **Internal app sharing** in the Play Store app (Settings → About → tap Play Store version 7 times, then Settings → General → Developer options). Use a Google account that is a tester or uploader of the app.
  2. Upload a 0.3.0 production `.aab` to **Internal app sharing** in Play Console and install it from its link.
  3. Build a second `.aab` with a higher `versionCode` (`autoIncrement` already does this) and upload it to Internal app sharing too.
  4. Open the second build's link on the phone, but don't tap Update on the store page. Open Octane instead: within a few seconds of the launch Play's prompt appears. Accept it, wait for the download, then check the pill shows and that tapping it installs and restarts into the new build.
  5. Repeat with a third upload to check that closing the pill brings it back on the next cold launch, and that saying no to Play's prompt leaves Settings on "Check for update".

---

## 4. Google Play Console Status (`com.octane.fueltracker`)
- **Play Console IDs:** Developer `6608665895264393942` / App `4974908111655915914`
- **Listing Copy & Assets:**
  - Copy-paste sheet: `docs/play-store-listing.md`
  - 512×512 Store Icon: `docs/store-assets/play-icon-512.png` (champagne mark, matches the app icon in `apps/mobile/assets/`)
  - 1024×500 Feature Graphic: `docs/store-assets/feature-graphic.png`
  - Phone screenshots (1080×1920, display order): `docs/store-assets/screenshots/01-overview.png` … `08-sync-profile.png`, retaken from 0.4.0 on 2026-12-22
- **Completed Console Steps (as of 2026-12-02):**
  - App created (`Octane: Fuel & Mileage Tracker`, `com.octane.fueltracker`)
  - Privacy Policy URL, Sign-in details (demo account), Ads (`No`), Advertising ID (`No`), Content Rating, Target Audience, Data Safety (`Approximate location`, `Email address`, `User IDs` and, since 2026-12-22, `Purchase history` and `Other user-generated content`; delete-account URL), Store Settings (`Auto & vehicles`, tags, contact email), and Default Store Listing completed.
  - Closed Testing (`Closed testing - Alpha`): Release `3 (0.1.0)` uploaded & sent for review; Google Group **Octane India Testers** created and linked on the **Testers** tab.
- **Status as of 2026-12-22:** the 0.4.0 listing text, eight screenshots, feature graphic, privacy policy URL and Data Safety form are published. Nothing is in review.
- **Status as of 2026-12-19:** release `9 (0.4.0)` (Scan, spec #47; full rollout) was **sent for review on Closed testing - Alpha on 2026-12-19**, replacing `8 (0.3.0)`, and approved the same day. Tested on a Galaxy S24 Ultra, it crashed when a Scan photo slot was tapped. Release `10 (0.4.0)` with the fix (full rollout) was **sent for review on 2026-12-19, approved, and checked on the Galaxy S24 Ultra**: Scan works. Play warned about two expected changes: 1,343 devices are dropped (Android 7.x, minSdk 26), and the download is bigger (bundled ML Kit). The release notes are in en-US.
- **Status as of 2026-12-14:**
  - **Closed testing - Alpha:** release `8 (0.3.0)` (full rollout) was **sent for review on 2026-12-14**; it replaces `6 (0.2.1)`, which stays live to testers until 0.3.0 is approved. Earlier: release `6 (0.2.1)` was **approved and live to testers**. The listing update (new champagne icon, feature graphic, six screenshots; old screenshots removed) is approved and shows on the public store page. Nothing is in review.
  - **Track countries:** India only (deliberate). The bundle needs Android 7.0+ (API 24).
  - **Location permissions declaration:** cleared. 0.2.1 requests only approximate (coarse) location, and App content shows "You're all caught up".
  - **Testers:** 2 of the 12 required testers are opted in per the Play dashboard (2026-12-14). That count lags behind reality. Joining the group is not enough: each tester must also accept the opt-in link at `https://play.google.com/apps/testing/com.octane.fueltracker` with the same Google account as their Play Store.
- **Remaining Steps to Publish to Production:**
  1. Recruit **18–20 testers** (to stay above 12 after dropouts) who stay opted in for **14 consecutive days**. A tester who leaves and rejoins restarts their own 14 days. India-based channels work best because the track is India only: friends via WhatsApp, r/developersIndia, and the monthly threads in r/CarsIndia and r/IndianBikes.
  2. Collect tester feedback (GitHub issue forms) and ship at least one fix build during the test. Google's production application asks how testers were recruited, what feedback came in and what changed.
  3. Once 12+ testers have been opted in for 14 days, click **Apply for production** in Play Console, then create and roll out a production release.

---

## 5. Product & Architecture Notes
- **India-First Localization:** Fuel grades (`petrol_normal`, `petrol_xp95`, `petrol_xp100`, `diesel_normal`, `diesel_premium`, `cng`, `e20`), `INR` (`₹`, `en-IN`), metric `km`/`L` defaults, and 14 Indian city fuel rates in `packages/core/src/fuel-prices.ts`.
- **Storage Split:** `apps/mobile/src/services/storage.ts` uses `expo-sqlite` on iOS/Android, while `storage.web.ts` uses `localStorage` so Metro web bundling avoids `wa-sqlite.wasm`.
- **Commands:**
  - `pnpm test` — unit tests in `@octane/core` and `@octane/sync`, plus `@octane/mobile` view-model tests (`node --test`) and screen tests (`jest-expo`)
  - `pnpm --filter @octane/mobile lint` — mobile ESLint
  - `pnpm typecheck` — workspace TypeScript checks
  - `pnpm mobile:apk` / `pnpm mobile:aab` — EAS Android builds
