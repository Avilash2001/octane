import { router } from "expo-router";
import { Trash2 } from "lucide-react-native";
import React from "react";
import { Alert } from "react-native";
import { confirmDestructive } from "@/components/confirm-destructive";
import { SettingsRow } from "@/components/settings/settings-rows";
import { useOctaneStore } from "@/state/octane-store";
import { obsidian } from "@/theme";

function pluralize(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/**
 * Erase Data, in the Settings danger zone: confirms with the counts, erases
 * every Vehicle and Fill-Up on this phone, then lands on Club Welcome.
 */
export function EraseDataRow() {
  const { vehicles, allVehicleAnalytics, eraseData } = useOctaneStore();
  const [isErasing, setIsErasing] = React.useState(false);

  // Counted the way the Garage counts them, so the numbers match what the user sees.
  const fillUpCount = vehicles.reduce(
    (sum, v) => sum + (allVehicleAnalytics[v.id]?.fillUpCount ?? 0),
    0
  );
  const hasData = vehicles.length > 0 || fillUpCount > 0;

  const erase = async () => {
    setIsErasing(true);
    try {
      await eraseData();
      router.dismissTo("/(tabs)");
    } catch (err) {
      Alert.alert(
        "Couldn't erase data",
        err instanceof Error ? err.message : "Please try again."
      );
    } finally {
      setIsErasing(false);
    }
  };

  const confirmErase = () => {
    if (isErasing) return;
    confirmDestructive({
      title: `Erase ${pluralize(vehicles.length, "Vehicle")} and ${pluralize(fillUpCount, "Fill-Up")}?`,
      message:
        "Every Vehicle and Fill-Up on this phone is removed for good, the Sample Garage included. Your Benchmark City and Sync Profile stay. This can't be undone.",
      actionLabel: "Erase",
      onConfirm: () => void erase(),
    });
  };

  return (
    <SettingsRow
      testID="settings-erase-data"
      tone="danger"
      label="Erase Data"
      detail={
        hasData
          ? "Remove every Vehicle and Fill-Up from this phone"
          : "Nothing on this phone to erase"
      }
      accessibilityLabel="Erase Data: remove every Vehicle and Fill-Up from this phone"
      leading={
        <Trash2
          size={16}
          color={hasData ? obsidian.crimson : obsidian.ivorySubtle}
          strokeWidth={2.2}
        />
      }
      onPress={hasData ? confirmErase : undefined}
    />
  );
}
