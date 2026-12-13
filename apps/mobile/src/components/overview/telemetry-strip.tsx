import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { HairlineDivider } from "@/components/hairline";
import { obsidian, typography } from "@/theme";
import type { TelemetryCellModel } from "@/view-models/overview-view-model";

/**
 * Borderless 3-column hairline telemetry strip for the active Vehicle
 * (Total Spent, Local Benchmark Price, Cost / Distance).
 */
export function TelemetryStrip({
  cells,
  accent,
}: {
  cells: TelemetryCellModel[];
  accent: string;
}) {
  const toneColor: Record<TelemetryCellModel["tone"], string> = {
    ivory: obsidian.ivory,
    emerald: obsidian.emerald,
    accent,
  };

  return (
    <View
      testID="telemetry-strip"
      style={{
        marginHorizontal: 20,
        flexDirection: "row",
        borderTopWidth: StyleSheet.hairlineWidth,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderColor: obsidian.hairline,
        paddingVertical: 16,
      }}
    >
      {cells.map((cell, index) => (
        <React.Fragment key={cell.key}>
          {index > 0 ? (
            <HairlineDivider vertical style={{ marginHorizontal: 14 }} />
          ) : null}
          <View
            testID={`telemetry-${cell.key}`}
            accessible
            accessibilityLabel={`${cell.label}: ${cell.value}`}
            style={{ flex: 1, gap: 4, justifyContent: "space-between" }}
          >
            <Text
              numberOfLines={2}
              style={[typography.micro, { color: obsidian.ivorySubtle, letterSpacing: 1.2 }]}
            >
              {cell.label}
            </Text>
            <Text
              selectable
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              style={[typography.metricSmall, { color: toneColor[cell.tone] }]}
            >
              {cell.value}
            </Text>
          </View>
        </React.Fragment>
      ))}
    </View>
  );
}
