import { router } from "expo-router";
import React from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  BenchmarkQuoteList,
  CadenceSummary,
  FuelVariantBreakdown,
  InsightsSectionLabel,
  PumpVsBenchmark,
} from "@/components/insights/insights-sections";
import { ScrubberChart } from "@/components/insights/scrubber-chart";
import { SelectorPills } from "@/components/log-fill-up/selector-pills";
import { NeoPopButton } from "@/components/neo-pop-button";
import { TopStatusPills } from "@/components/top-status-pills";
import { useOctaneStore } from "@/state/octane-store";
import { obsidian, typography } from "@/theme";
import {
  buildBenchmarkQuoteRows,
  buildCadenceSummary,
  buildEconomySeries,
  buildFuelVariantBreakdown,
  buildPumpVsBenchmark,
  buildSpendSeries,
} from "@/view-models/insights-view-model";

const GUTTER = 20;

/** Insights: Bézier scrubber charts, Fuel Variant breakdown, benchmarks. */
export default function InsightsScreen() {
  const insets = useSafeAreaInsets();
  const {
    vehicles,
    activeVehicle,
    activeVehicleAnalytics: analytics,
    location,
    localQuotes,
    syncState,
    selectVehicle,
  } = useOctaneStore();

  const model = React.useMemo(() => {
    if (!activeVehicle || !analytics) return null;
    return {
      summary: buildCadenceSummary(activeVehicle, analytics),
      economy: buildEconomySeries(activeVehicle, analytics.intervals),
      spend: buildSpendSeries(activeVehicle, analytics.spendByMonth),
      variants: buildFuelVariantBreakdown(activeVehicle, analytics),
      pumpVsBenchmark: buildPumpVsBenchmark(activeVehicle, analytics),
    };
  }, [activeVehicle, analytics]);

  const volumeUnit = activeVehicle?.volumeUnit ?? "L";
  const quoteRows = React.useMemo(
    () => buildBenchmarkQuoteRows(volumeUnit, localQuotes),
    [volumeUnit, localQuotes]
  );

  const vehicleOptions = React.useMemo(
    () => vehicles.map((v) => ({ id: v.id, label: v.name })),
    [vehicles]
  );

  // Remount charts when the Vehicle or its data changes so the scrubber resets
  // to the latest point.
  const chartKey = `${activeVehicle?.id ?? "none"}-${analytics?.fillUpCount ?? 0}`;

  return (
    <View style={{ flex: 1, backgroundColor: obsidian.canvas }}>
      <ScrollView
        testID="insights-scroll"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingTop: insets.top + 14,
          paddingBottom: insets.bottom + 128,
          gap: 28,
        }}
      >
        <View
          style={{
            paddingHorizontal: GUTTER,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
          }}
        >
          <Text
            accessibilityRole="header"
            style={[typography.editorialHeadline, { fontSize: 32, lineHeight: 38, color: obsidian.ivory }]}
          >
            Insights
          </Text>
          <TopStatusPills locationLabel={location.regionLabel} syncState={syncState} />
        </View>

        {vehicleOptions.length > 1 && activeVehicle ? (
          <SelectorPills
            options={vehicleOptions}
            selectedId={activeVehicle.id}
            onSelect={selectVehicle}
            testIDPrefix="insights-vehicle"
            accessibilityLabel="Vehicle"
          />
        ) : null}

        {activeVehicle && model ? (
          <>
            <View style={{ paddingHorizontal: GUTTER }}>
              <CadenceSummary cells={model.summary} />
            </View>

            <View style={{ paddingHorizontal: GUTTER, gap: 8 }}>
              <InsightsSectionLabel title="Fuel Economy" />
              <ScrubberChart
                key={`economy-${chartKey}`}
                kind="curve"
                testID="economy-chart"
                title="Fuel Economy by Interval"
                series={model.economy}
                accent={obsidian.emerald}
                minPoints={2}
                emptyMessage="Log 3 Fill-Ups on this Vehicle to draw its Fuel Economy curve."
              />
            </View>

            <View style={{ paddingHorizontal: GUTTER, gap: 8 }}>
              <InsightsSectionLabel title="Monthly Spend" />
              <ScrubberChart
                key={`spend-${chartKey}`}
                kind="bars"
                testID="spend-chart"
                title="Monthly Spend"
                series={model.spend}
                accent={obsidian.champagne}
                emptyMessage="Monthly Spend appears once a Fill-Up is logged."
              />
            </View>

            {model.pumpVsBenchmark ? (
              <View style={{ paddingHorizontal: GUTTER, gap: 8 }}>
                <InsightsSectionLabel title="Pump Unit Price vs Local Benchmark Price" />
                <PumpVsBenchmark model={model.pumpVsBenchmark} />
              </View>
            ) : null}

            {model.variants.length > 0 ? (
              <View style={{ paddingHorizontal: GUTTER }}>
                <InsightsSectionLabel title="Fuel Variant Breakdown" />
                <FuelVariantBreakdown rows={model.variants} />
              </View>
            ) : null}
          </>
        ) : (
          <View testID="insights-empty" style={{ paddingHorizontal: GUTTER, gap: 16 }}>
            <Text style={[typography.body, { color: obsidian.ivoryMuted }]}>
              Add a Vehicle and log Fill-Ups to unlock Fuel Economy curves,
              Monthly Spend and your Fuel Variant breakdown.
            </Text>
            <NeoPopButton
              testID="insights-add-vehicle"
              label="Add Vehicle"
              onPress={() => router.push("/add-vehicle")}
            />
          </View>
        )}

        <View style={{ paddingHorizontal: GUTTER }}>
          <InsightsSectionLabel
            title={`Local Benchmark Price · per ${volumeUnit}`}
            trailing={
              <Pressable
                testID="insights-change-benchmark"
                accessibilityRole="button"
                accessibilityLabel="Change benchmark city"
                onPress={() => router.push("/benchmark-selector")}
                hitSlop={{ left: 12, right: 12 }}
                style={{ minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "flex-end" }}
              >
                <Text style={[typography.caption, { color: obsidian.champagne }]}>Change →</Text>
              </Pressable>
            }
          />
          <BenchmarkQuoteList rows={quoteRows} />
        </View>
      </ScrollView>
    </View>
  );
}
