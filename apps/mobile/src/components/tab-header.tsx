import React from "react";
import { Text, View } from "react-native";
import { OctaneLogo } from "@/components/octane-logo";
import { TopStatusPills } from "@/components/top-status-pills";
import type { SyncAccountState } from "@/state/octane-store";
import { fonts, obsidian, typography } from "@/theme";

/**
 * Shared top-of-tab header: the Octane mark and wordmark with the location and
 * Sync Profile pills on one row (identical on every tab, so it never jumps when
 * switching), then an optional editorial title and summary line, with room
 * for one control at its right so the pill row never has to make space.
 */
export function TabHeader({
  locationLabel,
  syncState,
  title,
  summary,
  summaryTestID,
  titleAccessory,
}: {
  locationLabel: string;
  syncState: SyncAccountState;
  title?: string;
  summary?: string;
  summaryTestID?: string;
  /** A control at the right of the title row (e.g. the Garage's Settings gear). */
  titleAccessory?: React.ReactNode;
}) {
  return (
    <View style={{ gap: 18 }}>
      <View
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
          style={{ flexDirection: "row", alignItems: "center", gap: 9, flexShrink: 1 }}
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
        <TopStatusPills locationLabel={locationLabel} syncState={syncState} />
      </View>

      {title ? (
        <View
          testID="tab-header-title-row"
          style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
        >
          <View style={{ flex: 1, gap: 6 }}>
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
          {titleAccessory}
        </View>
      ) : null}
    </View>
  );
}
