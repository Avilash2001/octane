import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { HairlineDivider } from "@/components/hairline";
import { fonts, obsidian, typography } from "@/theme";
import type {
  BenchmarkTone,
  LiveReadout as LiveReadoutModel,
} from "@/view-models/log-fill-up-view-model";

export const BENCHMARK_TONE_COLOR: Record<BenchmarkTone, string> = {
  savings: obsidian.emerald,
  premium: obsidian.crimson,
  par: obsidian.ivory,
  neutral: obsidian.ivoryMuted,
};

/**
 * Pinned, oversized at-the-pump telemetry: Pump Unit Price as the hero, with the
 * Local Benchmark Price delta and the Interval distance beneath it.
 */
export function LiveReadout({
  readout,
  caption,
}: {
  readout: LiveReadoutModel;
  /** e.g. "Daily Creta • Petrol" */
  caption: string;
}) {
  const { pumpUnitPrice, benchmark, interval } = readout;

  return (
    <View
      testID="log-fill-up-readout"
      style={{
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 14,
        gap: 12,
        backgroundColor: obsidian.canvasElevated,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderColor: obsidian.hairline,
      }}
    >
      <View testID="readout-pump-unit-price" style={{ gap: 2 }}>
        <Text style={[typography.micro, { color: obsidian.ivorySubtle }]}>
          Pump Unit Price
        </Text>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
          <Text
            accessibilityLiveRegion="polite"
            style={[
              typography.heroMetric,
              {
                color:
                  pumpUnitPrice.value === "--"
                    ? obsidian.ivorySubtle
                    : obsidian.champagne,
              },
            ]}
          >
            {pumpUnitPrice.value === "--" ? "—" : pumpUnitPrice.value}
          </Text>
          <Text style={[typography.metricSmall, { color: obsidian.ivoryMuted }]}>
            {pumpUnitPrice.unit}
          </Text>
        </View>
        <Text
          numberOfLines={1}
          style={[typography.caption, { color: obsidian.ivoryMuted }]}
        >
          {caption}
        </Text>
      </View>

      <View style={{ flexDirection: "row" }}>
        <View testID="readout-benchmark" style={{ flex: 1, gap: 2 }}>
          <Text style={[typography.micro, { color: obsidian.ivorySubtle }]}>
            Local Benchmark Price
          </Text>
          <Text style={[typography.metricSmall, { color: obsidian.ivory }]}>
            {benchmark?.priceLabel ?? "—"}
          </Text>
          {benchmark?.deltaLabel ? (
            <Text
              style={{
                fontFamily: fonts.monoBold,
                fontSize: 12,
                color: BENCHMARK_TONE_COLOR[benchmark.tone],
              }}
            >
              {benchmark.deltaLabel}
            </Text>
          ) : null}
        </View>
        <HairlineDivider vertical style={{ marginHorizontal: 14 }} />
        <View testID="readout-interval" style={{ flex: 1, gap: 2 }}>
          <Text style={[typography.micro, { color: obsidian.ivorySubtle }]}>
            Interval
          </Text>
          <Text
            style={[
              typography.metricSmall,
              { color: interval.value === "--" ? obsidian.ivorySubtle : obsidian.ivory },
            ]}
          >
            {interval.value === "--" ? "—" : interval.value}
          </Text>
          {interval.note ? (
            <Text style={[typography.footnote, { fontSize: 12, lineHeight: 16, color: obsidian.ivoryMuted }]}>
              {interval.note}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}
