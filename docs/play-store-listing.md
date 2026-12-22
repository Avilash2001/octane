# Google Play Console Submission Pack — Octane

Use this copy-paste sheet for **Octane**'s store listing in [Google Play Console](https://play.google.com/console).

The listing copy below is written from the landing site's copy (spec #63) and the 0.4.0 feature set, so the store, the repo and the site describe the same app. It must claim nothing the released app doesn't do. Keep it inside Play's limits: app name 30 characters, short description 80, full description 4,000. Never add the Buy Me a Coffee link (or any tip link) to the listing or the app: Google Play's Payments policy (spec #47).

## 1. Store Listing Details
- **App name (30 / 30 chars):** `Octane: Fuel & Mileage Tracker`
- **Default language:** `English (India) – en-IN` (or `English (United States)`)
- **App or game:** `App`
- **Free or paid:** `Free`
- **Category:** `Auto & Vehicles`
- **Contact email:** `avilashghosh2001@gmail.com`

### Short Description (76 / 80 chars)
`A private, bloat-free fuel log that learns what your vehicle really returns.`

### Full Description
```text
Every litre, accounted for.

Octane is a private, bloat-free fuel log that learns what your vehicle really returns. Free, open source, and on your phone, not someone's cloud. No account needed. No ads.

Three numbers at the pump
Fuel, cost, odometer. That is a Fill-Up.
• As you type, the Live Readout shows the price per litre, how it compares with your city's price, and the distance since your last fill.
• Pick the fuel grade in one tap. Station, note and date are optional.
• Octane guesses whether you filled the tank: an odd auto-stop amount means full, a round amount means partial. One tap corrects it.
• Note where the fuel gauge sat before you filled, if you like.
• Seal it, and see what that fill taught Octane. Edit any past Fill-Up.

Scan: two photos instead of typing
• Snap the dashboard when you pull in. Octane reads the odometer and the fuel gauge, and picks the vehicle by its odometer.
• Snap the pump when it stops. Octane reads the litres and the amount, and checks them against the pump's price per litre.
• Check what it filled in, then seal it. A half-done Scan waits on your phone while you fuel.
• Works offline, from the camera or from a photo in your gallery.
• Photos are read on your phone, never uploaded, and deleted once the Fill-Up is sealed or discarded.
• Long-press the Octane icon for Scan Fill-Up.

An Economy Range, not a fake exact figure
Octane works out what your vehicle really returns from your recent Fill-Ups, partial fills included. It starts wide, "30–50 km/L · learning", and narrows as you log, to "42 km/L ± 3".
• Fuel Left: what was in the tank after your last fill, how far it lasts, and where Reserve should come.
• Learns how your fuel gauge reads, and how far city and highway riding stray from typical.
• Flags a missed Fill-Up or a mistyped odometer instead of hiding it. Your entries are never rewritten.
• Exact per-fill economy only between two full tanks.
• Spots a lasting fall in economy: a hint to check tyre pressure, the chain or the air filter.
• Fill-Ups you logged before count straight away.

Know what you spend
• Total spent and cost per km for each vehicle, with every Fill-Up in a ledger.
• Monthly spend and your Economy Range over time, on charts you scrub with a finger.
• How often you fill, and your daily fuel burn.
• Each fuel grade's fills, litres and average price.

Honest local fuel prices
• Your pump price against your city's price on every fill, and what you saved or paid over in total.
• Petrol, diesel and CNG prices for 14 cities: Delhi, Mumbai, Bengaluru, Chennai, Hyderabad, Kolkata, Pune, Ahmedabad, Jaipur, Chandigarh, Kochi, Lucknow, Gurugram and Noida, with an India average everywhere else.
• Each price is labelled by its source: "PPAC" (the Ministry of Petroleum's daily table), "Estimated" or "Checked by hand", with the date prices were last checked.
• Pick your city, or let approximate location pick it.

Your garage
• Cars, bikes and scooters, each with its own units (km or miles, litres or gallons) and currency.
• Seven fuel grades: Petrol, XP95 / Speed / Power 95, XP100 / Power 100, Diesel, XtraGreen / Turbojet Diesel, CNG and E20.
• Popular Indian models fill in the tank size and gauge for you.
• Five metallic finishes for your vehicle passes.

Yours, on your phone
• No account needed. Works offline.
• Your vehicles and Fill-Ups stay on your phone unless you choose to sync. An optional Sync Profile keeps your phones in step.
• Approximate location only, and only to find your city. Or pick it yourself.
• Erase Data removes your vehicles and Fill-Ups from this phone and, if you sync, from the cloud, and from your other phones when they next sync.
• Delete your Sync Profile from inside the app.

Free, and open
Octane costs nothing, and it always will. No ads, nothing to unlock. The code is MIT-licensed, so you can check every claim here, or make it your own. Built by one developer, Avilash Ghosh, in Kolkata.
```

---

## 2. Graphic Assets & Links
- **Website (Store settings):** `https://octane.avilash.org`
- **Privacy Policy URL:** `https://octane.avilash.org/privacy`
- **App Icon (512 × 512 PNG):** `docs/store-assets/play-icon-512.png`
- **Feature Graphic (1024 × 500 PNG):** `docs/store-assets/feature-graphic.png`, redone on 2026-12-22 with the Economy Range and the site's line
- **Phone Screenshots (min 2, up to 8):** the eight 1080 × 1920 PNGs in `docs/store-assets/screenshots/`, in display order: `01-overview`, `02-scan`, `03-log-fill-up`, `04-peak-end-verdict`, `05-insights`, `06-garage`, `07-local-prices`, `08-sync-profile`. Taken on 2026-12-22 from the 0.4.0 app on an Android emulator, with the Sample Garage, Kolkata's prices and two drawn test photos that Scan read by itself.

---

## 3. App Content Declarations
- **Ads:** `No, my app does not contain ads`
- **App Access:** `All functionality is available without special access` (no login required to review or use Octane)
- **Content Rating (IARC):** Utility / Automotive tracker with no user-generated public feeds, violence, or restricted content (`Everyone` / `3+`).
- **Target Audience:** `18 and over` (or `13+` — avoid selecting children under 13 to keep Family Policy review simple).
- **News / COVID-19 / Financial / Government:** `No`

---

## 4. Data Safety Form Answers
- **Does your app collect or share any of the required user data types?** `Yes` (optional approximate location for local fuel prices and, if the user creates a Sync Profile, their email, user ID, fuel purchases and notes).
- **Is all of the user data collected by your app encrypted in transit?** `Yes` (HTTPS / TLS to Supabase).
- **Do you provide a way for users to request that their data is deleted?** `Yes` — deletion URL: `https://octane.avilash.org/delete-account`
- **Data types:**
  1. **Location → Approximate location:** `Collected` (Optional), `Not shared`, Purpose: `App functionality` (city-level fuel price comparison).
  2. **Personal info → Email address:** `Collected` (Optional — only if the user creates a Sync Profile), `Not shared`, Purpose: `App functionality`.
  3. **Personal info → User IDs:** `Collected` (Optional, same as above), `Not shared`, Purpose: `App functionality, Account management`.
  4. **Financial info → Purchase history:** `Collected` (Optional, only with sync on), `Not shared`, Purpose: `App functionality`. This is each Fill-Up's cost, fuel and station.
  5. **App activity → Other user-generated content:** `Collected` (Optional, only with sync on), `Not shared`, Purpose: `App functionality`. This is the notes on a Fill-Up.

---

## 5. First Upload & 12-Tester Closed Test
1. Upload `builds/octane-production.aab` in **Testing → Internal testing** (or **Closed testing**).
2. For a **Personal** Play Console account, create a **Closed testing** track and invite **12+ testers** (recommended: 15–18) who opt in and keep the app installed for **14 consecutive days**.
3. Once Play Console marks the 14-day requirement complete, click **Apply for Production**.
4. *(Optional for future automated uploads)* Set up a Google Play service account key via `npx --yes eas-cli@latest credentials -p android`, then run `pnpm mobile:submit:internal`.
