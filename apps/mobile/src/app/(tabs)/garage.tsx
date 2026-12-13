import {
  formatCompactNumber,
  formatCurrency,
  formatEconomyUnit,
  formatElapsed,
  getFuelVariantMeta,
} from "@octane/core";
import { router } from "expo-router";
import { Car, CheckCircle2, Plus, Trash2 } from "lucide-react-native";
import React from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TopStatusPills } from "@/components/top-status-pills";
import { OctaneButton, OctaneCard } from "@/components/ui-primitives";
import { useOctaneStore } from "@/state/octane-store";
import { radius, spacing, typography, useOctaneColors } from "@/theme";

export default function GarageScreen() {
  const colors = useOctaneColors();
  const insets = useSafeAreaInsets();
  const {
    vehicles,
    activeVehicleId,
    allVehicleAnalytics,
    location,
    syncState,
    selectVehicle,
    deleteVehicle,
    refreshLocalPrices,
  } = useOctaneStore();

  const confirmDeleteVehicle = (id: string, name: string) => {
    if (process.env.EXPO_OS === "web") {
      void deleteVehicle(id);
      return;
    }
    Alert.alert(
      `Remove ${name}?`,
      "This vehicle will be archived from your local garage.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => void deleteVehicle(id),
        },
      ]
    );
  };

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
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <View style={{ gap: 2 }}>
            <Text style={[typography.title, { color: colors.textPrimary }]}>
              Your Garage
            </Text>
            <Text style={[typography.subhead, { color: colors.textSecondary }]}>
              {vehicles.length} {vehicles.length === 1 ? "vehicle" : "vehicles"}{" "}
              tracked locally
            </Text>
          </View>
          <TopStatusPills
            locationLabel={location.regionLabel}
            syncState={syncState}
            onRefreshPrices={() => void refreshLocalPrices(true)}
          />
        </View>

        {vehicles.length === 0 ? (
          <OctaneCard style={{ alignItems: "center", gap: spacing.md, padding: spacing.xl }}>
            <Car size={34} color={colors.accent} strokeWidth={1.8} />
            <Text style={[typography.headline, { color: colors.textPrimary }]}>
              No Vehicles Yet
            </Text>
            <Text
              style={[
                typography.body,
                { color: colors.textSecondary, textAlign: "center" },
              ]}
            >
              Add multiple cars, motorcycles, or fleet vehicles. Each vehicle
              tracks its own odometer, fuel variant, and efficiency curve.
            </Text>
            <OctaneButton
              title="Add Vehicle"
              icon={<Plus size={18} color={colors.accentContrast} />}
              onPress={() => router.push("/add-vehicle")}
              style={{ alignSelf: "stretch" }}
            />
          </OctaneCard>
        ) : (
          <View style={{ gap: spacing.md }}>
            {vehicles.map((vehicle) => {
              const va = allVehicleAnalytics[vehicle.id];
              const isSelected = vehicle.id === activeVehicleId;
              const variant = getFuelVariantMeta(vehicle.defaultFuelVariant);
              const econUnit = formatEconomyUnit(
                vehicle.distanceUnit,
                vehicle.volumeUnit
              );

              return (
                <Pressable
                  key={vehicle.id}
                  onPress={() => {
                    selectVehicle(vehicle.id);
                    router.push("/(tabs)");
                  }}
                  style={({ pressed }) => ({
                    opacity: pressed ? 0.9 : 1,
                  })}
                >
                  <OctaneCard
                    elevated={isSelected}
                    style={{
                      borderColor: isSelected ? colors.accent : colors.border,
                      gap: spacing.md,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                      }}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: spacing.md,
                          flex: 1,
                        }}
                      >
                        <View
                          style={{
                            width: 42,
                            height: 42,
                            borderRadius: radius.md,
                            backgroundColor: colors.surfaceMuted,
                            borderWidth: 1,
                            borderColor: vehicle.accentColor,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Car
                            size={20}
                            color={vehicle.accentColor}
                            strokeWidth={2}
                          />
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <View
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              gap: spacing.xs,
                            }}
                          >
                            <Text
                              style={[
                                typography.headline,
                                { color: colors.textPrimary },
                              ]}
                            >
                              {vehicle.name}
                            </Text>
                            {isSelected ? (
                              <CheckCircle2
                                size={16}
                                color={colors.accent}
                                strokeWidth={2.2}
                              />
                            ) : null}
                          </View>
                          <Text
                            style={[
                              typography.caption,
                              { color: colors.textSecondary },
                            ]}
                          >
                            {[
                              vehicle.makeModel,
                              vehicle.year ? String(vehicle.year) : null,
                              variant.shortLabel,
                            ]
                              .filter(Boolean)
                              .join(" • ")}
                          </Text>
                        </View>
                      </View>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${vehicle.name}`}
                        hitSlop={12}
                        onPress={() =>
                          confirmDeleteVehicle(vehicle.id, vehicle.name)
                        }
                      >
                        <Trash2 size={16} color={colors.textMuted} />
                      </Pressable>
                    </View>

                    <View style={{ height: 1, backgroundColor: colors.border }} />

                    <View style={{ flexDirection: "row", gap: spacing.md }}>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[typography.caption, { color: colors.textMuted }]}
                        >
                          Avg Economy
                        </Text>
                        <Text
                          selectable
                          style={[
                            typography.subhead,
                            {
                              color: colors.emerald,
                              fontWeight: "700",
                              fontVariant: ["tabular-nums"],
                            },
                          ]}
                        >
                          {va?.averageFuelEconomy
                            ? `${va.averageFuelEconomy.toFixed(1)} ${econUnit}`
                            : "--"}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[typography.caption, { color: colors.textMuted }]}
                        >
                          Distance
                        </Text>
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
                          {va
                            ? `${formatCompactNumber(va.totalDistanceTracked, 0)} ${vehicle.distanceUnit}`
                            : "0"}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[typography.caption, { color: colors.textMuted }]}
                        >
                          Total Spend
                        </Text>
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
                          {va
                            ? formatCurrency(va.totalSpent, vehicle.currency, 0)
                            : "₹0"}
                        </Text>
                      </View>
                    </View>

                    {va?.timeSinceLastFillMs !== null &&
                    va?.timeSinceLastFillMs !== undefined ? (
                      <Text
                        style={[typography.caption, { color: colors.textMuted }]}
                      >
                        Last refueled {formatElapsed(va.timeSinceLastFillMs)} ago
                        • {va.fillUpCount} logged stops
                      </Text>
                    ) : null}
                  </OctaneCard>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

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
            title="Add Another Vehicle"
            icon={<Plus size={18} color={colors.accentContrast} strokeWidth={2.4} />}
            onPress={() => router.push("/add-vehicle")}
          />
        </View>
      ) : null}
    </View>
  );
}
