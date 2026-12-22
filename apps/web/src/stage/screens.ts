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

  // The letter: insights and maker (#67)

  // The four pillars (#68)

  // The Economy Range sequence and the Peak-End verdict (#69)
} satisfies Record<string, PhoneScreen>;

export type ScreenName = keyof typeof screens;
