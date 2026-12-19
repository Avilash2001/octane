import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Settings } from "lucide-react-native";
import React from "react";
import { Text, View } from "react-native";
import { CircleIconButton } from "@/components/circle-icon-button";
import { OctaneLogo } from "@/components/octane-logo";
import { TopStatusPills } from "@/components/top-status-pills";
import type { SyncAccountState } from "@/state/octane-store";
import { fonts, obsidian, typography } from "@/theme";

/** The one Settings gear: the right end of every tab's header row. */
function SettingsGear() {
  return (
    <CircleIconButton
      testID="tab-header-open-settings"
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

/**
 * Shared top-of-tab header: the Octane mark and wordmark, then the location and
 * Sync Profile pills and the Settings gear on one row (identical on every tab,
 * so it never jumps when switching), then an optional editorial title and
 * summary line. On a narrow phone the pills shrink and truncate; the wordmark
 * and the gear keep their size.
 */
export function TabHeader({
  locationLabel,
  syncState,
  title,
  summary,
  summaryTestID,
}: {
  locationLabel: string;
  syncState: SyncAccountState;
  title?: string;
  summary?: string;
  summaryTestID?: string;
}) {
  return (
    <View style={{ gap: 18 }}>
      <View
        testID="tab-header-top-row"
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
        }}
      >
        <View
          accessible
          accessibilityRole={title ? undefined : "header"}
          accessibilityLabel={title ? "Octane" : "Octane Overview"}
          style={{ flexDirection: "row", alignItems: "center", gap: 9, flexShrink: 0 }}
        >
          <OctaneLogo size={26} />
          <Text
            numberOfLines={1}
            style={{
              fontFamily: fonts.monoBold,
              fontSize: 12,
              letterSpacing: 2.6,
              color: obsidian.ivory,
            }}
          >
            OCTANE
          </Text>
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: 8,
            flexShrink: 1,
            minWidth: 0,
          }}
        >
          <TopStatusPills locationLabel={locationLabel} syncState={syncState} />
          <View style={{ flexShrink: 0 }}>
            <SettingsGear />
          </View>
        </View>
      </View>

      {title ? (
        <View style={{ gap: 6 }}>
          <View testID="tab-header-title-row">
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              style={[
                typography.editorialHeadline,
                { fontSize: 34, lineHeight: 40, color: obsidian.ivory },
              ]}
            >
              {title}
            </Text>
          </View>
          {summary ? (
            <Text
              testID={summaryTestID}
              numberOfLines={1}
              style={[typography.micro, { color: obsidian.ivorySubtle, letterSpacing: 1.4 }]}
            >
              {summary}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
