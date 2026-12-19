import { TriangleAlert } from "lucide-react-native";
import React from "react";
import { Text, View } from "react-native";
import { HairlineDivider } from "@/components/hairline";
import { StatStrip } from "@/components/stat-strip";
import { fonts, obsidian, typography } from "@/theme";
import type {
  BenchmarkQuoteRowModel,
  DriftNoteModel,
  EconomyRangeReadoutModel,
  FuelVariantRowModel,
  GaugeCurveModel,
  PricesCheckedModel,
  PumpVsBenchmarkModel,
  RidingVariationModel,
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
        numberOfLines={2}
        style={[
          typography.micro,
          { color: obsidian.ivorySubtle, letterSpacing: 1.8, flexShrink: 1 },
        ]}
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
    <StatStrip
      testID="cadence-summary"
      cellTestIDPrefix="summary"
      cells={cells.map((cell) => ({
        key: cell.key,
        label: cell.label,
        value: cell.value,
        caption: cell.caption,
        color: obsidian.ivory,
        accessibilityLabel: `${cell.label}: ${cell.value}, ${cell.caption}`,
      }))}
    />
  );
}

/**
 * The Economy Range headline over the Fuel Economy chart: "42 km/L ± 3",
 * "30–50 km/L · learning · 3 fills", or the Model Profile's claim, greyed.
 */
export function EconomyRangeReadout({ model }: { model: EconomyRangeReadoutModel }) {
  return (
    <View
      testID="economy-range-readout"
      accessible
      accessibilityLabel={model.accessibilityLabel}
      style={{ gap: 4 }}
    >
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
        <Text
          selectable
          numberOfLines={1}
          style={{
            fontFamily: fonts.display,
            fontSize: 30,
            lineHeight: 36,
            color: model.muted ? obsidian.ivorySubtle : obsidian.ivory,
            ...TABULAR,
          }}
        >
          {model.value}
        </Text>
        <Text style={[typography.caption, { color: model.muted ? obsidian.ivorySubtle : obsidian.emerald }]}>
          {model.unit}
        </Text>
        {model.spread ? (
          <Text style={[typography.caption, { color: obsidian.ivoryMuted, ...TABULAR }]}>
            {model.spread}
          </Text>
        ) : null}
      </View>
      {model.note ? (
        <Text style={[typography.caption, { color: obsidian.ivorySubtle }]}>{model.note}</Text>
      ) : null}
    </View>
  );
}

/**
 * Drift: "Economy down ~12% since October: tyre pressure, chain or air filter
 * worth a look", flagged in champagne. A rise reads quietly in emerald.
 */
export function DriftNote({ model }: { model: DriftNoteModel }) {
  const drift = model.tone === "warning";
  const color = drift ? obsidian.champagne : obsidian.emerald;
  return (
    <View
      testID="drift-note"
      accessible
      accessibilityLabel={`${model.title}: ${model.text}`}
      style={{ gap: 6 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {drift ? (
          <TriangleAlert testID="drift-note-warning" size={12} color={color} strokeWidth={2.2} />
        ) : null}
        <Text style={[typography.caption, { color }]}>{model.title}</Text>
        <Text style={[typography.caption, { color: obsidian.ivoryMuted, ...TABULAR }]}>
          {model.headline}
        </Text>
      </View>
      <Text style={[typography.footnote, { color: drift ? obsidian.ivory : obsidian.ivoryMuted }]}>
        {model.text}
      </Text>
    </View>
  );
}

/** "Your riding varies about ±12%", with what that means under it. */
export function RidingVariationNote({ model }: { model: RidingVariationModel }) {
  return (
    <View
      testID="riding-variation"
      accessible
      accessibilityLabel={model.accessibilityLabel}
      style={{ gap: 4, paddingVertical: 10 }}
    >
      <Text style={[typography.subhead, { color: obsidian.ivory, ...TABULAR }]}>{model.text}</Text>
      <Text style={[typography.caption, { color: obsidian.ivorySubtle }]}>{model.caption}</Text>
    </View>
  );
}

/**
 * The Gauge Curve as hairline rows, top mark first as the gauge drains:
 * "Top bar ≈ 0.7 L", "Middle bar ≈ 1.4 L", then what Reserve leaves.
 */
export function GaugeCurveList({ model }: { model: GaugeCurveModel }) {
  const rows = model.reserve ? [...model.rows, model.reserve] : model.rows;
  return (
    <View testID="gauge-curve" accessible accessibilityLabel={model.accessibilityLabel}>
      <Text style={[typography.caption, { color: obsidian.ivorySubtle, paddingVertical: 10 }]}>
        {model.caption}
      </Text>
      {rows.map((row, index) => (
        <View key={row.key}>
          {index > 0 ? <HairlineDivider /> : null}
          <View
            testID={`gauge-curve-${row.key}`}
            style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 40 }}
          >
            <Text
              style={[
                typography.subhead,
                { color: row.key === "reserve" ? obsidian.champagne : obsidian.ivory },
              ]}
            >
              {row.label}
            </Text>
            <Text selectable style={[typography.metricSmall, { fontSize: 15, color: obsidian.ivory }]}>
              {row.volumeLabel}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Lifetime Pump Unit Price vs Local Benchmark Price verdict line. */
export function PumpVsBenchmark({ model }: { model: PumpVsBenchmarkModel }) {
  const color = model.tone === "saving" ? obsidian.emerald : obsidian.crimson;
  return (
    <View testID="pump-vs-benchmark" style={{ gap: 8 }}>
      <Text
          selectable
          numberOfLines={1}
          style={{
            fontFamily: fonts.display,
            fontSize: 30,
            lineHeight: 36,
            color,
            ...TABULAR,
          }}
        >
          {model.headline}
      </Text>
      <Text style={[typography.footnote, { color: obsidian.ivoryMuted, ...TABULAR }]}>
        {model.detail}
      </Text>
      <Text style={[typography.caption, { color: obsidian.ivorySubtle }]}>
        {model.fillsLabel}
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
            accessibilityLabel={`${row.label}: ${row.fillCountLabel}, ${row.volumeLabel}, average Pump Unit Price ${row.avgPumpUnitPriceLabel}`}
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
              <Text selectable style={[typography.metricSmall, { fontSize: 15, color: obsidian.ivory }]}>
                {row.avgPumpUnitPriceLabel}
              </Text>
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
            accessibilityLabel={`${row.label} Local Benchmark Price ${row.priceLabel}, ${row.sourceAccessibilityLabel}`}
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
              <Text
                testID={`${testID}-${row.variant}-source`}
                style={[typography.caption, { color: obsidian.ivorySubtle }]}
              >
                {row.sourceLabel}
              </Text>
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

/**
 * "Prices checked 11 Dec · Source: PPAC" under the benchmark, or a champagne
 * warning once the Rate Sheet in use is over a week old.
 */
export function PricesCheckedLine({
  model,
  testID = "prices-checked",
}: {
  model: PricesCheckedModel;
  testID?: string;
}) {
  const stale = model.tone === "stale";
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole={stale ? "alert" : "text"}
      accessibilityLabel={model.accessibilityLabel}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 10 }}
    >
      {stale ? (
        <TriangleAlert
          testID={`${testID}-warning`}
          size={12}
          color={obsidian.champagne}
          strokeWidth={2.2}
        />
      ) : null}
      <Text
        style={[
          typography.caption,
          { color: stale ? obsidian.champagne : obsidian.ivorySubtle, flexShrink: 1 },
        ]}
      >
        {model.text}
      </Text>
    </View>
  );
}
