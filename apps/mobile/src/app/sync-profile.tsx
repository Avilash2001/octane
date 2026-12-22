import {
  CheckCircle2,
  Cloud,
  CloudOff,
  LogOut,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
  X,
} from "lucide-react-native";
import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fieldBorder, NO_FOCUS_OUTLINE, useFieldFocus } from "@/components/field-focus";
import { HairlineDivider, HairlineSurface } from "@/components/hairline";
import { NeoPopButton } from "@/components/neo-pop-button";
import { SegmentedControl } from "@/components/segmented-control";
import { closeSheet, SheetHeader } from "@/components/sheet-header";
import { useOctaneStore } from "@/state/octane-store";
import { fonts, obsidian, radius, spacing, typography } from "@/theme";

export default function SyncProfileScreen() {
  const insets = useSafeAreaInsets();
  const {
    vehicles,
    fillUps,
    syncState,
    signInWithEmail,
    signUpWithEmail,
    signOut,
    syncNow,
    dismissSyncNotice,
  } = useOctaneStore();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleAuth = async () => {
    setErrorMsg(null);
    setFeedback(null);
    if (!email.trim() || password.length < 6) {
      setErrorMsg("Enter a valid email and at least 6 characters for password.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "signin") {
        await signInWithEmail(email, password);
        setFeedback("Signed in. Tap Sync Now to merge your devices.");
      } else {
        const res = await signUpWithEmail(email, password);
        setFeedback(
          res.needsVerification
            ? "Account created! Check your email to confirm, then sign in."
            : "Account ready and signed in! Tap Sync Now to upload your data."
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Authentication failed."
      );
    } finally {
      setBusy(false);
    }
  };

  const vehicleCountLabel = `${vehicles.length} ${vehicles.length === 1 ? "Vehicle" : "Vehicles"}`;
  const fillUpCountLabel = `${fillUps.length} ${fillUps.length === 1 ? "Fill-Up" : "Fill-Ups"}`;

  return (
    <KeyboardAvoidingView
      // On Android the keyboard would cover both fields and the button, with
      // nothing to scroll. The offset is the status bar above the sheet.
      enabled={Platform.OS === "android"}
      behavior="padding"
      keyboardVerticalOffset={insets.top}
      style={{ flex: 1, backgroundColor: obsidian.canvas }}
    >
      <ScrollView
        testID="sync-profile-scroll"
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
          title="Sync Profile"
          subtitle="All Octane features work 100% locally without signing in."
          closeTestID="close-sync-profile-button"
          closeLabel="Close Sync Profile"
          onClose={() => closeSheet("/(tabs)")}
        />

        {syncState.notice ? (
          <SyncNotice message={syncState.notice} onDismiss={dismissSyncNotice} />
        ) : null}

        {/* Local Device Vault Status */}
        <HairlineSurface style={{ gap: spacing.md }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.md,
            }}
          >
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: radius.md,
                borderCurve: "continuous",
                backgroundColor: obsidian.emeraldSoft,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ShieldCheck size={20} color={obsidian.emerald} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.headline, { color: obsidian.ivory }]}>
                Stored Locally on This Phone
              </Text>
              <Text
                selectable
                style={[typography.caption, { color: obsidian.ivoryMuted }]}
              >
                {vehicleCountLabel} • {fillUpCountLabel}
              </Text>
            </View>
          </View>

          <HairlineDivider />

          <Text style={[typography.footnote, { color: obsidian.ivoryMuted }]}>
            Sign in only if you want encrypted multi-phone sync via Supabase.
            Your existing local entries merge automatically when you connect.
          </Text>
        </HairlineSurface>

        {!syncState.isConfigured ? (
          <HairlineSurface style={{ gap: spacing.sm }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.sm,
              }}
            >
              <CloudOff size={18} color={obsidian.champagne} />
              <Text style={[typography.headline, { color: obsidian.ivory }]}>
                Local Mode Active
              </Text>
            </View>
            <Text style={[typography.body, { color: obsidian.ivoryMuted }]}>
              Supabase sync variables are not configured in this build. Run{" "}
              <Text selectable style={{ color: obsidian.champagne }}>
                packages/sync/supabase/schema.sql
              </Text>{" "}
              and set{" "}
              <Text selectable style={{ color: obsidian.ivory }}>
                EXPO_PUBLIC_SUPABASE_URL
              </Text>{" "}
              and{" "}
              <Text selectable style={{ color: obsidian.ivory }}>
                EXPO_PUBLIC_SUPABASE_ANON_KEY
              </Text>{" "}
              to enable optional cloud replication.
            </Text>
          </HairlineSurface>
        ) : syncState.userId ? (
          <HairlineSurface raised style={{ gap: spacing.md }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
              }}
            >
              <View
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: radius.md,
                  borderCurve: "continuous",
                  backgroundColor: obsidian.emeraldSoft,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <CheckCircle2 size={20} color={obsidian.emerald} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[typography.headline, { color: obsidian.ivory }]}>
                  Cloud Sync Connected
                </Text>
                <Text
                  selectable
                  style={[typography.caption, { color: obsidian.champagne }]}
                >
                  {syncState.userEmail ?? syncState.userId}
                </Text>
              </View>
            </View>

            <HairlineDivider />

            <Text
              selectable
              style={[typography.caption, { color: obsidian.ivoryMuted }]}
            >
              Last synced:{" "}
              {syncState.lastSyncedAt
                ? new Date(syncState.lastSyncedAt).toLocaleString(undefined, {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "Not synced yet"}
            </Text>

            {syncState.error ? (
              <Text
                selectable
                style={[typography.caption, { color: obsidian.crimson }]}
              >
                {syncState.error}
              </Text>
            ) : null}

            <NeoPopButton
              testID="sync-now-button"
              label={syncState.isSyncing ? "Syncing..." : "Sync Now"}
              loading={syncState.isSyncing}
              icon={<RefreshCw size={16} color={obsidian.ink} />}
              onPress={() => void syncNow()}
            />

            <Pressable
              testID="sign-out-button"
              accessibilityRole="button"
              accessibilityLabel="Sign Out (Keep Local Data)"
              onPress={() => void signOut()}
              style={({ pressed }) => ({
                minHeight: 44,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                borderRadius: radius.md,
                backgroundColor: pressed ? obsidian.surface : "transparent",
              })}
            >
              <LogOut size={15} color={obsidian.ivoryMuted} />
              <Text style={[typography.subhead, { color: obsidian.ivoryMuted }]}>
                Sign out · keep local data
              </Text>
            </Pressable>
          </HairlineSurface>
        ) : (
          <View style={{ gap: spacing.sm }}>
            <Text style={[typography.micro, { color: obsidian.ivorySubtle }]}>
              Connect account for multi-phone sync
            </Text>
            <HairlineSurface style={{ gap: spacing.md }}>
              <SegmentedControl
                accessibilityLabel="Sync account mode"
                options={[
                  { id: "signin", label: "Sign In" },
                  { id: "signup", label: "Create Account" },
                ]}
                selectedId={mode}
                onSelect={(id) => {
                  setMode(id);
                  setErrorMsg(null);
                  setFeedback(null);
                }}
              />

              <View style={{ gap: spacing.xs }}>
                <Text style={[typography.micro, { color: obsidian.ivoryMuted }]}>
                  Email
                </Text>
                <SyncInput
                  testID="sync-email-input"
                  value={email}
                  onChangeText={setEmail}
                  placeholder="driver@example.com"
                  placeholderTextColor={obsidian.ivorySubtle}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoComplete="email"
                  textContentType="emailAddress"
                />
              </View>

              <View style={{ gap: spacing.xs }}>
                <Text style={[typography.micro, { color: obsidian.ivoryMuted }]}>
                  Password
                </Text>
                <SyncInput
                  testID="sync-password-input"
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Minimum 6 characters"
                  placeholderTextColor={obsidian.ivorySubtle}
                  secureTextEntry
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  textContentType={
                    mode === "signup" ? "newPassword" : "password"
                  }
                />
              </View>

              {errorMsg ? (
                <Text
                  selectable
                  style={[typography.caption, { color: obsidian.crimson }]}
                >
                  {errorMsg}
                </Text>
              ) : null}
              {feedback ? (
                <Text
                  selectable
                  style={[typography.caption, { color: obsidian.emerald }]}
                >
                  {feedback}
                </Text>
              ) : null}

              <NeoPopButton
                testID="sync-auth-submit-button"
                label={
                  mode === "signin"
                    ? "Sign In & Enable Sync"
                    : "Create Sync Account"
                }
                loading={busy}
                icon={<Cloud size={16} color={obsidian.ink} />}
                onPress={() => void handleAuth()}
              />
            </HairlineSurface>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Why this phone was signed out, e.g. the Sync Profile was deleted from another device. */
function SyncNotice({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <HairlineSurface
      style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}
    >
      <TriangleAlert size={18} color={obsidian.champagne} />
      <Text
        selectable
        accessibilityLiveRegion="polite"
        style={[typography.subhead, { flex: 1, color: obsidian.ivory }]}
      >
        {message}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dismiss notice"
        hitSlop={8}
        onPress={onDismiss}
        style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}
      >
        <X size={16} color={obsidian.ivoryMuted} />
      </Pressable>
    </HairlineSurface>
  );
}

/** Obsidian auth field with the shared focus ring. */
function SyncInput(props: TextInputProps) {
  const { focused, onFocus, onBlur } = useFieldFocus();
  return (
    <TextInput
      placeholderTextColor={obsidian.ivorySubtle}
      keyboardAppearance="dark"
      selectionColor={obsidian.champagne}
      {...props}
      onFocus={onFocus}
      onBlur={onBlur}
      style={{
        minHeight: 50,
        borderRadius: radius.md,
        borderCurve: "continuous",
        ...fieldBorder(focused),
        backgroundColor: obsidian.canvasElevated,
        color: obsidian.ivory,
        paddingHorizontal: 14,
        fontFamily: fonts.sans,
        fontSize: 15,
        ...NO_FOCUS_OUTLINE,
      }}
    />
  );
}
