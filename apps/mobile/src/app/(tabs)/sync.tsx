import {
  CheckCircle2,
  Cloud,
  CloudOff,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from "lucide-react-native";
import React, { useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { OctaneButton, OctaneCard, SectionHeader } from "@/components/ui-primitives";
import { useOctaneStore } from "@/state/octane-store";
import { radius, spacing, typography, useOctaneColors } from "@/theme";

export default function CloudSyncScreen() {
  const colors = useOctaneColors();
  const insets = useSafeAreaInsets();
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
      setErrorMsg(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: insets.top + spacing.md,
          paddingHorizontal: spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.lg,
        }}
      >
        <View style={{ gap: 2 }}>
          <Text style={[typography.title, { color: colors.textPrimary }]}>
            Optional Cloud Sync
          </Text>
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            All Octane features work 100% locally without signing in.
          </Text>
        </View>

        {/* Local Device Status */}
        <OctaneCard style={{ gap: spacing.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: radius.md,
                backgroundColor: colors.emeraldSoft,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ShieldCheck size={20} color={colors.emerald} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.headline, { color: colors.textPrimary }]}>
                Stored Locally on This Phone
              </Text>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                {vehicles.length} vehicles • {fillUps.length} refueling entries
              </Text>
            </View>
          </View>
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            Sign in only if you want encrypted multi-phone sync via Supabase.
            Your existing local entries automatically merge when you connect.
          </Text>
        </OctaneCard>

        {!syncState.isConfigured ? (
          <OctaneCard style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <CloudOff size={18} color={colors.accent} />
              <Text style={[typography.headline, { color: colors.textPrimary }]}>
                Supabase Env Not Connected Yet
              </Text>
            </View>
            <Text style={[typography.subhead, { color: colors.textSecondary }]}>
              Local mode is active. To enable multi-phone cloud sync in your
              build, run the SQL schema in{" "}
              <Text selectable style={{ color: colors.accent }}>
                packages/sync/supabase/schema.sql
              </Text>{" "}
              and set{" "}
              <Text selectable style={{ color: colors.textPrimary }}>
                EXPO_PUBLIC_SUPABASE_URL
              </Text>{" "}
              and{" "}
              <Text selectable style={{ color: colors.textPrimary }}>
                EXPO_PUBLIC_SUPABASE_ANON_KEY
              </Text>
              .
            </Text>
          </OctaneCard>
        ) : syncState.userId ? (
          <OctaneCard elevated style={{ gap: spacing.md }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: radius.md,
                  backgroundColor: colors.emeraldSoft,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <CheckCircle2 size={20} color={colors.emerald} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[typography.headline, { color: colors.textPrimary }]}>
                  Cloud Sync Connected
                </Text>
                <Text
                  selectable
                  style={[typography.caption, { color: colors.textSecondary }]}
                >
                  {syncState.userEmail ?? syncState.userId}
                </Text>
              </View>
            </View>

            <Text style={[typography.caption, { color: colors.textMuted }]}>
              Last synced:{" "}
              {syncState.lastSyncedAt
                ? new Date(syncState.lastSyncedAt).toLocaleString()
                : "Not synced yet"}
            </Text>

            {syncState.error ? (
              <Text
                selectable
                style={[typography.caption, { color: colors.danger }]}
              >
                {syncState.error}
              </Text>
            ) : null}

            <OctaneButton
              title={syncState.isSyncing ? "Syncing..." : "Sync Across Devices Now"}
              loading={syncState.isSyncing}
              icon={<RefreshCw size={17} color={colors.accentContrast} />}
              onPress={() => void syncNow()}
            />

            <OctaneButton
              title="Sign Out (Keep Local Data)"
              variant="secondary"
              icon={<LogOut size={16} color={colors.textPrimary} />}
              onPress={() => void signOut()}
            />
          </OctaneCard>
        ) : (
          <View style={{ gap: spacing.sm }}>
            <SectionHeader title="Connect Account for Multi-Phone Sync" />
            <OctaneCard style={{ gap: spacing.md }}>
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <OctaneButton
                  title="Sign In"
                  variant={mode === "signin" ? "primary" : "secondary"}
                  onPress={() => setMode("signin")}
                  style={{ flex: 1 }}
                />
                <OctaneButton
                  title="Create Account"
                  variant={mode === "signup" ? "primary" : "secondary"}
                  onPress={() => setMode("signup")}
                  style={{ flex: 1 }}
                />
              </View>

              <View style={{ gap: spacing.xs }}>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  Email
                </Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="driver@example.com"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoComplete="email"
                  textContentType="emailAddress"
                  style={{
                    minHeight: 46,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceMuted,
                    color: colors.textPrimary,
                    paddingHorizontal: spacing.md,
                    ...typography.body,
                  }}
                />
              </View>

              <View style={{ gap: spacing.xs }}>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  Password
                </Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Minimum 6 characters"
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  textContentType={mode === "signup" ? "newPassword" : "password"}
                  style={{
                    minHeight: 46,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceMuted,
                    color: colors.textPrimary,
                    paddingHorizontal: spacing.md,
                    ...typography.body,
                  }}
                />
              </View>

              {errorMsg ? (
                <Text
                  selectable
                  style={[typography.caption, { color: colors.danger }]}
                >
                  {errorMsg}
                </Text>
              ) : null}
              {feedback ? (
                <Text
                  selectable
                  style={[typography.caption, { color: colors.emerald }]}
                >
                  {feedback}
                </Text>
              ) : null}

              <OctaneButton
                title={mode === "signin" ? "Sign In & Enable Sync" : "Create Sync Account"}
                loading={busy}
                icon={<Cloud size={17} color={colors.accentContrast} />}
                onPress={() => void handleAuth()}
              />
            </OctaneCard>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
