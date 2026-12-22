---
# The privacy policy's only source (ADR 0006), shown at /privacy.
title: Privacy Policy
description: What Octane keeps on your phone, what optional sync stores in the cloud, and how to delete your data.
---

**Effective Date:** December 22, 2026

**Octane — Fuel & Mileage Tracker**, published by **Avilash2001**, is a local-first fuel and mileage tracker for Android. This policy covers the app and its website, octane.avilash.org.

## 1. Local-First Data (No Account Required)

Octane works completely locally with zero sign-up required. Your Vehicles, Fill-Ups (fuel added, cost, odometer, fuel variant, timestamps, and optional station name and notes), and analytics stay on your device.

**Scan photos:** when you Scan a pump display or dashboard to fill in a Fill-Up, the photos are read on your phone and deleted, never uploaded. They are never saved to your gallery, stored with your Fill-Ups, or synced, and Octane collects no photos.

## 2. Optional Location Access

If you grant approximate (foreground) location permission, Octane uses it to find your city and show local fuel prices; you can pick your city by hand instead. When you log a Fill-Up, its city and approximate coordinates are saved with it. To turn your approximate location into a city name, Octane asks your phone's own location service, which on most Android phones is Google's and may send the approximate coordinates to Google. Octane itself never sends your city or location anywhere to look up fuel prices: it prices them on your phone from a public price file (see below). We never track background location or sell location data.

## 3. Optional Cloud Sync (Supabase)

If you create a Sync Profile or sign in (Settings → Sync Profile) to sync across your own phones, your email, Vehicles, and Fill-Ups are encrypted in transit and stored in Supabase under Row-Level Security, so only your Sync Profile can access your records.

## 4. Deleting Your Data & Retention

- **Delete Account** (Settings → Danger Zone, while signed in) immediately deletes your Sync Profile (email address, user ID, password, and every session) and every Vehicle and Fill-Up of yours in the cloud, including ones you had deleted one by one. Nothing of yours stays in our database. Data on your phone is erased too unless you untick "Also erase data on this phone"; your other phones are signed out when they next sync or renew their sign-in, and keep the data stored on them.
- **Erase Data** (Settings → Danger Zone) immediately removes every Vehicle and Fill-Up from your phone and, when signed in, from the cloud and from your other phones running Octane 0.3.0 or later when they next sync (a phone keeps what was added or changed on it since its own last sync, and a phone that has never synced keeps everything). Your Sync Profile, the time of the erase, and your Benchmark City and app settings are kept.
- **Deleting a single Vehicle or Fill-Up** hides it, but Octane keeps the deleted record, with its contents, so your other phones learn about the deletion; once you sync, the cloud holds it too. Erase Data or Delete Account removes it.
- **Without the app**, email [avilashghosh2001@gmail.com](mailto:avilashghosh2001@gmail.com?subject=Octane%20Account%20Deletion%20Request) from your Sync Profile's email address with the subject `Octane Account Deletion Request`, asking for full deletion or cloud data only. Requests are carried out within 7 days. If you can't email, open an issue at [github.com/Avilash2001/octane/issues](https://github.com/Avilash2001/octane/issues) without posting your email address.
- Deleted data is never restored. Copies in Supabase's routine backups and service logs, if any, expire on Supabase's own schedule.

Full details and steps: [Account & Data Deletion](/delete-account).

## 5. No Ads or Tracking SDKs

Octane contains no third-party advertising SDKs or cross-app trackers. Supabase provides authentication and the optional sync storage, only when you sign in.

**GitHub Pages (fuel prices):** Octane downloads a public price file from GitHub Pages (`avilash2001.github.io`) every few hours and when you refresh prices. The download sends no personal data: no city, location, account, or Sync Profile. Like any website, GitHub sees the IP address the request comes from.

**This website:** octane.avilash.org sets no cookies and has no analytics. Its home page downloads the same public price file from GitHub Pages, so GitHub sees your IP address, as does Vercel, which hosts the site. The page also saves one note in your browser's storage (`octane-intro-seen`), so that the opening animation plays only once. It never leaves your browser, and clearing the site's data removes it. What you type in the home page's sample Fill-Up stays on the page.

## 6. Contact

For privacy questions, email [avilashghosh2001@gmail.com](mailto:avilashghosh2001@gmail.com) or open an issue at [github.com/Avilash2001/octane/issues](https://github.com/Avilash2001/octane/issues).
