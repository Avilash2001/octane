/**
 * Every effect in the motion layer. To add one: write it in a
 * `<name>.motion.ts` beside the component or chapter it moves, then replace the
 * chapter's two placeholder comments below.
 */
import type { Effect } from "./effect.ts";

import { vehiclePasses } from "../components/vehicle-pass.motion.ts";
import { phoneLean } from "../stage/stage.motion.ts";

import { letterOpening, letterParagraphs, letterSignature } from "../chapters/letter/letter.motion.ts";


// Sharper with every fill, and the Peak-End verdict (#69)

// Your turn at the pump (#70)

import { priceRows } from "../chapters/prices/prices.motion.ts";


// N things Octane does (#73, #74)

import { shippedEntrance } from "../chapters/shipped/shipped.motion.ts";

// The ambient layer (#77)

export const effects: readonly Effect[] = [
  phoneLean,
  vehiclePasses,

  letterOpening,
  letterParagraphs,
  letterSignature,


  // Sharper with every fill, and the Peak-End verdict (#69)

  // Your turn at the pump (#70)

  priceRows,


  // N things Octane does (#73, #74)

  shippedEntrance,

  // The ambient layer (#77)
];
