import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Check, UserX } from "lucide-react-native";
import React, { useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { ObsidianField } from "@/components/add-vehicle/obsidian-field";
import { HairlineSurface } from "@/components/hairline";
import { NeoPopButton } from "@/components/neo-pop-button";
import { closeSheet, SheetHeader } from "@/components/sheet-header";
import { useOctaneStore } from "@/state/octane-store";
import { obsidian, radius, spacing, typography } from "@/theme";
import { countFillUps, pluralize } from "@/view-models/overview-view-model";

/**
 * Account Deletion, opened from the Settings danger zone: the password, the
 * "Also erase data on this phone" choice (ticked by default), then the
 * deletion. Nothing is deleted until the password checks out and the cloud
 * confirms; any failure keeps the sheet open with the reason.
 */
export default function DeleteAccountScreen() {
  const { vehicles, allVehicleAnalytics, syncState, deleteAccount } = useOctaneStore();
  const [password, setPassword] = useState("");
  const [alsoEraseLocal, setAlsoEraseLocal] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fillUpCount = countFillUps(vehicles, allVehicleAnalytics);
  const localDataLabel = `${pluralize(vehicles.length, "Vehicle")} and ${pluralize(fillUpCount, "Fill-Up")}`;

  const handleDelete = async () => {
    if (busy) return;
    setErrorMsg(null);
    if (!password) {
      setErrorMsg("Enter your password to delete your Sync Profile.");
      return;
    }
    setBusy(true);
    try {
      const { localEraseFailed } = await deleteAccount(password, { alsoEraseLocal });
      router.dismissTo("/(tabs)");
      Alert.alert(
        "Sync Profile deleted",
        localEraseFailed
          ? "You're signed out, but this phone's data couldn't be erased. Use Erase Data in Settings to try again."
          : alsoEraseLocal
            ? "You're signed out, and this phone's data was erased too."
            : "You're signed out. Your Vehicles and Fill-Ups stay on this phone."
      );
    } catch (err) {
      if (process.env.EXPO_OS === "ios") {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
      setErrorMsg(err instanceof Error ? err.message : "Please try again.");
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: obsidian.canvas }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: spacing.xl,
          paddingHorizontal: 20,
          paddingBottom: spacing.xxxl,
          gap: spacing.lg,
        }}
      >
        <SheetHeader
          title="Delete Account"
          subtitle="Deletes your Sync Profile and every Vehicle and Fill-Up in the cloud. This can't be undone."
          closeTestID="close-delete-account"
          closeLabel="Close Delete Account"
          onClose={() => closeSheet("/settings")}
        />

        <HairlineSurface style={{ gap: spacing.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: radius.md,
                borderCurve: "continuous",
                backgroundColor: obsidian.crimsonSoft,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <UserX size={20} color={obsidian.crimson} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.headline, { color: obsidian.ivory }]}>Sync Profile</Text>
              <Text selectable style={[typography.caption, { color: obsidian.champagne }]}>
                {syncState.userEmail ?? "Signed out"}
              </Text>
            </View>
          </View>

          <ObsidianField
            testID="delete-account-password"
            label="Password"
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              setErrorMsg(null);
            }}
            placeholder="Your Sync Profile password"
            autoCapitalize="none"
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="done"
            onSubmitEditing={() => void handleDelete()}
            editable={!busy}
          />

          <EraseLocalCheckbox
            checked={alsoEraseLocal}
            detail={
              alsoEraseLocal
                ? `Erases ${localDataLabel} from this phone`
                : `Keeps ${localDataLabel} on this phone`
            }
            disabled={busy}
            onToggle={() => setAlsoEraseLocal((value) => !value)}
          />

          {errorMsg ? (
            <Text
              selectable
              accessibilityLiveRegion="polite"
              style={[typography.caption, { color: obsidian.crimson }]}
            >
              {errorMsg}
            </Text>
          ) : null}
        </HairlineSurface>

        <NeoPopButton
          testID="delete-account-submit"
          label="Delete Account"
          tone="obsidian"
          loading={busy}
          icon={<UserX size={16} color={obsidian.crimson} />}
          onPress={() => void handleDelete()}
        />
      </ScrollView>
    </View>
  );
}

/** "Also erase data on this phone": a 44pt checkbox row. */
function EraseLocalCheckbox({
  checked,
  detail,
  disabled,
  onToggle,
}: {
  checked: boolean;
  detail: string;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <Pressable
      testID="delete-account-erase-local"
      accessibilityRole="checkbox"
      accessibilityLabel="Also erase data on this phone"
      accessibilityHint={detail}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => {
        if (process.env.EXPO_OS === "ios") void Haptics.selectionAsync();
        onToggle();
      }}
      style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.md }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 6,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: checked ? obsidian.champagne : obsidian.hairlineBright,
          backgroundColor: checked ? obsidian.champagne : "transparent",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {checked ? <Check size={14} color={obsidian.ink} strokeWidth={3} /> : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[typography.subhead, { color: obsidian.ivory }]}>
          Also erase data on this phone
        </Text>
        <Text style={[typography.caption, { color: obsidian.ivorySubtle }]}>{detail}</Text>
      </View>
    </Pressable>
  );
}
