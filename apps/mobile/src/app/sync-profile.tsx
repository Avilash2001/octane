import { router } from "expo-router";
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  LogOut,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react-native";
import React, { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { HairlineDivider, HairlineSurface } from "@/components/hairline";
import { NeoPopButton } from "@/components/neo-pop-button";
import { useOctaneStore } from "@/state/octane-store";
import { fonts, obsidian, radius, spacing, typography } from "@/theme";

export default function SyncProfileScreen() {
  const {
    vehicles,
    fillUps,
    syncState,
    signInWithEmail,
    signUpWithEmail,
    signOut,
    syncNow,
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
    <View style={{ flex: 1, backgroundColor: obsidian.canvas }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: spacing.xl,
          paddingHorizontal: spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.lg,
        }}
      >
        {/* Sheet Header */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: spacing.md,
          }}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[typography.micro, { color: obsidian.champagne }]}>
              MEMBERSHIP • LOCAL FIRST
            </Text>
            <Text style={[typography.title, { color: obsidian.ivory }]}>
              Sync Profile
            </Text>
            <Text style={[typography.subhead, { color: obsidian.ivoryMuted }]}>
              All Octane features work 100% locally without signing in.
            </Text>
          </View>

          <Pressable
            testID="close-sync-profile-button"
            accessibilityRole="button"
            accessibilityLabel="Close Sync Profile"
            hitSlop={8}
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace("/(tabs)");
              }
            }}
            style={({ pressed }) => ({
              minHeight: 44,
              minWidth: 44,
              borderRadius: radius.full,
              backgroundColor: obsidian.surface,
              borderWidth: 1,
              borderColor: obsidian.hairline,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.72 : 1,
            })}
          >
            <X size={18} color={obsidian.ivoryMuted} strokeWidth={2} />
          </Pressable>
        </View>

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

          <Text style={[typography.body, { color: obsidian.ivoryMuted }]}>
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
                ? new Date(syncState.lastSyncedAt).toLocaleString()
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
              icon={<RefreshCw size={16} color="#0A0A0C" />}
              onPress={() => void syncNow()}
            />

            <NeoPopButton
              testID="sign-out-button"
              label="Sign Out (Keep Local Data)"
              tone="obsidian"
              compact
              icon={<LogOut size={15} color={obsidian.ivory} />}
              onPress={() => void signOut()}
            />
          </HairlineSurface>
        ) : (
          <View style={{ gap: spacing.sm }}>
            <Text style={[typography.micro, { color: obsidian.ivoryMuted }]}>
              CONNECT ACCOUNT FOR MULTI-PHONE SYNC
            </Text>
            <HairlineSurface style={{ gap: spacing.md }}>
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <NeoPopButton
                  label="Sign In"
                  tone={mode === "signin" ? "champagne" : "obsidian"}
                  compact
                  onPress={() => setMode("signin")}
                  style={{ flex: 1 }}
                />
                <NeoPopButton
                  label="Create Account"
                  tone={mode === "signup" ? "champagne" : "obsidian"}
                  compact
                  onPress={() => setMode("signup")}
                  style={{ flex: 1 }}
                />
              </View>

              <View style={{ gap: spacing.xs }}>
                <Text
                  style={[typography.caption, { color: obsidian.ivoryMuted }]}
                >
                  EMAIL
                </Text>
                <TextInput
                  testID="sync-email-input"
                  value={email}
                  onChangeText={setEmail}
                  placeholder="driver@example.com"
                  placeholderTextColor={obsidian.ivorySubtle}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoComplete="email"
                  textContentType="emailAddress"
                  style={{
                    minHeight: 48,
                    borderRadius: radius.md,
                    borderCurve: "continuous",
                    borderWidth: 1,
                    borderColor: obsidian.hairlineBright,
                    backgroundColor: obsidian.canvasElevated,
                    color: obsidian.ivory,
                    paddingHorizontal: spacing.md,
                    fontFamily: fonts.sans,
                    fontSize: 15,
                  }}
                />
              </View>

              <View style={{ gap: spacing.xs }}>
                <Text
                  style={[typography.caption, { color: obsidian.ivoryMuted }]}
                >
                  PASSWORD
                </Text>
                <TextInput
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
                  style={{
                    minHeight: 48,
                    borderRadius: radius.md,
                    borderCurve: "continuous",
                    borderWidth: 1,
                    borderColor: obsidian.hairlineBright,
                    backgroundColor: obsidian.canvasElevated,
                    color: obsidian.ivory,
                    paddingHorizontal: spacing.md,
                    fontFamily: fonts.sans,
                    fontSize: 15,
                  }}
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
                icon={<Cloud size={16} color="#0A0A0C" />}
                onPress={() => void handleAuth()}
              />
            </HairlineSurface>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
