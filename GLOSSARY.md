# Octane Domain Glossary

- **Vehicle**: A tracked car, motorcycle, SUV, or truck owned by the user, with a fuel unit preference (`L` or `gal`), distance unit (`km` or `mi`), currency, and default **Fuel Variant**.
- **Fuel Variant**: The specific grade or type of fuel added at the pump (India-first: `petrol_normal`, `petrol_xp95`, `petrol_xp100`, `diesel_normal`, `diesel_premium`, `cng`, `e20`).
- **Fill-Up (Refueling Entry)**: A single logged refueling event with `fuelAmount`, `totalCost`, `odometer`, `fuelVariant`, `vehicleId`, and automatic ISO `loggedAt` timestamp.
- **Interval**: Two consecutive **Fill-Ups** for the same **Vehicle** ordered by `odometer` (and `loggedAt`), from which elapsed time, distance driven, fuel economy (`km/L`, `L/100km`, `MPG`), cost per distance, and burn rate (`cost/day`, `fuel/day`) are derived.
- **Pump Unit Price**: `totalCost / fuelAmount` computed from a **Fill-Up**.
- **Local Benchmark Price**: The current estimated or fetched market price per unit for a **Fuel Variant** in the **Benchmark City**, used to compute pump savings or premium delta (`Pump Unit Price - Local Benchmark Price`).
- **Benchmark City**: The Indian city whose pump rates set the **Local Benchmark Price**: one picked by hand (which always wins until the user asks to re-detect), otherwise the one matched from the device's approximate location, otherwise the India average. _Avoid_: region, location (when the pricing city is meant).
- **Location Primer**: The one-time step after the launch splash, before Club Welcome, that explains why Octane wants approximate location and offers to grant it or pick the **Benchmark City** by hand. It shows only while unanswered, with location permission not granted and no **Benchmark City** saved; any answer retires it for good.
- **Sync Profile**: Optional authenticated Supabase account linked to a device so local SQLite **Vehicles** and **Fill-Ups** replicate across multiple phones. It is the only "account" Octane has. _Avoid_: account (unqualified), login.
- **Erase Data**: Permanently removing every **Vehicle** and **Fill-Up** from this device and, when signed in, from the cloud, while keeping the **Sync Profile**. _Avoid_: reset, clear, wipe.
- **Erase Point**: The moment a **Sync Profile**'s data was last erased. A device that syncs after it keeps only what it changed (and didn't delete) since its own last sync with that **Sync Profile**, so erased data never returns from another phone.
- **Account Deletion**: Permanently removing a **Sync Profile** and all of its cloud data. It leaves the data on this device in place, unless the user also chooses **Erase Data**. _Avoid_: close account, deactivate.
