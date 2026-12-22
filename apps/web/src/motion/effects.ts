/**
 * Every effect in the motion layer. To add one: write it in a
 * `<name>.motion.ts` beside the component or chapter it moves, then list it
 * below. They start in this order: the chapters as the page has them, then the
 * ambient layer over them.
 */
import type { Effect } from "./effect.ts";

import { vehiclePasses } from "../components/vehicle-pass.motion.ts";
import { phoneLean, phoneTurn } from "../stage/stage.motion.ts";

import { letterOpening, letterParagraphs, letterSignature } from "../chapters/letter/letter.motion.ts";

import { rangeSequence } from "../chapters/range/range.motion.ts";

import { tryCardResize } from "../chapters/try/try.motion.ts";

import { priceRows } from "../chapters/prices/prices.motion.ts";

import { featureCountRoll, featureGroupEntrance } from "../chapters/features/features.motion.ts";

import { shippedEntrance } from "../chapters/shipped/shipped.motion.ts";

import { cursorTilt, magneticButtons } from "../ambient/cursor.motion.ts";
import { gaugeDial } from "../ambient/gauge-dial.motion.ts";

export const effects: readonly Effect[] = [
  phoneLean,
  phoneTurn,
  vehiclePasses,

  letterOpening,
  letterParagraphs,
  letterSignature,

  rangeSequence,

  tryCardResize,

  priceRows,

  featureCountRoll,
  featureGroupEntrance,

  shippedEntrance,

  gaugeDial,
  cursorTilt,
  magneticButtons,
];
