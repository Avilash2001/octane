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

import InsightsScreen from "../chapters/letter/InsightsScreen.astro";
import MakerScreen from "../chapters/letter/MakerScreen.astro";

import YourDataScreen from "../chapters/pillars/YourDataScreen.astro";
import LiveReadoutScreen from "../chapters/pillars/LiveReadoutScreen.astro";
import LogFillUpScreen from "../chapters/pillars/LogFillUpScreen.astro";
import LicenceScreen from "../chapters/pillars/LicenceScreen.astro";

import RangeScreen from "../chapters/range/RangeScreen.astro";
import VerdictScreen from "../chapters/range/VerdictScreen.astro";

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

  insights: {
    component: InsightsScreen,
    description:
      "Octane\u2019s Insights, with an answer to each question. What the Daily Creta returns: an Economy Range of 16 km/L give or take 1. What it costs: \u20b96.69 per km, with a chart that marks \u20b96.52 on 16 Nov, and \u20b915,010 across 4 Fill-Ups. What a different fuel costs: XP95 at \u20b9109.61 a litre against Petrol at \u20b9102.44, or \u20b97.17 more.",
  },
  maker: {
    component: MakerScreen,
    description:
      "The Octane mark, and under it \u201cMade in Kolkata by Avilash Ghosh\u201d. Octane is free and MIT-licensed, with no account needed.",
  },

  "your-data": {
    component: YourDataScreen,
    description:
      "Your data, which stays on this phone unless you choose to sync, with no account needed. The Sync Profile is optional, the location is approximate, Erase Data clears this phone and the cloud, and Delete Account is in the app.",
  },
  "live-readout": {
    component: LiveReadoutScreen,
    description:
      "The Live Readout, with a Pump Unit Price of \u20b9101.51 per litre, 0.9% below the Local Benchmark Price of \u20b9102.44, from PPAC and checked on 19 December. Beneath it, a Conflict is flagged on 24 November: a Fill-Up before it looks unlogged, or the odometer looks too high, and your entries are untouched.",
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

  range: {
    component: RangeScreen,
    description:
      "The Commute Pulsar\u2019s Economy Range, as a figure and as a band on a scale from 20 to 60 km/L, above its Fill-Ups in the ledger.",
  },
  verdict: {
    component: VerdictScreen,
    description:
      "Fill-Up Sealed: the Economy Range after this Fill-Up, how it moved, and what the fill cost against the Local Benchmark Price.",
  },
} satisfies Record<string, PhoneScreen>;

export type ScreenName = keyof typeof screens;
