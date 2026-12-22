/**
 * The four pillars (spec #63, story 15): what Octane stands for, each with the
 * phone screen that shows it. Plain language, domain terms as in GLOSSARY.md.
 *
 * Privacy claims are exact (story 16): the optional Sync Profile must not
 * contradict any of them, so say what stays on the phone and when it doesn't.
 */
import type { ScreenName } from "../stage/screens.ts";

export interface Pillar {
  screen: ScreenName;
  title: string;
  /** The pillar as one figure and what it counts: "3", "numbers at the pump". */
  figure: string;
  unit: string;
  claims: readonly string[];
}

export const pillars: readonly Pillar[] = [
  {
    screen: "your-data",
    title: "Yours, on your phone",
    figure: "0",
    unit: "accounts needed",
    claims: [
      "Your Vehicles and Fill-Ups stay on your phone unless you choose to sync.",
      "No account needed. Approximate location only.",
      "Erase Data really erases, and your other phones drop their synced copies when they next sync.",
      "Scan photos are never uploaded, and are deleted once the Fill-Up is sealed or discarded.",
    ],
  },
  {
    screen: "live-readout",
    title: "Numbers you can trust",
    figure: "\u00b1 3",
    unit: "km/L, and it says so",
    claims: [
      "An Economy Range instead of a fake exact figure.",
      "Every price labelled by its source, with the date prices were checked.",
      "Conflicts are flagged, never hidden.",
      "Your entries are never rewritten.",
    ],
  },
  {
    screen: "log-fill-up",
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
    screen: "licence",
    title: "Free, and open",
    figure: "\u20b90",
    unit: "now and always",
    claims: [
      "Never charged for. No ads.",
      "MIT-licensed. Read every line.",
      "Built by one developer and given away.",
    ],
  },
];
