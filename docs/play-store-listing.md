# Google Play Console Submission Pack — Octane

Use this copy-paste sheet when creating **Octane** in [Google Play Console](https://play.google.com/console).

## 1. Store Listing Details
- **App name:** `Octane — Fuel & Mileage Tracker`
- **Default language:** `English (India) – en-IN` (or `English (United States)`)
- **App or game:** `App`
- **Free or paid:** `Free`
- **Category:** `Auto & Vehicles`
- **Contact email:** `avilashghosh2001@gmail.com`

### Short Description (78 / 80 chars)
`Track fuel fill-ups, mileage (km/L), spend, and Indian city pump prices.`

### Full Description
```text
Octane is a sleek, local-first fuel & mileage tracker built for cars, motorcycles, and multi-vehicle garages—with zero sign-up required.

LOG A FILL-UP IN SECONDS
Enter just 3 numbers at the pump:
• Fuel added (Litres / Gallons)
• Total cost (₹ / local currency)
• Odometer reading

Octane automatically records the timestamp and computes elapsed time between fill-ups, distance driven, real fuel economy (km/L, L/100km, or MPG), cost per km, and daily fuel burn.

SCAN: SNAP TWO PHOTOS INSTEAD OF TYPING
• Snap your dashboard on arrival: Octane reads the odometer and the fuel gauge.
• Snap the pump when it stops: Octane reads the litres and the amount, and cross-checks them against the price per litre.
• Check anything flagged, then Seal. Photos are read on your phone, never uploaded, and deleted once the fill-up is logged.
• Works offline, even from a photo in your gallery.

BUILT FOR INDIA & GLOBAL DRIVERS
• Track authentic Indian fuel grades: Petrol (Normal), XP95 / Speed / Power 95, XP100 / Power 100, Diesel, XtraGreen / Turbojet Diesel, CNG, and E20.
• Compare your pump rate against city-level Indian benchmarks (Delhi, Mumbai, Bengaluru, Chennai, Hyderabad, Kolkata, Pune, Ahmedabad, Jaipur, Chandigarh, Kochi, Lucknow, Gurugram, Noida) using optional GPS detection or manual city selection.

MULTI-VEHICLE GARAGE & INSIGHTS
• Add multiple cars, bikes, or SUVs with separate units, fuel grades, and color tags.
• Inspect interactive fuel economy curves, monthly spend charts, fill-up cadence alerts, and savings vs. local average pump prices.

PRIVATE BY DEFAULT, OPTIONAL CLOUD SYNC
• All tracking and analytics work 100% offline on your phone with no login required.
• Want to sync across multiple phones? Optionally sign in on the Cloud tab to sync securely via Supabase.
```

---

## 2. Graphic Assets & Links
- **Privacy Policy URL:** `https://avilash2001.github.io/octane/`
- **App Icon (512 × 512 PNG):** `docs/store-assets/play-icon-512.png`
- **Feature Graphic (1024 × 500 PNG):** `docs/store-assets/feature-graphic.png`
- **Phone Screenshots (min 2, up to 8):** Capture 2–4 screenshots from `builds/octane-preview.apk` installed on your Android phone (Overview dashboard, Log Refueling sheet, Insights charts & Indian Pump Radar, Garage).

---

## 3. App Content Declarations
- **Ads:** `No, my app does not contain ads`
- **App Access:** `All functionality is available without special access` (no login required to review or use Octane)
- **Content Rating (IARC):** Utility / Automotive tracker with no user-generated public feeds, violence, or restricted content (`Everyone` / `3+`).
- **Target Audience:** `18 and over` (or `13+` — avoid selecting children under 13 to keep Family Policy review simple).
- **News / COVID-19 / Financial / Government:** `No`

---

## 4. Data Safety Form Answers
- **Does your app collect or share any of the required user data types?** `Yes` (optional email if user enables Cloud Sync, and optional approximate location for local fuel price lookup).
- **Is all of the user data collected by your app encrypted in transit?** `Yes` (HTTPS / TLS to Supabase).
- **Do you provide a way for users to request that their data is deleted?** `Yes` — deletion URL: `https://avilash2001.github.io/octane/delete-account.html`
- **Data types:**
  1. **Location → Approximate location:** `Collected` (Optional), `Not shared`, Purpose: `App functionality` (city-level fuel price comparison).
  2. **Personal info → Email address:** `Collected` (Optional — only if user creates a Cloud Sync account), `Not shared`, Purpose: `App functionality, Account management`.

---

## 5. First Upload & 12-Tester Closed Test
1. Upload `builds/octane-production.aab` in **Testing → Internal testing** (or **Closed testing**).
2. For a **Personal** Play Console account, create a **Closed testing** track and invite **12+ testers** (recommended: 15–18) who opt in and keep the app installed for **14 consecutive days**.
3. Once Play Console marks the 14-day requirement complete, click **Apply for Production**.
4. *(Optional for future automated uploads)* Set up a Google Play service account key via `npx --yes eas-cli@latest credentials -p android`, then run `pnpm mobile:submit:internal`.
