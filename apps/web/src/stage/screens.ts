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

  // The letter: insights and maker (#67)

  // The four pillars (#68)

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
