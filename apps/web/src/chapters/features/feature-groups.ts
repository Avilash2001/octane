/**
 * Everything Octane does (spec #63, stories 29–38 with 30a and 32a), in plain
 * language, by hand. To add a feature, add its line here: the count in "N
 * things Octane does" follows by itself.
 *
 * Domain terms as in GLOSSARY.md, and only what the released app does.
 */
export interface Feature {
  name: string;
  detail: string;
  /** The GitHub issue it was specced in, so a visitor can check it exists. */
  issue: number;
}

export interface FeatureGroup {
  /** Names the group's vignette (vignettes/index.ts) and its place on the page. */
  id: string;
  title: string;
  features: readonly Feature[];
}

export const featureGroups = [
  {
    id: "logging",
    title: "Logging at the pump",
    features: [
      { name: "Three numbers", detail: "Fuel, cost and odometer. Nothing else is required.", issue: 4 },
      {
        name: "Live Readout",
        detail: "The Pump Unit Price and the distance since the last Fill-Up, as you type.",
        issue: 4,
      },
      {
        name: "Fuel Variant pills",
        detail: "Seven grades, from Petrol and XP95 to CNG and E20, one tap each.",
        issue: 4,
      },
      { name: "Station, note and date", detail: "Optional, folded away until you want them.", issue: 4 },
      { name: "Seal Fill-Up", detail: "A tactile press, then the Peak-End verdict on what that fill told Octane.", issue: 4 },
      {
        name: "Tank full",
        detail: "Guessed from the amount: an odd auto-stop means full, a round amount means partial.",
        issue: 36,
      },
      { name: "Gauge Reading row", detail: "Note where the gauge sat before you fuelled, if you like.", issue: 36 },
      { name: "Edit a past Fill-Up", detail: "Fix a typo without starting again.", issue: 36 },
    ],
  },
  {
    id: "scan",
    title: "Scan",
    features: [
      {
        name: "Pump Photo",
        detail: "Fills in fuel and cost, and tags each field \u201cScanned\u201d so you can check it.",
        issue: 52,
      },
      {
        name: "Dashboard Photo",
        detail: "Fills in the odometer. Either photo is recognised in either slot.",
        issue: 53,
      },
      {
        name: "Gauge Reading, read for you",
        detail: "Bars, a needle in eighths, or Reserve, from the same Dashboard Photo.",
        issue: 56,
      },
      { name: "No gauge type yet?", detail: "Scan asks for it on the spot, and remembers it for that Vehicle.", issue: 57 },
      { name: "The right Vehicle", detail: "Picked for you, by the one whose odometer matches.", issue: 55 },
      { name: "Fill-Up Draft", detail: "Keeps a half-done Scan on your phone while you fuel.", issue: 54 },
      {
        name: "Dashboard Layout",
        detail: "Learns where the odometer and gauge sit in the frame, on this phone only.",
        issue: 58,
      },
      { name: "From your gallery", detail: "Use a photo you already took. The Fill-Up takes its date from it.", issue: 59 },
      { name: "Scan Fill-Up shortcut", detail: "Long-press the app icon to open the camera.", issue: 60 },
    ],
  },
  {
    id: "economyRange",
    title: "The Economy Range engine",
    features: [
      { name: "Economy Range", detail: "A span that narrows as you log. Works with partial fills.", issue: 39 },
      {
        name: "Fuel Left",
        detail: "What was in the tank after the last fill, as a span, and where Reserve should come.",
        issue: 41,
      },
      { name: "Gauge Curve", detail: "Learns how your gauge reads against the litres.", issue: 38 },
      { name: "Riding Variation", detail: "How far city and highway riding may stray from typical.", issue: 42 },
      { name: "Conflict hints", detail: "A missed Fill-Up or a mistyped odometer is flagged, not hidden.", issue: 43 },
      {
        name: "Drift card",
        detail: "A lasting fall in economy: a hint to check the tyres, chain or air filter.",
        issue: 44,
      },
      { name: "Exact economy, honestly", detail: "Per-fill economy only between two Full Fills.", issue: 39 },
      {
        name: "Your history counts",
        detail: "Fill-Ups you logged before the engine arrived work straight away.",
        issue: 32,
      },
    ],
  },
  {
    id: "garage",
    title: "Garage and Vehicles",
    features: [
      { name: "Many Vehicles", detail: "Each with its own units and currency.", issue: 6 },
      { name: "Collector Vault", detail: "Five metallic finishes for your Vehicle Passes.", issue: 6 },
      {
        name: "Model Profiles",
        detail: "Autocomplete for popular Indian models, with the tank and gauge filled in.",
        issue: 35,
      },
      { name: "Tank Capacity", detail: "With a one-time Capacity Nudge if it is missing.", issue: 35 },
      { name: "Edit a Vehicle", detail: "Correct its tank and gauge, name or finish any time.", issue: 35 },
    ],
  },
  {
    id: "insights",
    title: "Overview and Insights",
    features: [
      { name: "Vault Deck", detail: "Your Vehicle Passes, swiped like cards.", issue: 3 },
      { name: "Overview strip", detail: "Total spent, Local Benchmark Price and cost per km.", issue: 3 },
      { name: "Fill-Up ledger", detail: "Every Fill-Up as a hairline row.", issue: 3 },
      { name: "Club Welcome", detail: "A sample garage to explore before your first Fill-Up.", issue: 3 },
      { name: "Scrubber charts", detail: "Drag across the chart to read any point.", issue: 5 },
      { name: "Fuel Variant breakdown", detail: "Each grade\u2019s fills, litres and average price.", issue: 5 },
      {
        name: "Pump versus benchmark",
        detail: "Your Pump Unit Price against the Local Benchmark Price.",
        issue: 5,
      },
      { name: "Cadence strip", detail: "How often you fill, at a glance.", issue: 5 },
    ],
  },
  {
    id: "prices",
    title: "Honest local fuel prices",
    features: [
      { name: "Pump-price comparison", detail: "Above or below your city\u2019s price, every fill.", issue: 4 },
      { name: "14 Benchmark Cities", detail: "With an honest India (Avg) fallback.", issue: 23 },
      { name: "Daily Rate Sheet", detail: "Octane\u2019s own price list, checked against PPAC every day.", issue: 27 },
      {
        name: "Honest labels",
        detail: "PPAC, Estimated or Checked by hand, with the date prices were checked.",
        issue: 25,
      },
      {
        name: "Your Benchmark City",
        detail: "Choose it yourself, or let approximate location pick.",
        issue: 9,
      },
    ],
  },
  {
    id: "privacy",
    title: "Privacy, your data and optional sync",
    features: [
      { name: "No signup, works offline", detail: "Open it and log.", issue: 1 },
      { name: "Sync Profile", detail: "Optional, to keep your phones in step.", issue: 2 },
      { name: "Location Primer", detail: "Asks once, for approximate location only.", issue: 10 },
      {
        name: "Erase Data",
        detail: "Removes your Vehicles and Fill-Ups from this phone and, if you sync, from the cloud. Your other phones drop their synced copies when they next sync.",
        issue: 7,
      },
      {
        name: "Account Deletion",
        detail: "Removes your Sync Profile and its cloud data, from inside the app.",
        issue: 15,
      },
      { name: "Settings sheet", detail: "Everything in one place, from the gear on every tab.", issue: 48 },
    ],
  },
  {
    id: "polish",
    title: "Polish and updates",
    features: [
      { name: "Seamless launch", detail: "The splash hands straight over to your garage.", issue: 8 },
      {
        name: "Over-the-air fixes",
        detail: "An \u201cUpdate ready \u00b7 Restart\u201d pill, no store trip.",
        issue: 16,
      },
      { name: "Play in-app updates", detail: "New builds without leaving the app.", issue: 17 },
      { name: "Obsidian and NeoPOP", detail: "A dark, tactile look, built to feel made.", issue: 1 },
      { name: "Reduce Motion", detail: "Respected everywhere.", issue: 1 },
      {
        name: "About Octane",
        detail: "Star, follow, report a bug, share an idea or contribute, from Settings.",
        issue: 49,
      },
    ],
  },
] as const satisfies readonly FeatureGroup[];

export type FeatureGroupId = (typeof featureGroups)[number]["id"];

/** The N in "N things Octane does" (story 30a): counted, never typed. */
export const featureCount = featureGroups.reduce((n, group) => n + group.features.length, 0);
