import {
  formatCompactNumber,
  formatCurrency,
  formatEconomyUnit,
  formatElapsed,
  getFuelVariantMeta,
} from "@octane/core";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import {
  Clock,
  Droplets,
  Fuel,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react-native";
import React from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { OctaneLogo } from "@/components/octane-logo";
import {
  OctaneButton,
  OctaneCard,
  SectionHeader,
  VehiclePillStrip,
} from "@/components/ui-primitives";
import { useOctaneStore } from "@/state/octane-store";
import { radius, spacing, typography, useOctaneColors } from "@/theme";

export default function OverviewScreen() {
  const colors = useOctaneColors();
  const insets = useSafeAreaInsets();
  const {
    isHydrated,
    vehicles,
    fillUps,
    activeVehicle,
    activeVehicleAnalytics,
    fleetAnalytics,
    location,
    localQuotes,
    selectVehicle,
    deleteFillUp,
    loadSampleData,
    refreshLocalPrices,
  } = useOctaneStore();

  const vehicleFillUps = React.useMemo(() => {
    if (!activeVehicle) return [];
    return fillUps
      .filter((f) => f.vehicleId === activeVehicle.id && !f.deletedAt)
      .sort((a, b) => Date.parse(b.loggedAt) - Date.parse(a.loggedAt));
  }, [fillUps, activeVehicle]);

  const intervalByFillId = React.useMemo(() => {
    const map = new Map(
      (activeVehicleAnalytics?.intervals ?? []).map((iv) => [iv.fillUpId, iv])
    );
    return map;
  }, [activeVehicleAnalytics]);

  const activeQuote = activeVehicle
    ? localQuotes[activeVehicle.defaultFuelVariant]
    : undefined;

  const confirmDeleteFill = (fillId: string) => {
    if (process.env.EXPO_OS === "web") {
      void deleteFillUp(fillId);
      return;
    }
    Alert.alert("Remove Fill-Up?", "This entry will be removed from analytics.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => void deleteFillUp(fillId),
      },
    ]);
  };

  if (!isHydrated) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.canvas,
          alignItems: "center",
          justifyContent: "center",
          gap: spacing.md,
        }}
      >
        <OctaneLogo size={52} />
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingTop: insets.top + spacing.md,
          paddingHorizontal: spacing.lg,
          paddingBottom: 112,
          gap: spacing.lg,
        }}
      >
        {/* Brand Header + Location Chip */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <OctaneLogo size={34} />
            <View>
              <Text
                style={[
                  typography.title,
                  { color: colors.textPrimary, letterSpacing: -0.6 },
                ]}
              >
                Octane
              </Text>
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                Local-First Fuel Telemetry
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh local fuel prices using location"
            onPress={() => void refreshLocalPrices(true)}
            style={({ pressed }) => ({
              minHeight: 38,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.xs,
              borderRadius: radius.full,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.xs,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <MapPin size={14} color={colors.emerald} strokeWidth={2} />
            <Text
              numberOfLines={1}
              style={[
                typography.caption,
                { color: colors.textSecondary, maxWidth: 145 },
              ]}
            >
              {location.regionLabel}
            </Text>
          </Pressable>
        </View>

        {vehicles.length === 0 ? (
          /* Guided Empty State */
          <OctaneCard elevated style={{ gap: spacing.lg, padding: spacing.xl }}>
            <View style={{ gap: spacing.sm }}>
              <View
                style={{
                  alignSelf: "flex-start",
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.xs,
                  borderRadius: radius.full,
                  backgroundColor: colors.accentSoft,
                }}
              >
                <Text
                  style={[
                    typography.caption,
                    { color: colors.accent, fontWeight: "700" },
                  ]}
                >
                  ZERO SIGNUP REQUIRED
                </Text>
              </View>
              <Text style={[typography.title, { color: colors.textPrimary }]}>
                Track every drop, mile, and pump price.
              </Text>
              <Text style={[typography.body, { color: colors.textSecondary }]}>
                Add your car or motorcycle once, then log just fuel added, cost,
                and odometer at the pump. Octane calculates elapsed time, real
                economy, and local price savings automatically.
              </Text>
            </View>

            <View style={{ gap: spacing.sm }}>
              <OctaneButton
                title="Add Your First Vehicle"
                icon={<Plus size={18} color={colors.accentContrast} strokeWidth={2.4} />}
                onPress={() => router.push("/add-vehicle")}
              />
              <OctaneButton
                title="Explore with Sample Garage"
                variant="secondary"
                icon={<Sparkles size={17} color={colors.accent} strokeWidth={2} />}
                onPress={() => void loadSampleData()}
              />
            </View>
          </OctaneCard>
        ) : (
          <>
            {/* Multi-Vehicle Selector */}
            <VehiclePillStrip
              vehicles={vehicles}
              activeVehicleId={activeVehicle?.id ?? null}
              onSelect={selectVehicle}
              onAddVehicle={() => router.push("/add-vehicle")}
            />

            {activeVehicle && activeVehicleAnalytics ? (
              <>
                {/* Hero Telemetry Card */}
                <OctaneCard elevated style={{ gap: spacing.lg }}>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                    }}
                  >
                    <View style={{ gap: 2, flex: 1 }}>
                      <Text
                        style={[
                          typography.caption,
                          { color: colors.textSecondary, textTransform: "uppercase" },
                        ]}
                      >
                        {activeVehicle.makeModel || activeVehicle.name}
                      </Text>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "baseline",
                          gap: spacing.xs,
                        }}
                      >
                        <Text
                          selectable
                          style={[
                            typography.heroMetric,
                            { color: colors.textPrimary },
                          ]}
                        >
                          {activeVehicleAnalytics.averageFuelEconomy !== null
                            ? activeVehicleAnalytics.averageFuelEconomy.toFixed(1)
                            : "--"}
                        </Text>
                        <Text
                          style={[
                            typography.headline,
                            { color: colors.accent },
                          ]}
                        >
                          {formatEconomyUnit(
                            activeVehicle.distanceUnit,
                            activeVehicle.volumeUnit
                          )}
                        </Text>
                      </View>
                      <Text
                        style={[typography.caption, { color: colors.textMuted }]}
                      >
                        Measured average fuel economy
                      </Text>
                    </View>

                    {activeVehicleAnalytics.timeSinceLastFillMs !== null ? (
                      <View
                        style={{
                          paddingHorizontal: spacing.md,
                          paddingVertical: spacing.xs,
                          borderRadius: radius.full,
                          backgroundColor: colors.surfaceMuted,
                          borderWidth: 1,
                          borderColor: colors.border,
                          flexDirection: "row",
                          alignItems: "center",
                          gap: spacing.xs,
                        }}
                      >
                        <Clock size={13} color={colors.accent} strokeWidth={2} />
                        <Text
                          selectable
                          style={[
                            typography.caption,
                            {
                              color: colors.textPrimary,
                              fontVariant: ["tabular-nums"],
                            },
                          ]}
                        >
                          {formatElapsed(activeVehicleAnalytics.timeSinceLastFillMs)}{" "}
                          ago
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {/* Divider */}
                  <View style={{ height: 1, backgroundColor: colors.border }} />

                  {/* 3-Column Sub-metrics */}
                  <View style={{ flexDirection: "row", gap: spacing.md }}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={[typography.caption, { color: colors.textMuted }]}
                      >
                        Total Spent
                      </Text>
                      <Text
                        selectable
                        style={[
                          typography.metricSmall,
                          { color: colors.textPrimary },
                        ]}
                      >
                        {formatCurrency(
                          activeVehicleAnalytics.totalSpent,
                          activeVehicle.currency,
                          0
                        )}
                      </Text>
                    </View>

                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={[typography.caption, { color: colors.textMuted }]}
                      >
                        Avg / {activeVehicle.volumeUnit}
                      </Text>
                      <Text
                        selectable
                        style={[
                          typography.metricSmall,
                          { color: colors.textPrimary },
                        ]}
                      >
                        {activeVehicleAnalytics.averagePricePerUnit !== null
                          ? formatCurrency(
                              activeVehicleAnalytics.averagePricePerUnit,
                              activeVehicle.currency
                            )
                          : "--"}
                      </Text>
                    </View>

                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={[typography.caption, { color: colors.textMuted }]}
                      >
                        Cost / {activeVehicle.distanceUnit}
                      </Text>
                      <Text
                        selectable
                        style={[
                          typography.metricSmall,
                          { color: colors.emerald },
                        ]}
                      >
                        {activeVehicleAnalytics.averageCostPerDistance !== null
                          ? formatCurrency(
                              activeVehicleAnalytics.averageCostPerDistance,
                              activeVehicle.currency,
                              3
                            )
                          : "--"}
                      </Text>
                    </View>
                  </View>
                </OctaneCard>

                {/* Local Benchmark Strip */}
                {activeQuote ? (
                  <OctaneCard
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      paddingVertical: spacing.md,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, flex: 1 }}>
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: radius.md,
                          backgroundColor: colors.emeraldSoft,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Droplets size={18} color={colors.emerald} strokeWidth={2} />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text
                          style={[
                            typography.subhead,
                            { color: colors.textPrimary, fontWeight: "600" },
                          ]}
                        >
                          Local {getFuelVariantMeta(activeVehicle.defaultFuelVariant).shortLabel} Price
                        </Text>
                        <Text
                          style={[typography.caption, { color: colors.textSecondary }]}
                        >
                          {location.regionLabel} •{" "}
                          {activeQuote.source === "community-cache"
                            ? "Your local logs"
                            : activeQuote.source === "live-api"
                              ? "Live market feed"
                              : "Regional index"}
                        </Text>
                      </View>
                    </View>

                    <Text
                      selectable
                      style={[
                        typography.metricSmall,
                        { color: colors.emerald },
                      ]}
                    >
                      {formatCurrency(
                        activeQuote.pricePerDisplayUnit,
                        activeQuote.currency
                      )}
                      /{activeVehicle.volumeUnit}
                    </Text>
                  </OctaneCard>
                ) : null}

                {/* Insights Carousel / Cards */}
                {fleetAnalytics.insights.length > 0 ? (
                  <View style={{ gap: spacing.sm }}>
                    <SectionHeader
                      title="Live Insights"
                      actionLabel="Deep Dive"
                      onAction={() => router.push("/(tabs)/analytics")}
                    />
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ gap: spacing.md }}
                    >
                      {fleetAnalytics.insights.map((ins) => {
                        const toneColor =
                          ins.tone === "positive"
                            ? colors.emerald
                            : ins.tone === "warning"
                              ? colors.accent
                              : colors.sky;
                        return (
                          <OctaneCard
                            key={ins.id}
                            style={{ width: 230, gap: spacing.xs }}
                          >
                            <View
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                justifyContent: "space-between",
                              }}
                            >
                              <Text
                                style={[
                                  typography.caption,
                                  { color: toneColor, fontWeight: "700" },
                                ]}
                              >
                                {ins.title}
                              </Text>
                              {ins.tone === "positive" ? (
                                <TrendingUp size={14} color={toneColor} />
                              ) : (
                                <TrendingDown size={14} color={toneColor} />
                              )}
                            </View>
                            <Text
                              selectable
                              style={[
                                typography.metricSmall,
                                { color: colors.textPrimary },
                              ]}
                            >
                              {ins.metric}
                            </Text>
                            <Text
                              numberOfLines={3}
                              style={[
                                typography.caption,
                                { color: colors.textSecondary, lineHeight: 17 },
                              ]}
                            >
                              {ins.detail}
                            </Text>
                          </OctaneCard>
                        );
                      })}
                    </ScrollView>
                  </View>
                ) : null}

                {/* Recent Fill-Ups */}
                <View style={{ gap: spacing.sm }}>
                  <SectionHeader
                    title={`Refueling Log (${vehicleFillUps.length})`}
                    actionLabel="+ Log Fill"
                    onAction={() => router.push("/add-fillup")}
                  />

                  {vehicleFillUps.length === 0 ? (
                    <OctaneCard style={{ alignItems: "center", gap: spacing.md }}>
                      <Fuel size={28} color={colors.accent} strokeWidth={1.8} />
                      <Text
                        style={[
                          typography.body,
                          { color: colors.textSecondary, textAlign: "center" },
                        ]}
                      >
                        No fill-ups recorded for {activeVehicle.name} yet. Tap
                        below to log your first pump stop.
                      </Text>
                    </OctaneCard>
                  ) : (
                    <View
                      style={{
                        backgroundColor: colors.surface,
                        borderRadius: radius.lg,
                        borderCurve: "continuous",
                        borderWidth: 1,
                        borderColor: colors.border,
                        overflow: "hidden",
                      }}
                    >
                      {vehicleFillUps.map((fill, index) => {
                        const iv = intervalByFillId.get(fill.id);
                        const variant = getFuelVariantMeta(fill.fuelVariant);
                        const unitPrice =
                          fill.fuelAmount > 0 ? fill.totalCost / fill.fuelAmount : 0;

                        return (
                          <View
                            key={fill.id}
                            style={{
                              paddingHorizontal: spacing.lg,
                              paddingVertical: spacing.md,
                              borderTopWidth: index === 0 ? 0 : 1,
                              borderTopColor: colors.border,
                              gap: spacing.xs,
                            }}
                          >
                            <View
                              style={{
                                flexDirection: "row",
                                justifyContent: "space-between",
                                alignItems: "center",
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
                                    paddingHorizontal: spacing.sm,
                                    paddingVertical: 3,
                                    borderRadius: radius.sm,
                                    backgroundColor: colors.surfaceMuted,
                                  }}
                                >
                                  <Text
                                    style={[
                                      typography.caption,
                                      {
                                        color: variant.accentColor,
                                        fontWeight: "700",
                                      },
                                    ]}
                                  >
                                    {variant.shortLabel}
                                  </Text>
                                </View>
                                <Text
                                  style={[
                                    typography.subhead,
                                    {
                                      color: colors.textPrimary,
                                      fontWeight: "600",
                                      fontVariant: ["tabular-nums"],
                                    },
                                  ]}
                                >
                                  {fill.fuelAmount.toFixed(1)}{" "}
                                  {activeVehicle.volumeUnit}
                                </Text>
                              </View>

                              <View
                                style={{
                                  flexDirection: "row",
                                  alignItems: "center",
                                  gap: spacing.md,
                                }}
                              >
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
                                  {formatCurrency(
                                    fill.totalCost,
                                    activeVehicle.currency
                                  )}
                                </Text>
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel="Delete refueling entry"
                                  hitSlop={12}
                                  onPress={() => confirmDeleteFill(fill.id)}
                                >
                                  <Trash2 size={15} color={colors.textMuted} />
                                </Pressable>
                              </View>
                            </View>

                            <View
                              style={{
                                flexDirection: "row",
                                justifyContent: "space-between",
                                alignItems: "center",
                              }}
                            >
                              <Text
                                selectable
                                style={[
                                  typography.caption,
                                  {
                                    color: colors.textSecondary,
                                    fontVariant: ["tabular-nums"],
                                  },
                                ]}
                              >
                                Odo {formatCompactNumber(fill.odometer, 0)}{" "}
                                {activeVehicle.distanceUnit} •{" "}
                                {formatCurrency(unitPrice, activeVehicle.currency)}/
                                {activeVehicle.volumeUnit}
                              </Text>
                              <Text
                                style={[
                                  typography.caption,
                                  {
                                    color: iv?.fuelEconomy
                                      ? colors.emerald
                                      : colors.textMuted,
                                    fontVariant: ["tabular-nums"],
                                  },
                                ]}
                              >
                                {iv?.fuelEconomy
                                  ? `${iv.fuelEconomy.toFixed(1)} ${formatEconomyUnit(
                                      activeVehicle.distanceUnit,
                                      activeVehicle.volumeUnit
                                    )} • +${formatElapsed(iv.elapsedMs)}`
                                  : fill.loggedAt.slice(0, 10)}
                              </Text>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Thumb-Zone Primary CTA */}
      {vehicles.length > 0 ? (
        <View
          style={{
            position: "absolute",
            left: spacing.lg,
            right: spacing.lg,
            bottom: spacing.md,
          }}
        >
          <OctaneButton
            title="Log Refueling"
            icon={<Fuel size={18} color={colors.accentContrast} strokeWidth={2.3} />}
            onPress={() => {
              if (process.env.EXPO_OS === "ios") {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              }
              router.push("/add-fillup");
            }}
          />
        </View>
      ) : null}
    </View>
  );
}
