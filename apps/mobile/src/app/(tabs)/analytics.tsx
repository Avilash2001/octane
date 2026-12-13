import {
  FUEL_VARIANTS,
  INDIAN_CITY_FUEL_RATES,
  formatCurrency,
  formatEconomyUnit,
  formatElapsed,
} from "@octane/core";
import { MapPin, RefreshCw } from "lucide-react-native";
import React from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  EconomyTrendChart,
  MonthlySpendChart,
} from "@/components/telemetry-charts";
import { TopStatusPills } from "@/components/top-status-pills";
import {
  OctaneCard,
  SectionHeader,
  VehiclePillStrip,
} from "@/components/ui-primitives";
import { useOctaneStore } from "@/state/octane-store";
import { radius, spacing, typography, useOctaneColors } from "@/theme";

export default function AnalyticsScreen() {
  const colors = useOctaneColors();
  const insets = useSafeAreaInsets();
  const {
    vehicles,
    activeVehicle,
    activeVehicleAnalytics,
    fleetAnalytics,
    location,
    localQuotes,
    isRefreshingPrices,
    syncState,
    selectVehicle,
    refreshLocalPrices,
    selectIndianCity,
  } = useOctaneStore();

  const econUnit = activeVehicle
    ? formatEconomyUnit(activeVehicle.distanceUnit, activeVehicle.volumeUnit)
    : "km/L";

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingTop: insets.top + spacing.md,
          paddingHorizontal: spacing.lg,
          paddingBottom: 118,
          gap: spacing.lg,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: spacing.md,
          }}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[typography.title, { color: colors.textPrimary }]}>
              Telemetry & Local Prices
            </Text>
            <Text style={[typography.subhead, { color: colors.textSecondary }]}>
              Efficiency curves, elapsed cadence, and regional pump benchmarks
            </Text>
          </View>
          <TopStatusPills
            locationLabel={location.regionLabel}
            syncState={syncState}
            onRefreshPrices={() => void refreshLocalPrices(true)}
          />
        </View>

        {vehicles.length > 0 ? (
          <VehiclePillStrip
            vehicles={vehicles}
            activeVehicleId={activeVehicle?.id ?? null}
            onSelect={selectVehicle}
          />
        ) : null}

        {activeVehicle && activeVehicleAnalytics ? (
          <>
            {/* Key Elapsed & Burn Rate Telemetry */}
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              <OctaneCard style={{ flex: 1, gap: 4 }}>
                <Text style={[typography.caption, { color: colors.textMuted }]}>
                  Avg Fill Cadence
                </Text>
                <Text
                  selectable
                  style={[typography.metricSmall, { color: colors.textPrimary }]}
                >
                  {activeVehicleAnalytics.averageDaysBetweenFills !== null
                    ? `${activeVehicleAnalytics.averageDaysBetweenFills.toFixed(1)} days`
                    : "--"}
                </Text>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  {activeVehicleAnalytics.timeSinceLastFillMs !== null
                    ? `Last: ${formatElapsed(activeVehicleAnalytics.timeSinceLastFillMs)}`
                    : "Need 2+ fills"}
                </Text>
              </OctaneCard>

              <OctaneCard style={{ flex: 1, gap: 4 }}>
                <Text style={[typography.caption, { color: colors.textMuted }]}>
                  Daily Fuel Burn
                </Text>
                <Text
                  selectable
                  style={[typography.metricSmall, { color: colors.accent }]}
                >
                  {activeVehicleAnalytics.averageCostPerDay !== null
                    ? formatCurrency(
                        activeVehicleAnalytics.averageCostPerDay,
                        activeVehicle.currency
                      )
                    : "--"}
                </Text>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  per day elapsed
                </Text>
              </OctaneCard>
            </View>

            {/* Economy Curve */}
            <View style={{ gap: spacing.sm }}>
              <SectionHeader title="Fuel Economy Curve" />
              <OctaneCard>
                <EconomyTrendChart
                  intervals={activeVehicleAnalytics.intervals}
                  economyUnit={econUnit}
                />
              </OctaneCard>
            </View>

            {/* Monthly Spend */}
            <View style={{ gap: spacing.sm }}>
              <SectionHeader title="Monthly Fuel Spend" />
              <OctaneCard>
                <MonthlySpendChart
                  months={activeVehicleAnalytics.spendByMonth}
                  currency={activeVehicle.currency}
                />
              </OctaneCard>
            </View>

            {/* Pump vs Local Market Summary */}
            {activeVehicleAnalytics.localPriceInsight ? (
              <OctaneCard style={{ gap: spacing.sm }}>
                <SectionHeader title="Your Pump Price vs Local Market" />
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "baseline",
                  }}
                >
                  <Text
                    selectable
                    style={[
                      typography.title,
                      {
                        color:
                          activeVehicleAnalytics.localPriceInsight.netSavings >= 0
                            ? colors.emerald
                            : colors.accent,
                        fontVariant: ["tabular-nums"],
                      },
                    ]}
                  >
                    {activeVehicleAnalytics.localPriceInsight.netSavings >= 0
                      ? `Saved ${formatCurrency(
                          activeVehicleAnalytics.localPriceInsight.netSavings,
                          activeVehicle.currency
                        )}`
                      : `+${formatCurrency(
                          Math.abs(
                            activeVehicleAnalytics.localPriceInsight.netSavings
                          ),
                          activeVehicle.currency
                        )} over avg`}
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.textSecondary },
                    ]}
                  >
                    {activeVehicleAnalytics.localPriceInsight.fillsWithBenchmark}{" "}
                    benchmarked fills
                  </Text>
                </View>
                <Text
                  style={[typography.subhead, { color: colors.textSecondary }]}
                >
                  Your avg:{" "}
                  {formatCurrency(
                    activeVehicleAnalytics.localPriceInsight.avgUserPricePerUnit,
                    activeVehicle.currency
                  )}
                  /{activeVehicle.volumeUnit} vs Local avg:{" "}
                  {formatCurrency(
                    activeVehicleAnalytics.localPriceInsight.avgLocalPricePerUnit,
                    activeVehicle.currency
                  )}
                  /{activeVehicle.volumeUnit}
                </Text>
              </OctaneCard>
            ) : null}

            {/* Fuel Variant Breakdown */}
            {activeVehicleAnalytics.variantBreakdown.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <SectionHeader title="By Fuel Variant Used" />
                <OctaneCard style={{ gap: spacing.md }}>
                  {activeVehicleAnalytics.variantBreakdown.map((vb) => (
                    <View
                      key={vb.variant}
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <View style={{ gap: 2 }}>
                        <Text
                          style={[
                            typography.headline,
                            { color: colors.textPrimary },
                          ]}
                        >
                          {vb.label}
                        </Text>
                        <Text
                          style={[
                            typography.caption,
                            { color: colors.textSecondary },
                          ]}
                        >
                          {vb.fillCount} fills • {vb.totalFuel.toFixed(1)}{" "}
                          {activeVehicle.volumeUnit}
                        </Text>
                      </View>
                      <View style={{ alignItems: "flex-end", gap: 2 }}>
                        <Text
                          selectable
                          style={[
                            typography.subhead,
                            {
                              color: colors.textPrimary,
                              fontWeight: "700",
                              fontVariant: ["tabular-nums"],
                            },
                          ]}
                        >
                          {formatCurrency(
                            vb.avgPricePerUnit,
                            activeVehicle.currency
                          )}
                          /{activeVehicle.volumeUnit}
                        </Text>
                        <Text
                          style={[
                            typography.caption,
                            {
                              color: colors.emerald,
                              fontVariant: ["tabular-nums"],
                            },
                          ]}
                        >
                          {vb.avgEconomy !== null
                            ? `${vb.avgEconomy.toFixed(1)} ${econUnit}`
                            : "Baseline"}
                        </Text>
                      </View>
                    </View>
                  ))}
                </OctaneCard>
              </View>
            ) : null}
          </>
        ) : (
          <OctaneCard style={{ gap: spacing.xs }}>
            <Text style={[typography.headline, { color: colors.textPrimary }]}>
              Fleet Summary
            </Text>
            <Text style={[typography.body, { color: colors.textSecondary }]}>
              Add a vehicle and log refueling stops to view efficiency curves,
              monthly spend, and per-variant telemetry. Total fleet fills:{" "}
              {fleetAnalytics.totalFillUps}.
            </Text>
          </OctaneCard>
        )}

        {/* Regional Fuel Variant Price Radar */}
        <View style={{ gap: spacing.sm }}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <SectionHeader title={`Local Pump Radar (${location.regionLabel})`} />
            <Pressable
              accessibilityRole="button"
              onPress={() => void refreshLocalPrices(true)}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: spacing.sm,
                paddingVertical: spacing.xs,
                opacity: pressed || isRefreshingPrices ? 0.6 : 1,
              })}
            >
              <RefreshCw size={13} color={colors.accent} />
              <Text style={[typography.caption, { color: colors.accent }]}>
                {isRefreshingPrices ? "Updating..." : "Detect GPS"}
              </Text>
            </Pressable>
          </View>

          <OctaneCard style={{ gap: spacing.md }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.sm,
              }}
            >
              <MapPin size={15} color={colors.emerald} />
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                Indian pump rates per {activeVehicle?.volumeUnit ?? "L"} (or kg
                for CNG) in {location.regionLabel}:
              </Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.xs }}
            >
              {INDIAN_CITY_FUEL_RATES.map((c) => {
                const active = location.regionLabel
                  .toLowerCase()
                  .includes(c.city.toLowerCase());
                return (
                  <Pressable
                    key={c.city}
                    onPress={() => void selectIndianCity(c.city)}
                    style={{
                      minHeight: 36,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.xs,
                      borderRadius: radius.full,
                      backgroundColor: active
                        ? colors.emeraldSoft
                        : colors.surfaceMuted,
                      borderWidth: 1,
                      borderColor: active ? colors.emerald : colors.border,
                      justifyContent: "center",
                    }}
                  >
                    <Text
                      style={[
                        typography.caption,
                        {
                          color: active ? colors.emerald : colors.textSecondary,
                          fontWeight: active ? "700" : "500",
                        },
                      ]}
                    >
                      {c.city}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={{ gap: spacing.sm }}>
              {FUEL_VARIANTS.map((meta) => {
                const quote = localQuotes[meta.id];
                if (!quote) return null;
                return (
                  <View
                    key={meta.id}
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      paddingVertical: spacing.xs,
                      borderBottomWidth: 1,
                      borderBottomColor: colors.border,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: spacing.sm,
                      }}
                    >
                      <View
                        style={{
                          minWidth: 42,
                          paddingHorizontal: spacing.sm,
                          paddingVertical: 3,
                          borderRadius: radius.sm,
                          backgroundColor: colors.surfaceMuted,
                          alignItems: "center",
                        }}
                      >
                        <Text
                          style={[
                            typography.caption,
                            { color: meta.accentColor, fontWeight: "700" },
                          ]}
                        >
                          {meta.gradeTag}
                        </Text>
                      </View>
                      <View>
                        <Text
                          style={[
                            typography.subhead,
                            { color: colors.textPrimary, fontWeight: "600" },
                          ]}
                        >
                          {meta.label}
                        </Text>
                        <Text
                          style={[
                            typography.caption,
                            { color: colors.textMuted },
                          ]}
                        >
                          {quote.source === "community-cache"
                            ? "Local user logs"
                            : quote.source === "live-api"
                              ? "Live market feed"
                              : "Regional estimate"}
                        </Text>
                      </View>
                    </View>

                    <Text
                      selectable
                      style={[
                        typography.headline,
                        {
                          color: colors.textPrimary,
                          fontVariant: ["tabular-nums"],
                        },
                      ]}
                    >
                      {formatCurrency(quote.pricePerDisplayUnit, quote.currency)}
                    </Text>
                  </View>
                );
              })}
            </View>
          </OctaneCard>
        </View>
      </ScrollView>
    </View>
  );
}
