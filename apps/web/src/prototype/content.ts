// PROTOTYPE (spec #63). Shared copy for the three landing variants.
// Copy follows spec #63 and GLOSSARY.md. Economy Range numbers are hard-coded
// here; the real build computes them with @octane/core.

const REPO = "https://github.com/Avilash2001/octane";
export const issue = (n: number) => `${REPO}/issues/${n}`;

export const links = {
  repo: REPO,
  profile: "https://github.com/Avilash2001",
  featureRequest: `${REPO}/issues/new?template=feature_request.yml`,
  bugReport: `${REPO}/issues/new?template=bug_report.yml`,
  contributing: `${REPO}/blob/main/CONTRIBUTING.md`,
  goodFirstIssue: `${REPO}/labels/good%20first%20issue`,
  coffee: "https://buymeacoffee.com/avilashghop",
  closedTest: "https://play.google.com/apps/testing/com.octane.fueltracker",
  site: "https://avilash.org",
  privacy: "/privacy",
  deleteAccount: "/delete-account",
};

export const hero = {
  wordmark: "Octane",
  secondary: "Fuel & Mileage Tracker",
  headline: "Every litre, accounted for.",
  subline:
    "A private, bloat-free fuel log that learns what your vehicle really returns. Free, open source, and on your phone, not someone's cloud.",
};

export const letter = {
  paragraphs: [
    "I like knowing exactly where my things stand. What my vehicle really returns on a litre. What I actually spend on fuel. Whether a different fuel is worth the extra, or just a better story.",
    "I wanted a tool that gave me that, and nothing else. No bloat. No account. No company holding my data, or charging me for a look at my own numbers.",
    "I'm a software developer and a designer, so I built it myself. Octane keeps everything on your phone unless you ask it to sync. Its numbers admit what they don't know yet, and get sharper with every fill.",
    "It costs nothing, and it always will. The code is open, so you can check every claim on this page, or make it your own.",
  ],
  name: "Avilash Ghosh",
  city: "Kolkata",
};

export type Pillar = {
  title: string;
  figure: string; // Playfair part
  unit: string; // mono part
  claims: string[];
};

export const pillars: Pillar[] = [
  {
    title: "Yours, on your phone",
    figure: "0",
    unit: "accounts needed",
    claims: [
      "Everything stays on your phone unless you choose to sync.",
      "No account needed. Approximate location only.",
      "Erase Data really erases, on every phone you sync.",
      "Once Scan ships, photos are read and never kept.",
    ],
  },
  {
    title: "Numbers you can trust",
    figure: "± 3",
    unit: "km/L, and it says so",
    claims: [
      "An Economy Range instead of a fake exact figure.",
      "Every price labelled by its source and date.",
      "Conflicts are flagged, never hidden.",
      "Your entries are never rewritten.",
    ],
  },
  {
    title: "Nothing extra",
    figure: "3",
    unit: "numbers at the pump",
    claims: [
      "Fuel, cost, odometer. That is a Fill-Up.",
      "No feeds, no streaks, no badges, no bloat.",
      "Premium through restraint.",
    ],
  },
  {
    title: "Free, and open",
    figure: "₹0",
    unit: "now and always",
    claims: [
      "Never charged for. No ads.",
      "MIT-licensed. Read every line.",
      "Built by one developer and given away.",
    ],
  },
];

// Hard-coded Economy Range sequence for a sample Vehicle (synthetic data).
export const sampleVehicle = {
  nickname: "Commute Pulsar",
  model: "Bajaj Pulsar N160",
  finish: "cobalt-carbon",
};

export type RangeStep = {
  date: string;
  day: string;
  month: string;
  litres: string;
  cost: string;
  odometer: string;
  interval: string; // "+362 km" or "first fill"
  variant: "petrol" | "xp95";
  lo: number;
  hi: number;
  label: string; // Economy Range text
  learning: boolean;
};

export const rangeSteps: RangeStep[] = [
  { date: "2 Nov", day: "2", month: "NOV", litres: "9.0", cost: "₹949", odometer: "12,040", interval: "first fill", variant: "petrol", lo: 30, hi: 50, label: "30–50 km/L", learning: true },
  { date: "9 Nov", day: "9", month: "NOV", litres: "8.4", cost: "₹885", odometer: "12,402", interval: "+362 km", variant: "petrol", lo: 33, hi: 49, label: "33–49 km/L", learning: true },
  { date: "16 Nov", day: "16", month: "NOV", litres: "8.0", cost: "₹843", odometer: "12,730", interval: "+328 km", variant: "xp95", lo: 36, hi: 47, label: "36–47 km/L", learning: true },
  { date: "24 Nov", day: "24", month: "NOV", litres: "7.5", cost: "₹791", odometer: "13,051", interval: "+321 km", variant: "petrol", lo: 38, hi: 46, label: "38–46 km/L", learning: true },
  { date: "1 Dec", day: "1", month: "DEC", litres: "8.1", cost: "₹854", odometer: "13,388", interval: "+337 km", variant: "petrol", lo: 39, hi: 45, label: "42 km/L ± 3", learning: false },
];

export const rangeScale = { min: 20, max: 60 };

export type Feature = { name: string; detail: string; issue: number };
export type FeatureGroup = { title: string; features: Feature[] };

export const featureGroups: FeatureGroup[] = [
  {
    title: "Logging at the pump",
    features: [
      { name: "Three numbers", detail: "Fuel, cost and odometer. Nothing else is required.", issue: 4 },
      { name: "Live Readout", detail: "The Pump Unit Price and the distance since the last Fill-Up, as you type.", issue: 4 },
      { name: "Fuel Variant pills", detail: "Petrol, XP95, XP100, Diesel, CNG and E20, one tap each.", issue: 4 },
      { name: "Station, note and date", detail: "Optional, folded away until you want them.", issue: 4 },
      { name: "Seal Fill-Up", detail: "A tactile press, then the Peak-End verdict.", issue: 4 },
      { name: "Tank full", detail: "Guessed from the amount: an odd auto-stop means full, a round amount means partial.", issue: 36 },
      { name: "Gauge Reading row", detail: "Note where the needle sat, if you like.", issue: 36 },
      { name: "Edit a past Fill-Up", detail: "Fix a typo without starting again.", issue: 4 },
    ],
  },
  {
    title: "The Economy Range engine",
    features: [
      { name: "Economy Range", detail: "A span that narrows as you log. Works with partial fills.", issue: 39 },
      { name: "Fuel Left", detail: "What was in the tank after the last fill, as a span, and where Reserve should come.", issue: 41 },
      { name: "Gauge Curve", detail: "Learns how your gauge reads against the litres.", issue: 38 },
      { name: "Riding Variation", detail: "How far city and highway riding may stray from typical.", issue: 42 },
      { name: "Conflict hints", detail: "A missed Fill-Up or a mistyped odometer is flagged, not hidden.", issue: 43 },
      { name: "Drift card", detail: "A lasting fall in economy, a hint to check tyres or the chain.", issue: 44 },
      { name: "Exact economy, honestly", detail: "Per-fill economy only between two Full Fills.", issue: 33 },
      { name: "Old history counts", detail: "Fill-Ups you logged before the engine work straight away.", issue: 32 },
    ],
  },
  {
    title: "Garage and Vehicles",
    features: [
      { name: "Many Vehicles", detail: "Each with its own units and currency.", issue: 6 },
      { name: "Collector Vault", detail: "Five metallic finishes for your Vehicle Passes.", issue: 6 },
      { name: "Model Profiles", detail: "Autocomplete for popular Indian models.", issue: 35 },
      { name: "Tank Capacity", detail: "With a one-time Capacity Nudge if it is missing.", issue: 35 },
      { name: "Edit a Vehicle", detail: "Rename, refinish or correct it any time.", issue: 6 },
    ],
  },
  {
    title: "Overview and Insights",
    features: [
      { name: "Vault Deck", detail: "Your Vehicle Passes, swiped like cards.", issue: 3 },
      { name: "Overview strip", detail: "Total spent, Local Benchmark and cost per km.", issue: 3 },
      { name: "Fill-Up ledger", detail: "Every Fill-Up as a hairline row.", issue: 3 },
      { name: "Club Welcome", detail: "A sample garage to explore before your first fill.", issue: 3 },
      { name: "Scrubber charts", detail: "Drag across the chart to read any point.", issue: 5 },
      { name: "Fuel Variant breakdown", detail: "What each grade cost you and returned.", issue: 5 },
      { name: "Pump versus Benchmark", detail: "Your Pump Unit Price against the Local Benchmark Price.", issue: 5 },
      { name: "Cadence strip", detail: "How often you fill, at a glance.", issue: 5 },
    ],
  },
  {
    title: "Honest local fuel prices",
    features: [
      { name: "Pump-price comparison", detail: "Above or below your city's price, every fill.", issue: 5 },
      { name: "14 Benchmark Cities", detail: "With an honest India (Avg) fallback.", issue: 23 },
      { name: "Daily Rate Sheet", detail: "Published from PPAC every day.", issue: 27 },
      { name: "Honest labels", detail: "PPAC, Estimated or Checked by hand, with the date.", issue: 25 },
      { name: "Your Benchmark City", detail: "Choose it yourself, or let approximate location pick.", issue: 9 },
    ],
  },
  {
    title: "Privacy, your data and optional sync",
    features: [
      { name: "No signup, works offline", detail: "Open it and log.", issue: 2 },
      { name: "Sync Profile", detail: "Optional, to keep two phones in step.", issue: 2 },
      { name: "Location Primer", detail: "Asks once, for approximate location only.", issue: 10 },
      { name: "Erase Data", detail: "Gone from this phone, the cloud and every synced phone.", issue: 13 },
      { name: "Account Deletion", detail: "In the app, no email needed.", issue: 15 },
      { name: "Settings sheet", detail: "Everything in one place.", issue: 11 },
    ],
  },
  {
    title: "Polish and updates",
    features: [
      { name: "Seamless launch", detail: "The splash hands straight over to your garage.", issue: 8 },
      { name: "Over-the-air fixes", detail: "An “Update ready · Restart” pill, no store trip.", issue: 16 },
      { name: "Play in-app updates", detail: "New builds without leaving the app.", issue: 17 },
      { name: "Obsidian and NeoPOP", detail: "A dark, tactile look, built to feel made.", issue: 1 },
      { name: "Reduce Motion", detail: "Respected everywhere.", issue: 1 },
    ],
  },
];

export const featureCount = featureGroups.reduce((n, g) => n + g.features.length, 0);

export const scan = {
  title: "Scan",
  summary:
    "Take a Dashboard Photo when you pull in and a Pump Photo after you fuel. Octane reads the odometer, fuel and cost, fills in the Fill-Up, and you check it and seal it.",
  promises: [
    "Works offline.",
    "Asks for the camera only the first time you tap Scan.",
    "Photos are read and never kept.",
  ],
  release: "Coming in 0.4.0",
  issue: 47,
};

export const buildingNow = [
  { name: "Scan", detail: "Log a Fill-Up from two photos.", issue: 47 },
  { name: "Settings on every tab", detail: "A gear in the header, wherever you are.", issue: 48 },
  { name: "About", detail: "Who made Octane, and how to help.", issue: 49 },
];

export const later = [
  "Export and backup",
  "Automatic background sync",
  "More cities, and prices closer to home",
  "Comparing economy by fuel grade",
];

export type Release = { version: string; date: string; title: string; lines: string; href: string };

export const shipped: Release[] = [
  { version: "0.3.0", date: "19 Dec 2026", title: "Over the air: the estimation engine", lines: "Economy Range, the Tank full toggle and gauge row, Fuel Left, Gauge Curve, Conflict hints and Drift.", href: issue(32) },
  { version: "0.3.0", date: "19 Dec 2026", title: "Over the air: live benchmark prices", lines: "Local Benchmark Prices from a daily PPAC Rate Sheet, each labelled by source and date.", href: issue(22) },
  { version: "0.3.0", date: "14 Dec 2026", title: "Seamless launch and your data", lines: "Splash handoff, Location Primer, Erase Data, Account Deletion, over-the-air and Play in-app updates.", href: issue(7) },
  { version: "0.2.1", date: "13 Dec 2026", title: "Approximate location only", lines: "Octane stopped asking for precise location. Your city is enough.", href: `${REPO}/commit/e7c93e8` },
  { version: "0.2.0", date: "13 Dec 2026", title: "Obsidian and NeoPOP", lines: "The redesign: Vault Deck, pump-fast logging, Collector Vault and Insights.", href: issue(1) },
  { version: "0.1.0", date: "2 Dec 2026", title: "The first Fill-Up", lines: "A local fuel log with Indian grades, ₹ and city pump rates.", href: REPO },
];

export const together = [
  { label: "Star Octane on GitHub", href: REPO, note: "Support it in one click." },
  { label: "Follow on GitHub", href: "https://github.com/Avilash2001", note: "See what I build next." },
  { label: "Suggest a feature", href: `${REPO}/issues/new?template=feature_request.yml`, note: "Ideas and reviews land where I read them." },
  { label: "Report a bug", href: `${REPO}/issues/new?template=bug_report.yml`, note: "Straight to the bug-report form." },
  { label: "Contribute", href: `${REPO}/labels/good%20first%20issue`, note: "Octane is open source. Pull requests are welcome." },
  { label: "Buy me a coffee", href: "https://buymeacoffee.com/avilashghop", note: "Octane is free and always will be. If it's saved you a few rupees, you can buy me a coffee." },
];

export const proofPoints = ["Open source, MIT", "No ads", "No account", "Works offline", "Free"];

export const finishes = [
  { id: "obsidian-brass", label: "Obsidian Brass", a: "#221D15", b: "#141210", c: "#0B0B0D", accent: "#DFC07C", glow: "rgba(223,192,124,0.22)" },
  { id: "brushed-titanium", label: "Brushed Titanium", a: "#23262E", b: "#15171D", c: "#0B0C10", accent: "#CBD5E1", glow: "rgba(203,213,225,0.18)" },
  { id: "racing-emerald", label: "British Racing", a: "#10241E", b: "#0B1714", c: "#080C0B", accent: "#34D399", glow: "rgba(52,211,153,0.20)" },
  { id: "cobalt-carbon", label: "Cobalt Carbon", a: "#131D2E", b: "#0D131F", c: "#090B10", accent: "#7DD3FC", glow: "rgba(125,211,252,0.20)" },
  { id: "crimson-satin", label: "Crimson Satin", a: "#271419", b: "#170D11", c: "#0B090B", accent: "#FDA4AF", glow: "rgba(253,164,175,0.20)" },
];

// Each finish carries its own sample Vehicle on the hero pass.
export const passVehicles = [
  { nickname: "Daily Creta", model: "Hyundai Creta SX(O)", metric: "15.7", unit: "km/L", variant: "Petrol", odometer: "19,930", fills: 4 },
  { nickname: "Weekend Thar", model: "Mahindra Thar LX", metric: "11.2", unit: "km/L", variant: "Diesel", odometer: "8,214", fills: 9 },
  { nickname: "Himalayan 450", model: "Royal Enfield Himalayan", metric: "29.0", unit: "km/L", variant: "XP95 / Speed", odometer: "4,462", fills: 2 },
  { nickname: "Commute Pulsar", model: "Bajaj Pulsar N160", metric: "42", unit: "km/L ± 3", variant: "Petrol", odometer: "13,388", fills: 5 },
  { nickname: "City Nexon", model: "Tata Nexon", metric: "14.8", unit: "km/L", variant: "XP100 / 100", odometer: "31,075", fills: 22 },
];

export const variantTone: Record<string, string> = {
  petrol: "#DFC07C",
  xp95: "#E2A06E",
  xp100: "#EE9CA4",
  diesel: "#8DB8D6",
  cng: "#B3A3DB",
  e20: "#86C9A6",
};
