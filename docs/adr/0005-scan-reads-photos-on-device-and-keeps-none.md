# ADR 0005: Scan reads photos on the phone and keeps none

- **Status:** Accepted
- **Date:** 2026-12-19

**Scan** reads the **Dashboard Photo** and **Pump Photo** entirely on the phone. Digits are read by Google ML Kit on both Android and iOS, from live camera frames voted across several reads, with its model bundled in the app so the first Scan works offline. The **Gauge Reading** is read by Octane's own image analysis, which uses the **Vehicle**'s known gauge (bars and their count, or a needle in eighths) to narrow the read. Weak reads are rescued by the values checking each other: amount ≈ fuel × the pump's price per unit, that price near the **Local Benchmark Price**, and the odometer above the last **Fill-Up**'s and a sensible distance from it. Every value is a suggestion that lands in the Log Fill-Up form, and the driver seals it as if they had typed it. Photos live in the app's private cache only as long as the **Fill-Up Draft**, so the driver can compare a field with its photo. They are deleted when the draft is sealed, discarded or expires, and never reach the gallery, SQLite or sync.

This keeps Scan working offline at the pump, free per use, and within ADR 0001's local-first promise. It also keeps Play's Data Safety form and the privacy policy free of any photo collection.

## Considered Options

- **A cloud vision model (Gemini or Claude) for the gauge, or for everything:** it reads TFT, LCD and needle gauges far better today. But it needs a network at the pump, costs per scan, needs a server proxy to keep the API key off the phone, and sends photos off the device, which Data Safety would have to declare. The driver's confirm tap on the gauge picker catches the misreads that on-device analysis will make.
- **A trained on-device gauge model:** accurate, but it needs a labelled corpus of dashboard photos that doesn't exist yet.
- **Apple Vision on iOS:** it's the platform's own engine, but no maintained library runs it on live frames, so we would write and maintain a Swift frame plugin. Using ML Kit on both platforms gives one engine with the same misreads, and one set of recorded fixtures.
- **ML Kit's unbundled model (Play Services):** about 4 MB smaller per architecture, but it downloads on first use, so a first Scan at a pump with poor signal would read nothing.
- **Keep photos as receipts:** that brings photo storage, sync (Supabase Storage), and what **Erase Data** and **Account Deletion** must remove. It also changes the privacy policy. That's a feature of its own, not part of Scan.
- **Delete each photo the moment it is read:** safest, but then a misread can't be checked against the photo, especially the Gauge Reading.

## Consequences

- Adding the camera and text-recognition native modules changes the build fingerprint. Scan ships only in a new store build and never reaches 0.3.x builds by OTA update, so no runtime gating is needed.
- Reading accuracy depends on Octane's own parsing and cross-checks, not on a model it can upgrade remotely. Improving it means shipping a new build.
