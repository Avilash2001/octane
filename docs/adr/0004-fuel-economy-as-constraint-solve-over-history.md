# ADR 0003: Fuel Economy is a constraint solve over the whole history, recomputed every time

- **Status:** Accepted
- **Date:** 2026-12-19

Dividing the distance since the last **Fill-Up** by the litres added at this one (the full-to-full method) is only right when every fill is a **Full Fill**, and averaging those per-Interval ratios skews further with partial fills. Instead, `@octane/core` infers **Fuel Economy** and tank level by finding everything consistent with the **Anchors**: before each fill the tank held at least nothing, after it at most its **Tank Capacity**, a Full Fill pins it near full, a **Gauge Reading** bounds it. Each fill adds limits, so the answer is a range that narrows with history ("30–50 km/L" early, "42 ± 3" later); between two Full Fills it reduces to full-to-full with the partials summed. The engine is a pure, deterministic function of one **Vehicle** and its Fill-Ups, re-solved from scratch on every change. No estimate, learned value or solver state is stored or synced, because Fill-Ups are edited, deleted and pulled from other phones out of order, which would leave any stored state stale. A year of heavy use is about 150 fills, so re-solving is cheap.

## Consequences

- **Learned values are re-derived, never written back.** The effective **Tank Capacity** (at least the largest single fill), the **Gauge Curve**, the **Riding Variation** and the full-or-partial guess for Fill-Ups logged before Octane asked are all recomputed on each solve. A stored Fill-Up or Vehicle is only ever changed by the user, so a correction they make always beats a guess.
- **The tank-level chain runs over the whole history; only the Economy Range is windowed** (the last 90 days, or 8 Fill-Ups if that reaches further back), so a season or a service shows up as drift instead of being averaged away.
- **A history that doesn't fit is a finding, not a failure.** Riding Variation is capped at 30%; anything that needs more is a **Conflict** about the data, never a reason to widen the range.
- **Typical economy is the window's own: its distance over the fuel it burned.** So between two Full Fills the range is full-to-full with the partials summed, and the range narrows towards what the rider actually did, not a figure their riding scatters around.
- **The range is solved at the Riding Variation cap, not at the learned value.** The smallest Riding Variation that fits is only a lower bound on how much a rider really varies; solving at it left true histories outside the range (found while building it, #34). The learned value is still reported as the Riding Variation. A Full Fill's tolerance is learned the same way but from a floor of 0.5% of the tank, since auto-stop varies and pumps round.

- **A Conflict is resolved, not fatal.** The solve first treats a guessed Full Fill as partial, then breaks the chain at the one Interval whose removal makes the rest fit (the tank level after it is unknown again) and reports which way it failed: more burned than the tank held (a fill not logged, an odometer typed too high), or more added than there was room for (an odometer typed too low, a wrong "full", too small a Tank Capacity).
- **A break drops only the side of the Interval that failed (#37).** Treating every break as fuel that came or went unlogged skewed the window's total when the fault was a mistyped odometer, and the range lost the truth. So a break that added more than there was room for keeps the fuel as logged (each of its causes misstates a distance or a limit, not the fuel). One that burned more than the tank held may have let in up to a tank nobody logged, which widens the range until the break leaves the window. The break chosen is the one that lets the history fit furthest. Conflicts are found only inside the window, because only window Intervals carry Riding Variation limits.
- **There is no per-fill Fuel Economy any more, except between two Full Fills.** Best-Interval, per-Fuel-Variant economy and the "Top Fuel Variant" card are gone: one Interval's economy can't be told apart from Riding Variation, and neither can a variant's effect.
- **The solver is a small linear programme written in `@octane/core`.** The package has no runtime dependencies, and a solver of our own stays deterministic and is tested against brute-force answers on tiny histories.

## Considered Options

- **Kalman-style filter over tank level and km/L:** smooths noise well, but its bell-curve assumptions fight the hard limits of an empty and a full tank, the gauge is not linear, and its "± 3" would come from hand-picked noise constants rather than from the user's own data.
- **Full-to-full with partials summed between Full Fills** (what most fuel loggers do): exact once two Full Fills exist, silent otherwise. It is the special case the constraint solve already contains.
- **Incremental estimate stored per Vehicle:** cheaper per fill, but goes stale on every edit, delete or out-of-order sync.
