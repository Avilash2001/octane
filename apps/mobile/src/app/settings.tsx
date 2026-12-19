import { router } from "expo-router";
import { MapPin, UserX } from "lucide-react-native";
import React from "react";
import { ScrollView, View } from "react-native";
import { PricesCheckedLine } from "@/components/insights/insights-sections";
import { AboutSection } from "@/components/settings/about-section";
import { EraseDataRow } from "@/components/settings/erase-data-row";
import { SettingsRow, SettingsSection } from "@/components/settings/settings-rows";
import { closeSheet, SheetHeader } from "@/components/sheet-header";
import { canCheckForUpdate, type UpdateStatus } from "@/services/updater-port";
import { useOctaneStore } from "@/state/octane-store";
import { obsidian, spacing } from "@/theme";
import { buildPricesCheckedLine } from "@/view-models/insights-view-model";

/**
 * Settings sheet, opened from the gear in the Garage header: the Benchmark
 * City, the Sync Profile entry, the app version with "Check for update",
 * the About links, and the danger zone.
 */
export default function SettingsScreen() {
  const { location, rateSheet, syncState, updates, checkForUpdate } = useOctaneStore();
  const isSignedIn = Boolean(syncState.userId);
  const pricesChecked = buildPricesCheckedLine(rateSheet, location.countryCode, new Date());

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

        <View>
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
          {pricesChecked ? (
            <PricesCheckedLine model={pricesChecked} testID="settings-prices-checked" />
          ) : null}
        </View>

        <SettingsSection title="Sync Profile">
          <SettingsRow
            testID="settings-sync-profile"
            label={isSignedIn ? "Signed in" : "Signed out"}
            detail={
              isSignedIn
                ? (syncState.userEmail ?? undefined)
                : (syncState.notice ?? "Vehicles and Fill-Ups stay on this phone")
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

        <AboutSection />

        <SettingsSection title="Danger Zone">
          <EraseDataRow />
          {isSignedIn ? (
            <SettingsRow
              testID="settings-delete-account"
              tone="danger"
              label="Delete Account"
              detail="Delete your Sync Profile and its cloud data"
              accessibilityLabel="Delete Account: delete your Sync Profile and its cloud data"
              leading={<UserX size={16} color={obsidian.crimson} strokeWidth={2.2} />}
              onPress={() => router.push("/delete-account")}
            />
          ) : null}
        </SettingsSection>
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
  const { label, detail } = describeUpdateStatus(status, pillDismissed);
  return (
    <SettingsRow
      testID="settings-check-update"
      label={label}
      detail={detail}
      accessibilityLabel={detail ? `${label}. ${detail}` : label}
      onPress={canCheckForUpdate(status) ? onCheck : undefined}
    />
  );
}

function describeUpdateStatus(
  status: UpdateStatus,
  pillDismissed: boolean
): { label: string; detail?: string } {
  switch (status.phase) {
    case "idle":
      return { label: "Check for update" };
    case "checking":
      return { label: "Checking for update…" };
    case "downloading":
      return { label: "Downloading update…" };
    case "upToDate":
      return { label: "Check for update", detail: "You're up to date" };
    case "error":
      return {
        label: "Check for update",
        detail: "Couldn't check for updates. Try again later.",
      };
    case "ready":
      if (!pillDismissed) {
        return { label: "Update ready", detail: "Close Settings, then tap Restart" };
      }
      // An OTA update loads on the next cold launch by itself; a Play update
      // stays downloaded until the next launch's check offers it again.
      return {
        label: "Update ready",
        detail:
          status.kind === "ota"
            ? "Installs the next time Octane starts"
            : "Offered again the next time Octane starts",
      };
  }
}
