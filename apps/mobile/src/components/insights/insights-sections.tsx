import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { HairlineDivider } from "@/components/hairline";
import { fonts, obsidian, typography } from "@/theme";
import type {
  BenchmarkQuoteRowModel,
  FuelVariantRowModel,
  PumpVsBenchmarkModel,
  SummaryCellModel,
} from "@/view-models/insights-view-model";

const TABULAR = { fontVariant: ["tabular-nums" as const] };

/** Micro-caps section label with an optional trailing control. */
export function InsightsSectionLabel({
  title,
  trailing,
}: {
  title: string;
  trailing?: React.ReactNode;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        minHeight: 32,
      }}
    >
      <Text
        accessibilityRole="header"
        style={[typography.micro, { color: obsidian.ivorySubtle, letterSpacing: 2 }]}
      >
        {title}
      </Text>
      {trailing}
    </View>
  );
}

/** Borderless 3-column hairline strip: cadence, daily burn, since last Fill-Up. */
export function CadenceSummary({ cells }: { cells: SummaryCellModel[] }) {
  return (
    <View
      testID="cadence-summary"
      style={{
        flexDirection: "row",
        borderTopWidth: StyleSheet.hairlineWidth,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderColor: obsidian.hairline,
        paddingVertical: 16,
      }}
    >
      {cells.map((cell, index) => (
        <React.Fragment key={cell.key}>
          {index > 0 ? <HairlineDivider vertical style={{ marginHorizontal: 14 }} /> : null}
          <View
            testID={`summary-${cell.key}`}
            accessible
            accessibilityLabel={`${cell.label}: ${cell.value}, ${cell.caption}`}
            style={{ flex: 1, gap: 4 }}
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
              style={[typography.metricSmall, { color: obsidian.ivory }]}
            >
              {cell.value}
            </Text>
            <Text numberOfLines={1} style={[typography.caption, { color: obsidian.ivorySubtle }]}>
              {cell.caption}
            </Text>
          </View>
        </React.Fragment>
      ))}
    </View>
  );
}

/** Lifetime Pump Unit Price vs Local Benchmark Price verdict line. */
export function PumpVsBenchmark({ model }: { model: PumpVsBenchmarkModel }) {
  const color = model.tone === "saving" ? obsidian.emerald : obsidian.crimson;
  return (
    <View testID="pump-vs-benchmark" style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
        <Text
          selectable
          style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: 32, color, ...TABULAR }}
        >
          {model.headline}
        </Text>
        <Text style={[typography.caption, { color: obsidian.ivorySubtle }]}>{model.fillsLabel}</Text>
      </View>
      <Text style={[typography.caption, { color: obsidian.ivoryMuted, ...TABULAR }]}>
        {model.detail}
      </Text>
    </View>
  );
}

/** Hairline-separated Fuel Variant rows: fills, volume, avg Pump Unit Price. */
export function FuelVariantBreakdown({ rows }: { rows: FuelVariantRowModel[] }) {
  return (
    <View testID="fuel-variant-breakdown">
      {rows.map((row, index) => (
        <View key={row.variant}>
          {index > 0 ? <HairlineDivider /> : null}
          <View
            testID={`fuel-variant-${row.variant}`}
            accessible
            accessibilityLabel={`${row.label}: ${row.fillCountLabel}, ${row.volumeLabel}, average Pump Unit Price ${row.avgPumpUnitPriceLabel}${row.economyLabel ? `, ${row.economyLabel}` : ""}`}
            style={{ paddingVertical: 14, gap: 10 }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ width: 3, alignSelf: "stretch", borderRadius: 2, backgroundColor: row.color }} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[typography.headline, { color: obsidian.ivory }]}>{row.label}</Text>
                <Text style={[typography.caption, { color: obsidian.ivorySubtle, ...TABULAR }]}>
                  {row.fillCountLabel} · {row.volumeLabel}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end", gap: 3 }}>
                <Text selectable style={[typography.metricSmall, { fontSize: 15, color: obsidian.ivory }]}>
                  {row.avgPumpUnitPriceLabel}
                </Text>
                <Text style={[typography.caption, { color: row.economyLabel ? obsidian.emerald : obsidian.ivorySubtle, ...TABULAR }]}>
                  {row.economyLabel ?? "no Interval yet"}
                </Text>
              </View>
            </View>
            {/* Share of total volume */}
            <View style={{ height: 2, borderRadius: 1, backgroundColor: obsidian.hairline, marginLeft: 15 }}>
              <View
                style={{
                  height: 2,
                  borderRadius: 1,
                  width: `${Math.round(row.volumeShare * 100)}%`,
                  backgroundColor: row.color,
                  opacity: 0.7,
                }}
              />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Local Benchmark Price per Fuel Variant, as hairline rows. */
export function BenchmarkQuoteList({
  rows,
  testID = "benchmark-quotes",
}: {
  rows: BenchmarkQuoteRowModel[];
  testID?: string;
}) {
  if (rows.length === 0) {
    return (
      <Text style={[typography.body, { color: obsidian.ivoryMuted, paddingVertical: 12 }]}>
        Local Benchmark Prices load once your region is set.
      </Text>
    );
  }
  return (
    <View testID={testID}>
      {rows.map((row, index) => (
        <View key={row.variant}>
          {index > 0 ? <HairlineDivider /> : null}
          <View
            testID={`${testID}-${row.variant}`}
            accessible
            accessibilityLabel={`${row.label} Local Benchmark Price ${row.priceLabel}, ${row.sourceLabel}`}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 }}
          >
            <Text
              style={{
                fontFamily: fonts.monoBold,
                fontSize: 10,
                letterSpacing: 0.8,
                color: row.color,
                minWidth: 34,
              }}
            >
              {row.gradeTag}
            </Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.subhead, { color: obsidian.ivory }]}>{row.label}</Text>
              <Text style={[typography.caption, { color: obsidian.ivorySubtle }]}>{row.sourceLabel}</Text>
            </View>
            <Text selectable style={[typography.metricSmall, { fontSize: 15, color: obsidian.ivory }]}>
              {row.priceLabel}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}
