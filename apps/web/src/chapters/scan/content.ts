/**
 * The Scan spotlight, what is being built now and what comes later (spec #63,
 * stories 39–44). Plain language, domain terms as in GLOSSARY.md.
 */
import { cretaFillUp } from "../../content/daily-creta.ts";
import type { LaunchStage } from "../../site/launch.ts";

export const scan = {
  title: "New in 0.4.0: Scan",
  shipped: "Shipped 19 Dec 2026",
  /** The issue where Scan was specced. */
  spec: 47,
  summary:
    "Take a Dashboard Photo when you pull in and a Pump Photo after you fuel. Octane reads the odometer, fuel and cost, fills in the Fill-Up, and you check it and seal it.",
  /** What Scan promises. The photo line is worded as ADR 0005 has it. */
  guarantees: [
    "Works offline. Photos are read on your phone.",
    "Asks for the camera only the first time you tap Scan.",
    "Photos are never kept. They\u2019re deleted once the Fill-Up is sealed or discarded, or its Fill-Up Draft expires.",
  ],
} as const;

/** The sample Fill-Up in the spotlight's picture: what the pump shows, and what Scan reads off it. */
export const sample = {
  pump: {
    amount: Number(cretaFillUp.cost).toFixed(2),
    volume: Number(cretaFillUp.fuel).toFixed(2),
    rate: cretaFillUp.pumpUnitPrice.replace("\u20b9", ""),
  },
  read: { fuel: cretaFillUp.fuel, cost: cretaFillUp.costLabel },
} as const;

/** A part of a sentence. With an issue, it links to where that work is tracked. */
type TextPart = string | { text: string; issue: number };

export interface BuildingNowItem {
  name: string;
  /** What it means, in one line. At least one part links to an issue. */
  detail: readonly TextPart[];
  /** Shown only at this launch stage; without it, at both. */
  only?: LaunchStage;
}

export const buildingNow: readonly BuildingNowItem[] = [
  {
    name: "Making Scan sharper",
    detail: [{ text: "A set of real photos", issue: 51 }, " and ", { text: "a 90% accuracy bar", issue: 61 }, "."],
  },
  {
    name: "Coming to Google Play",
    // No issue tracks the production release on its own; #63 records its status.
    detail: [{ text: "The full release", issue: 63 }, ", once the 14-day closed test is done."],
    only: "before-production",
  },
];

/** Planned, with no dates promised. */
export const later = [
  "Export and backup",
  "Automatic background sync",
  "More cities, and prices closer to home",
  "Comparing economy by fuel grade",
] as const;
