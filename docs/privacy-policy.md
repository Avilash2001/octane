# Octane Privacy Policy

**Effective Date:** December 2, 2026

Octane ("we", "our", or "the app") is a local-first fuel tracking and telemetry application for Android, iOS, and Web.

## 1. Local-First Data (No Account Required)
- You can use all core features of Octane without creating an account or signing in.
- Vehicles, refueling entries (fuel added, cost, odometer, fuel variant, timestamps), and analytics are stored locally on your device using SQLite (or browser `localStorage` on Web).

## 2. Approximate Location (Optional)
- If you grant foreground location permission, Octane uses your approximate GPS coordinates solely to determine your city/country and show relevant local fuel prices.
- We do not track background location or sell location history.

## 3. Optional Cloud Sync (Supabase)
- If you choose to create an account or sign in under the **Cloud** tab, your email address, vehicles, and refueling entries are encrypted in transit and stored in Supabase so you can sync across your own devices.
- Data is isolated per account via Postgres Row-Level Security (`auth.uid() = user_id`).
- You can delete entries in the app or request complete account deletion by contacting the developer via GitHub (`https://github.com/Avilash2001/octane/issues`).

## 4. Third-Party Services
- **Supabase** (authentication and optional Postgres sync storage, only when you sign in).
- No third-party ad networks or behavioral tracking SDKs are included.

## 5. Contact
For privacy or data deletion requests, please open an issue at https://github.com/Avilash2001/octane/issues.
