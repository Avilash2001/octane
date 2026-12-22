/**
 * The Collector Vault's five metallic finishes, as the app defines them
 * (apps/mobile/src/theme/metallic-finishes.ts; when they disagree, the app
 * wins), and a sample Vehicle for each, shown on the hero's Vehicle Pass.
 */
export interface MetallicFinish {
  label: string;
  /** The metal's diagonal gradient, light corner to dark corner. */
  gradient: readonly [string, string, string];
  accent: string;
  /** The accent light at the pass's top right. */
  glow: string;
}

export const finishes = {
  obsidianBrass: {
    label: "Obsidian Brass",
    gradient: ["#221D15", "#141210", "#0B0B0D"],
    accent: "#DFC07C",
    glow: "rgba(223, 192, 124, 0.22)",
  },
  brushedTitanium: {
    label: "Brushed Titanium",
    gradient: ["#23262E", "#15171D", "#0B0C10"],
    accent: "#CBD5E1",
    glow: "rgba(203, 213, 225, 0.18)",
  },
  britishRacing: {
    label: "British Racing",
    gradient: ["#10241E", "#0B1714", "#080C0B"],
    accent: "#34D399",
    glow: "rgba(52, 211, 153, 0.20)",
  },
  cobaltCarbon: {
    label: "Cobalt Carbon",
    gradient: ["#131D2E", "#0D131F", "#090B10"],
    accent: "#7DD3FC",
    glow: "rgba(125, 211, 252, 0.20)",
  },
  crimsonSatin: {
    label: "Crimson Satin",
    gradient: ["#271419", "#170D11", "#0B090B"],
    accent: "#FDA4AF",
    glow: "rgba(253, 164, 175, 0.20)",
  },
} as const satisfies Record<string, MetallicFinish>;

/** What a Vehicle Pass shows about its Vehicle. */
export interface VehiclePass {
  finish: MetallicFinish;
  nickname: string;
  model: string;
  /**
   * The Economy Range, worded as the app words it (economyRangeLabel in
   * packages/core): a whole figure from 10 up, and always its spread. "42 km/L
   * ± 3" is economy "42", spread "± 3".
   */
  economy: string;
  spread: string;
  fuelVariant: string;
  odometer: string;
  fillUps: number;
  /** How long ago the last Fill-Up was. */
  elapsed: string;
}

export const samplePasses: readonly VehiclePass[] = [
  {
    finish: finishes.obsidianBrass,
    nickname: "Daily Creta",
    model: "Hyundai Creta SX(O)",
    economy: "16",
    spread: "± 1",
    fuelVariant: "Petrol",
    odometer: "19,930 km",
    fillUps: 4,
    elapsed: "5d ago",
  },
  {
    finish: finishes.brushedTitanium,
    nickname: "Weekend Thar",
    model: "Mahindra Thar LX",
    economy: "11",
    spread: "± 1",
    fuelVariant: "Diesel",
    odometer: "8,214 km",
    fillUps: 9,
    elapsed: "5d ago",
  },
  {
    finish: finishes.britishRacing,
    nickname: "Himalayan 450",
    model: "Royal Enfield Himalayan",
    economy: "29",
    spread: "± 4",
    fuelVariant: "XP95 / Speed",
    odometer: "4,462 km",
    fillUps: 2,
    elapsed: "5d ago",
  },
  {
    finish: finishes.cobaltCarbon,
    nickname: "Commute Pulsar",
    model: "Bajaj Pulsar N160",
    economy: "42",
    spread: "± 3",
    fuelVariant: "Petrol",
    odometer: "13,388 km",
    fillUps: 5,
    elapsed: "5d ago",
  },
  {
    finish: finishes.crimsonSatin,
    nickname: "City Nexon",
    model: "Tata Nexon",
    economy: "15",
    spread: "± 1",
    fuelVariant: "XP100 / 100",
    odometer: "31,075 km",
    fillUps: 22,
    elapsed: "5d ago",
  },
];
