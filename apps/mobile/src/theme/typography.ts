import type { TextStyle } from "react-native";
import { fonts } from "./obsidian";

/**
 * Editorial & telemetry typography ramp.
 * Uses bundled static fontFamily names (without fontWeight) so iOS/Android
 * render the exact Playfair Display, Plus Jakarta Sans, and JetBrains Mono faces.
 */
export const typography = {
  heroMetric: {
    fontFamily: fonts.display,
    fontSize: 48,
    lineHeight: 54,
    letterSpacing: -1,
    fontVariant: ["tabular-nums"],
  },
  editorialHeadline: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: -0.6,
  },
  title: {
    fontFamily: fonts.sansBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.4,
  },
  headline: {
    fontFamily: fonts.sansBold,
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  body: {
    fontFamily: fonts.sans,
    fontSize: 15,
    lineHeight: 22,
  },
  subhead: {
    fontFamily: fonts.sansSemi,
    fontSize: 13,
    lineHeight: 18,
  },
  /** Sans helper copy (hints, empty states); mono `caption` stays for data. */
  footnote: {
    fontFamily: fonts.sans,
    fontSize: 13,
    lineHeight: 18,
  },
  caption: {
    fontFamily: fonts.mono,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 0.4,
  },
  micro: {
    fontFamily: fonts.monoBold,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 1.8,
    textTransform: "uppercase",
  },
  metricSmall: {
    fontFamily: fonts.monoBold,
    fontSize: 18,
    lineHeight: 23,
    fontVariant: ["tabular-nums"],
  },
  button: {
    fontFamily: fonts.sansBold,
    fontSize: 14,
    lineHeight: 18,
    letterSpacing: 0.9,
    textTransform: "uppercase",
  },
} as const satisfies Record<string, TextStyle>;
