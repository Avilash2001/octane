import { router } from "expo-router";
import { Trash2 } from "lucide-react-native";
import React from "react";
import { Alert } from "react-native";
import { confirmDestructive } from "@/components/confirm-destructive";
import { SettingsRow } from "@/components/settings/settings-rows";
import { useOctaneStore } from "@/state/octane-store";
import { obsidian } from "@/theme";
import { countFillUps, pluralize } from "@/view-models/overview-view-model";

const ERASED_FROM_THIS_PHONE =
  "Every Vehicle and Fill-Up on this phone is removed for good, the Sample Garage included. Your Benchmark City stays. This can't be undone.";

const ERASED_EVERYWHERE =
  "Every Vehicle and Fill-Up is removed for good from this phone and the cloud, the Sample Garage included, and from your other phones when they next sync. You stay signed in, and your Benchmark City stays. This can't be undone.";

/**
 * Erase Data, in the Settings danger zone: confirms with the counts, erases
 * every Vehicle and Fill-Up (signed in: from the cloud first), then lands on
 * Club Welcome.
 */
export function EraseDataRow() {
  const { vehicles, allVehicleAnalytics, syncState, eraseData } = useOctaneStore();
  const isSignedIn = Boolean(syncState.userId);
  const [isErasing, setIsErasing] = React.useState(false);

  // Counted the way the Garage counts them, so the numbers match what the user sees.
  const fillUpCount = countFillUps(vehicles, allVehicleAnalytics);
  const hasData = vehicles.length > 0 || fillUpCount > 0;
  const scope = isSignedIn
    ? "every Vehicle and Fill-Up from this phone and the cloud"
    : "every Vehicle and Fill-Up from this phone";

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
      message: isSignedIn ? ERASED_EVERYWHERE : ERASED_FROM_THIS_PHONE,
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
        isErasing
          ? "Erasing…"
          : hasData
            ? `Remove ${scope}`
            : "Nothing on this phone to erase"
      }
      accessibilityLabel={`Erase Data: remove ${scope}`}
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
