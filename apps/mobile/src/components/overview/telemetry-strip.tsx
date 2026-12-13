import React from "react";
import { View } from "react-native";
import { StatStrip } from "@/components/stat-strip";
import { obsidian } from "@/theme";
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
    <View style={{ marginHorizontal: 20 }}>
      <StatStrip
        testID="telemetry-strip"
        cellTestIDPrefix="telemetry"
        cells={cells.map((cell) => {
          const isBenchmark = cell.key === "localBenchmarkPrice";
          return {
            key: cell.key,
            // The per-unit suffix on the figure already reads as a price, so the
            // strip shows "Local Benchmark" on one line; screen readers keep
            // the full glossary term.
            label: isBenchmark ? "Local Benchmark" : cell.label,
            value: cell.value,
            color: toneColor[cell.tone],
            accessibilityLabel: `${cell.label}: ${cell.value}`,
            weight: isBenchmark ? 1.3 : 0.85,
          };
        })}
      />
    </View>
  );
}
