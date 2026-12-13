import { router } from "expo-router";
import { MapPin } from "lucide-react-native";
import React from "react";
import { ScrollView, View } from "react-native";
import { SettingsRow, SettingsSection } from "@/components/settings/settings-rows";
import { closeSheet, SheetHeader } from "@/components/sheet-header";
import type { UpdateStatus } from "@/services/updater-port";
import { useOctaneStore } from "@/state/octane-store";
import { obsidian, spacing } from "@/theme";

/**
 * Settings sheet, opened from the gear in the Garage header: the Benchmark
 * City, the Sync Profile entry, the app version and "Check for update".
 */
export default function SettingsScreen() {
  const { location, syncState, updates, checkForUpdate } = useOctaneStore();
  const isSignedIn = Boolean(syncState.userId);

  return (
    <View style={{ flex: 1, backgroundColor: obsidian.canvas }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingTop: spacing.xl,
          paddingHorizontal: 20,
          paddingBottom: spacing.xxxl,
          gap: spacing.xl,
        }}
      >
        <SheetHeader
          title="Settings"
          closeTestID="close-settings"
          closeLabel="Close Settings"
          onClose={() => closeSheet("/(tabs)/garage")}
        />

        <SettingsSection title="Benchmark City">
          <SettingsRow
            testID="settings-benchmark-city"
            label={location.regionLabel}
            detail="Sets your Local Benchmark Price"
            accessibilityLabel={`Benchmark City: ${location.regionLabel}. Opens the Benchmark Selector`}
            leading={<MapPin size={16} color={obsidian.emerald} strokeWidth={2.2} />}
            onPress={() => router.push("/benchmark-selector")}
          />
        </SettingsSection>

        <SettingsSection title="Sync Profile">
          <SettingsRow
            testID="settings-sync-profile"
            label={isSignedIn ? "Signed in" : "Signed out"}
            detail={
              isSignedIn
                ? (syncState.userEmail ?? undefined)
                : "Vehicles and Fill-Ups stay on this phone"
            }
            accessibilityLabel={
              isSignedIn
                ? `Sync Profile: Signed in${syncState.userEmail ? ` as ${syncState.userEmail}` : ""}`
                : "Sync Profile: Signed out"
            }
            leading={
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  marginHorizontal: 4,
                  backgroundColor: isSignedIn ? obsidian.emerald : obsidian.champagne,
                }}
              />
            }
            onPress={() => router.push("/sync-profile")}
          />
        </SettingsSection>

        <SettingsSection title="App">
          <SettingsRow
            testID="settings-app-version"
            label="Version"
            value={updates.currentVersion}
          />
          {updates.supported ? (
            <CheckForUpdateRow
              status={updates.status}
              pillDismissed={updates.pillDismissed}
              onCheck={() => void checkForUpdate()}
            />
          ) : null}
        </SettingsSection>

        {/* The danger zone goes here, last: Erase Data (#12), then Delete
            Account (signed in only). */}
      </ScrollView>
    </View>
  );
}

/**
 * "Check for update": runs the same check as launch and reports it. A ready
 * update is never applied from here: Settings is a sheet, so the user restarts
 * from the Update ready pill once it closes.
 */
function CheckForUpdateRow({
  status,
  pillDismissed,
  onCheck,
}: {
  status: UpdateStatus;
  pillDismissed: boolean;
  onCheck: () => void;
}) {
  const { label, detail, canCheck } = describeUpdateStatus(status, pillDismissed);
  return (
    <SettingsRow
      testID="settings-check-update"
      label={label}
      detail={detail}
      accessibilityLabel={detail ? `${label}. ${detail}` : label}
      onPress={canCheck ? onCheck : undefined}
    />
  );
}

function describeUpdateStatus(
  status: UpdateStatus,
  pillDismissed: boolean
): { label: string; detail?: string; canCheck: boolean } {
  switch (status.phase) {
    case "idle":
      return { label: "Check for update", canCheck: true };
    case "checking":
      return { label: "Checking for update…", canCheck: false };
    case "downloading":
      return { label: "Downloading update…", canCheck: false };
    case "upToDate":
      return { label: "Check for update", detail: "You're up to date", canCheck: true };
    case "error":
      return {
        label: "Check for update",
        detail: "Couldn't check for updates. Try again later.",
        canCheck: true,
      };
    case "ready":
      return {
        label: "Update ready",
        detail: pillDismissed
          ? "Installs the next time Octane starts"
          : "Close Settings, then tap Restart",
        canCheck: false,
      };
  }
}
