import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { HairlineDivider } from "@/components/hairline";
import { fonts, obsidian, typography } from "@/theme";

export interface StatStripCell {
  key: string;
  label: string;
  value: string;
  caption?: string;
  color: string;
  accessibilityLabel: string;
  /** Relative column width (default 1), for a cell with a longer label. */
  weight?: number;
}

/** "₹102.44/L" → ["₹102.44", "/L"], so the unit can sit smaller beside the figure. */
export function splitUnitSuffix(value: string): [string, string | null] {
  const match = /^(.*\d)(\/[A-Za-z]+)$/.exec(value);
  return match ? [match[1]!, match[2]!] : [value, null];
}

/** Steps the figure down for long values so three columns never truncate. */
export function statValueSize(figure: string): number {
  if (figure.length > 9) return 14;
  if (figure.length > 8) return 15;
  if (figure.length > 7) return 16;
  return 18;
}

/**
 * Borderless 3-column hairline strip. Figures lead so they share one baseline
 * across columns, with labels free to wrap beneath; units ride smaller beside
 * their figure.
 */
export function StatStrip({
  cells,
  testID,
  cellTestIDPrefix,
}: {
  cells: StatStripCell[];
  testID: string;
  cellTestIDPrefix: string;
}) {
  return (
    <View
      testID={testID}
      style={{
        flexDirection: "row",
        borderTopWidth: StyleSheet.hairlineWidth,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderColor: obsidian.hairline,
        paddingVertical: 16,
      }}
    >
      {cells.map((cell, index) => {
        const [figure, unit] = splitUnitSuffix(cell.value);
        const size = statValueSize(figure);
        return (
          <React.Fragment key={cell.key}>
            {index > 0 ? (
              <HairlineDivider vertical style={{ marginHorizontal: 12 }} />
            ) : null}
            <View
              testID={`${cellTestIDPrefix}-${cell.key}`}
              accessible
              accessibilityLabel={cell.accessibilityLabel}
              style={{ flex: cell.weight ?? 1, minWidth: 0, gap: 5 }}
            >
              <View style={{ flexDirection: "row", alignItems: "baseline" }}>
                <Text
                  selectable
                  numberOfLines={1}
                  style={{
                    fontFamily: fonts.monoBold,
                    fontSize: size,
                    lineHeight: 23,
                    fontVariant: ["tabular-nums"],
                    color: cell.color,
                    flexShrink: 1,
                  }}
                >
                  {figure}
                </Text>
                {unit ? (
                  <Text
                    style={{
                      fontFamily: fonts.mono,
                      fontSize: 11,
                      color: obsidian.ivorySubtle,
                      marginLeft: 1,
                    }}
                  >
                    {unit}
                  </Text>
                ) : null}
              </View>
              <Text
                numberOfLines={3}
                style={[typography.micro, { color: obsidian.ivorySubtle, letterSpacing: 1 }]}
              >
                {cell.label}
              </Text>
              {cell.caption ? (
                <Text
                  numberOfLines={2}
                  style={[typography.footnote, { fontSize: 12, lineHeight: 16, color: obsidian.ivorySubtle }]}
                >
                  {cell.caption}
                </Text>
              ) : null}
            </View>
          </React.Fragment>
        );
      })}
    </View>
  );
}
