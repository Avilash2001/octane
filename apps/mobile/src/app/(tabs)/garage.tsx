import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { Plus, Settings } from "lucide-react-native";
import React from "react";
import { ActivityIndicator, Alert, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CircleIconButton } from "@/components/circle-icon-button";
import { CapacityNudge } from "@/components/garage/capacity-nudge";
import { EmptyVault, VaultPassList } from "@/components/garage/collector-vault";
import { NeoPopButton } from "@/components/neo-pop-button";
import { TabHeader } from "@/components/tab-header";
import { useOctaneStore } from "@/state/octane-store";
import { obsidian, typography } from "@/theme";
import {
  buildVehiclePasses,
  claimedEconomyFromModelProfile,
  countFillUps,
  pluralize,
} from "@/view-models/overview-view-model";

const GUTTER = 20;

/** Gear beside the Garage title that opens the Settings sheet. */
function SettingsGear() {
  return (
    <CircleIconButton
      testID="garage-open-settings"
      accessibilityLabel="Open Settings"
      onPress={() => {
        if (process.env.EXPO_OS === "ios") {
          void Haptics.selectionAsync();
        }
        router.push("/settings");
      }}
    >
      <Settings size={18} color={obsidian.ivoryMuted} strokeWidth={2} />
    </CircleIconButton>
  );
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
    capacityNudgeVehicle,
    dismissCapacityNudge,
  } = useOctaneStore();

  const passes = React.useMemo(
    () => buildVehiclePasses(
        vehicles,
        allVehicleAnalytics,
        activeVehicle?.id ?? null,
        claimedEconomyFromModelProfile
      ),
    [vehicles, allVehicleAnalytics, activeVehicle]
  );

  const totalFillUps = countFillUps(vehicles, allVehicleAnalytics);
  const openAddVehicle = () => router.push("/add-vehicle");
  const openEditVehicle = (vehicleId: string) =>
    router.push({ pathname: "/edit-vehicle", params: { vehicleId } });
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
        <View style={{ paddingHorizontal: GUTTER }}>
          <TabHeader
            locationLabel={location.regionLabel}
            syncState={syncState}
            title="Garage"
            summaryTestID="garage-summary"
            summary={
              isEmpty
                ? "Collector Vault"
                : `Collector Vault • ${pluralize(vehicles.length, "Vehicle")} • ${pluralize(totalFillUps, "Fill-Up")}`
            }
            titleAccessory={<SettingsGear />}
          />
        </View>

        {isEmpty ? (
          <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: GUTTER }}>
            <EmptyVault onAddVehicle={openAddVehicle} />
          </View>
        ) : (
          <>
            {capacityNudgeVehicle ? (
              <View style={{ paddingHorizontal: GUTTER }}>
                <CapacityNudge
                  vehicle={capacityNudgeVehicle}
                  onAdd={() => openEditVehicle(capacityNudgeVehicle.id)}
                  onDismiss={() => void dismissCapacityNudge(capacityNudgeVehicle.id)}
                />
              </View>
            ) : null}
            <VaultPassList
              passes={passes}
              onSelectVehicle={selectVehicle}
              onEditVehicle={openEditVehicle}
              onArchiveVehicle={archiveVehicle}
            />
            <View style={{ paddingHorizontal: GUTTER, gap: 12 }}>
              {vehicles.length > 1 ? (
                <Text
                  style={[
                    typography.footnote,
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
