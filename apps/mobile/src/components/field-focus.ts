import React from "react";
import { StyleSheet, type TextStyle } from "react-native";
import { obsidian } from "@/theme";

/** Tracks focus for an obsidian field so its hairline can light up champagne. */
export function useFieldFocus() {
  const [focused, setFocused] = React.useState(false);
  const onFocus = React.useCallback(() => setFocused(true), []);
  const onBlur = React.useCallback(() => setFocused(false), []);
  return { focused, onFocus, onBlur };
}

/**
 * Border for an obsidian field: crimson on error, champagne while focused,
 * otherwise a bright hairline. Width stays 1 when lit so text doesn't shift
 * more than a hairline.
 */
export function fieldBorder(focused: boolean, error?: string | null): TextStyle {
  if (error) return { borderWidth: 1, borderColor: obsidian.crimson };
  if (focused) return { borderWidth: 1, borderColor: obsidian.champagne };
  return { borderWidth: StyleSheet.hairlineWidth, borderColor: obsidian.hairlineBright };
}

/**
 * Removes the browser focus ring on web; the field border carries focus.
 * Chrome's `outline-style: auto` ring ignores a zero width, so the style is
 * cleared too ("none" isn't in RN's outlineStyle union, hence the cast).
 */
export const NO_FOCUS_OUTLINE = {
  outlineWidth: 0,
  outlineStyle: "none",
} as unknown as TextStyle;
