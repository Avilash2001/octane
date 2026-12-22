/**
 * Every screen the phone on stage can show, by name. A chapter shows one with
 * `<Chapter screen="overview">`; TypeScript knows only the names listed here.
 *
 * To add a screen: write it as a component in the chapter's folder (its root is
 * `<div class="app-screen">`, see styles/app-ui.css), then replace the
 * chapter's two placeholder comments below.
 */
import type { AstroComponentFactory } from "astro/runtime/server/index.js";

import OverviewScreen from "../chapters/hero/OverviewScreen.astro";

// The letter: insights and maker (#67)

import YourDataScreen from "../chapters/pillars/YourDataScreen.astro";
import LiveReadoutScreen from "../chapters/pillars/LiveReadoutScreen.astro";
import LogFillUpScreen from "../chapters/pillars/LogFillUpScreen.astro";
import LicenceScreen from "../chapters/pillars/LicenceScreen.astro";

// The Economy Range sequence and the Peak-End verdict (#69)

export interface PhoneScreen {
  component: AstroComponentFactory;
  /**
   * What the screen shows, for a reader who cannot see the phone. The chapter
   * says it after "On the phone:", so write a plain sentence or two.
   */
  description: string;
}

export const screens = {
  overview: {
    component: OverviewScreen,
    description:
      "Octane\u2019s Overview. A Vehicle Pass in Obsidian Brass shows a Hyundai Creta\u2019s Economy Range, 16 km/L give or take 1. Below it are the total spent, the Local Benchmark Price, the cost per km, and the newest Fill-Up in the ledger.",
  },

  // The letter: insights and maker (#67)

  "your-data": {
    component: YourDataScreen,
    description:
      "Your data. It stays on this phone unless you choose to sync, with no account needed. The Sync Profile is optional, the location is approximate, and the Benchmark City is Kolkata. Erase Data covers every phone you sync, and Delete Account is in the app.",
  },
  "live-readout": {
    component: LiveReadoutScreen,
    description:
      "The Live Readout. The Pump Unit Price is \u20b9101.51 per litre, 0.9% below the Local Benchmark Price of \u20b9102.44, which comes from PPAC and was checked on 19 December. Beneath it, a Conflict is flagged on the Fill-Up of 24 November: one before it looks unlogged, or its odometer looks too high. The entries are untouched.",
  },
  "log-fill-up": {
    component: LogFillUpScreen,
    description:
      "Log Fill-Up with its three numbers filled in: 35.8 litres of fuel, a cost of \u20b93,634, and an odometer of 20,415 km. Beneath them is one button, Seal Fill-Up.",
  },
  licence: {
    component: LicenceScreen,
    description:
      "Octane\u2019s licence. It costs \u20b90 forever, it is MIT-licensed with no ads, and its source is on GitHub.",
  },

  // The Economy Range sequence and the Peak-End verdict (#69)
} satisfies Record<string, PhoneScreen>;

export type ScreenName = keyof typeof screens;
