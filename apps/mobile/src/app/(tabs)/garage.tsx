import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import React from "react";
import { ActivityIndicator, Alert, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EmptyVault, VaultPassList } from "@/components/garage/collector-vault";
import { NeoPopButton } from "@/components/neo-pop-button";
import { TopStatusPills } from "@/components/top-status-pills";
import { useOctaneStore } from "@/state/octane-store";
import { obsidian, typography } from "@/theme";
import { buildVehiclePasses } from "@/view-models/overview-view-model";

const GUTTER = 20;

function pluralize(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** Garage — Collector Vault (spec #1). */
export default function GarageScreen() {
  const insets = useSafeAreaInsets();
  const {
    isHydrated,
    vehicles,
    activeVehicle,
    allVehicleAnalytics,
    location,
    syncState,
    selectVehicle,
    deleteVehicle,
  } = useOctaneStore();

  const passes = React.useMemo(
    () => buildVehiclePasses(vehicles, allVehicleAnalytics, activeVehicle?.id ?? null),
    [vehicles, allVehicleAnalytics, activeVehicle]
  );

  const totalFillUps = vehicles.reduce(
    (sum, v) => sum + (allVehicleAnalytics[v.id]?.fillUpCount ?? 0),
    0
  );
  const openAddVehicle = () => router.push("/add-vehicle");
  const archiveVehicle = (vehicleId: string) => {
    deleteVehicle(vehicleId).catch((err: unknown) => {
      Alert.alert(
        "Couldn't archive Vehicle",
        err instanceof Error ? err.message : "Please try again."
      );
    });
  };

  if (!isHydrated) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: obsidian.canvas,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color={obsidian.champagne} />
      </View>
    );
  }

  const isEmpty = vehicles.length === 0;

  return (
    <View style={{ flex: 1, backgroundColor: obsidian.canvas }}>
      <ScrollView
        testID="garage-scroll"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + 14,
          // Clear the floating dock.
          paddingBottom: insets.bottom + 128,
          gap: 24,
        }}
      >
        <View style={{ paddingHorizontal: GUTTER, gap: 6 }}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
            }}
          >
            <Text
              accessibilityRole="header"
              style={[
                typography.editorialHeadline,
                { fontSize: 32, lineHeight: 38, color: obsidian.ivory },
              ]}
            >
              Garage
            </Text>
            <TopStatusPills locationLabel={location.regionLabel} syncState={syncState} />
          </View>
          <Text
            testID="garage-summary"
            style={[typography.micro, { color: obsidian.ivorySubtle }]}
          >
            {isEmpty
              ? "Collector Vault"
              : `Collector Vault • ${pluralize(vehicles.length, "Vehicle")} • ${pluralize(totalFillUps, "Fill-Up")}`}
          </Text>
        </View>

        {isEmpty ? (
          <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: GUTTER }}>
            <EmptyVault onAddVehicle={openAddVehicle} />
          </View>
        ) : (
          <>
            <VaultPassList
              passes={passes}
              onSelectVehicle={selectVehicle}
              onArchiveVehicle={archiveVehicle}
            />
            <View style={{ paddingHorizontal: GUTTER, gap: 12 }}>
              {vehicles.length > 1 ? (
                <Text
                  style={[
                    typography.caption,
                    { color: obsidian.ivorySubtle, textAlign: "center" },
                  ]}
                >
                  Tap a pass to make it your active Vehicle.
                </Text>
              ) : null}
              <NeoPopButton
                testID="garage-add-vehicle"
                tone="obsidian"
                label="Add Vehicle"
                icon={<Plus size={16} color={obsidian.ivory} strokeWidth={2.4} />}
                onPress={openAddVehicle}
              />
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}
