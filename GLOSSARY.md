# Octane Domain Glossary

- **Vehicle**: A tracked car, motorcycle, SUV, or truck owned by the user, with a fuel unit preference (`L` or `gal`), distance unit (`km` or `mi`), currency, and default **Fuel Variant**.
- **Fuel Variant**: The specific grade or type of fuel added at the pump (e.g., `regular_87`, `midgrade_89`, `premium_91`, `premium_93`, `diesel`, `e10`, `e85`, `ron_95`, `ron_98`, `cng`).
- **Fill-Up (Refueling Entry)**: A single logged refueling event with `fuelAmount`, `totalCost`, `odometer`, `fuelVariant`, `vehicleId`, and automatic ISO `loggedAt` timestamp.
- **Interval**: Two consecutive **Fill-Ups** for the same **Vehicle** ordered by `odometer` (and `loggedAt`), from which elapsed time, distance driven, fuel economy (`km/L`, `L/100km`, `MPG`), cost per distance, and burn rate (`cost/day`, `fuel/day`) are derived.
- **Pump Unit Price**: `totalCost / fuelAmount` computed from a **Fill-Up**.
- **Local Benchmark Price**: The current estimated or fetched market price per unit for a **Fuel Variant** in the user's detected region/location, used to compute pump savings or premium delta (`Pump Unit Price - Local Benchmark Price`).
- **Sync Profile**: Optional authenticated Supabase account linked to a device so local SQLite **Vehicles** and **Fill-Ups** replicate across multiple phones.
