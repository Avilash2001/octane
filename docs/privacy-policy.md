# Octane Privacy Policy

**Effective Date:** December 19, 2026

Octane — Fuel & Mileage Tracker ("Octane", "we", "our", or "the app"), published by Avilash2001, is a local-first fuel and mileage tracker for Android, iOS, and Web.

## 1. Local-First Data (No Account Required)
- You can use all core features of Octane without creating an account or signing in.
- Vehicles, Fill-Ups (fuel added, cost, odometer, fuel variant, timestamps, and optional station name and notes), and analytics are stored locally on your device using SQLite (or browser `localStorage` on Web).
- **Scan photos:** when you Scan a pump display or dashboard to fill in a Fill-Up, the photos are read on your phone and deleted, never uploaded. They are never saved to your gallery, stored with your Fill-Ups, or synced, and Octane collects no photos.

## 2. Approximate Location (Optional)
- If you grant approximate (foreground) location permission, Octane uses it to find your city and show local fuel prices. You can pick your city by hand instead.
- When you log a Fill-Up, its city and approximate coordinates are saved with it.
- Your city and location are never sent anywhere to look up fuel prices: Octane prices them on your phone from a public price file (see Third-Party Services).
- We do not track background location or sell location history.

## 3. Optional Cloud Sync (Supabase)
- If you create a Sync Profile or sign in (Settings → Sync Profile), your email address, Vehicles, and Fill-Ups are encrypted in transit and stored in Supabase so you can sync across your own devices.
- Data is isolated per Sync Profile via Postgres Row-Level Security (`auth.uid() = user_id`).

## 4. Deleting Your Data and Retention
Full details: https://avilash2001.github.io/octane/delete-account.html
- **Delete Account** (Settings → Danger Zone, while signed in) immediately deletes your Sync Profile (email address, user ID, password, and every session) and every Vehicle and Fill-Up of yours in the cloud, including ones you had deleted one by one. Nothing of yours stays in our database. Data on your phone is erased too unless you untick "Also erase data on this phone"; your other phones are signed out when they next sync or renew their sign-in, and keep the data stored on them.
- **Erase Data** (Settings → Danger Zone) immediately removes every Vehicle and Fill-Up from your phone and, when signed in, from the cloud and from your other phones running Octane 0.3.0 or later when they next sync (a phone keeps what was added or changed on it since its own last sync, and a phone that has never synced keeps everything). Your Sync Profile, the time of the erase, and your Benchmark City and app settings are kept.
- **Deleting a single Vehicle or Fill-Up** hides it, but Octane keeps the deleted record, with its contents, so your other phones learn about the deletion; once you sync, the cloud holds it too. Erase Data or Delete Account removes it.
- **Without the app**, email avilashghosh2001@gmail.com from your Sync Profile's email address with the subject `Octane Account Deletion Request`, asking for full deletion or cloud data only. Requests are carried out within 7 days. If you can't email, open an issue at https://github.com/Avilash2001/octane/issues without posting your email address.
- Deleted data is never restored. Copies in Supabase's routine backups and service logs, if any, expire on Supabase's own schedule.

## 5. Third-Party Services
- **Supabase** (authentication and optional Postgres sync storage, only when you sign in).
- **GitHub Pages** (fuel prices): Octane downloads a public price file from GitHub Pages (`avilash2001.github.io`) every few hours and when you refresh prices. The download sends no personal data: no city, location, account, or Sync Profile. Like any website, GitHub sees the IP address the request comes from.
- No third-party ad networks or behavioral tracking SDKs are included.

## 6. Contact
For privacy questions, email avilashghosh2001@gmail.com or open an issue at https://github.com/Avilash2001/octane/issues.
