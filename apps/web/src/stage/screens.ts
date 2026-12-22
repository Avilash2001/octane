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

// The four pillars (#68)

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

  // The four pillars (#68)

  // The Economy Range sequence and the Peak-End verdict (#69)
} satisfies Record<string, PhoneScreen>;

export type ScreenName = keyof typeof screens;
