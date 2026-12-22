# Shipping Octane to Google Play (Android)

## 1. One-Time Setup
1. **Google Play Console (\$25 one-time):** Register at https://play.google.com/console and create an app named **Octane** (package: `com.octane.fueltracker`).
2. **Expo EAS Account (Free tier):**
   ```bash
   cd apps/mobile
   npx --yes eas-cli@latest login --browser
   npx --yes eas-cli@latest init
   ```
3. **Add Supabase public env vars to EAS** (so cloud builds include `apps/mobile/.env` values without committing `.env`):
   ```bash
   npx --yes eas-cli@latest env:create --scope project --name EXPO_PUBLIC_SUPABASE_URL --value "https://vytirfithszetpbdkuhx.supabase.co" --visibility plaintext --environment preview --environment production
   npx --yes eas-cli@latest env:create --scope project --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "sb_publishable_NJ_M_46Ps573Zb8SXJyhvg_Kfv5KrG7" --visibility plaintext --environment preview --environment production
   ```
4. **Privacy policy and data deletion URLs** (both pages are on the landing site, `apps/web`):
   - Paste `https://octane.avilash.org/privacy` into Play Console → **App content → Privacy policy**.
   - Paste `https://octane.avilash.org/delete-account` into **App content → Data safety** as the deletion URL.
   - Keep GitHub Pages on (repo → **Settings → Pages → Deploy from a branch → `main` / `/docs`**): it serves the Rate Sheet the app downloads and forwards the old page addresses (ADR 0006).

## 2. Share an Installable `.apk` Today (No Store Review)
```bash
pnpm mobile:apk
```
EAS builds an installable `.apk` and gives you a direct QR/download link to test on any Android phone.

## 3. Build & Submit `.aab` to Google Play Internal / Closed Testing
```bash
pnpm mobile:aab
```
First upload of an `.aab` for a brand-new Play Console app must be uploaded manually once in Play Console (**Testing → Internal testing** or **Closed testing**), or via a Play Console service account key (`npx --yes eas-cli@latest credentials -p android`). Subsequent releases can use:
```bash
pnpm mobile:submit:internal
```

## 4. Personal Account Production Gate
- Run a **Closed Test** with at least **12 opted-in testers continuously for 14 days** (invite 15–18 to be safe), then apply for **Production** access in Play Console.
