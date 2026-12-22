/**
 * Every effect in the motion layer. To add one: write it in a
 * `<name>.motion.ts` beside the component or chapter it moves, then replace the
 * chapter's two placeholder comments below.
 */
import type { Effect } from "./effect.ts";

import { vehiclePasses } from "../components/vehicle-pass.motion.ts";
import { phoneLean } from "../stage/stage.motion.ts";

// The letter (#67)

// The four pillars (#68)

// Sharper with every fill, and the Peak-End verdict (#69)

// Your turn at the pump (#70)

// Today's prices (#71)

// New in 0.4.0: Scan (#72)

import { featureCountRoll, featureGroupEntrance } from "../chapters/features/features.motion.ts";

// Shipped (#75)

// Build it with me, and the closing call to action (#76)

// The ambient layer (#77)

export const effects: readonly Effect[] = [
  phoneLean,
  vehiclePasses,

  // The letter (#67)

  // The four pillars (#68)

  // Sharper with every fill, and the Peak-End verdict (#69)

  // Your turn at the pump (#70)

  // Today's prices (#71)

  // New in 0.4.0: Scan (#72)

  featureCountRoll,
  featureGroupEntrance,

  // Shipped (#75)

  // Build it with me, and the closing call to action (#76)

  // The ambient layer (#77)
];
