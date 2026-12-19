import type { Vehicle } from "@octane/core";
import { Gauge } from "lucide-react-native";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { NeoPopButton } from "@/components/neo-pop-button";
import { obsidian, radius, typography } from "@/theme";

/**
 * The one-time nudge for a Vehicle saved before Octane asked for its Tank
 * Capacity and gauge. Answering (saving its details) or "Not now" retires it.
 * Its gauge question is answered once the Vehicle has a gauge (say, named on
 * a Dashboard Photo), and then it asks for the Tank Capacity alone.
 */
export function CapacityNudge({
  vehicle,
  onAdd,
  onDismiss,
}: {
  vehicle: Vehicle;
  onAdd: () => void;
  onDismiss: () => void;
}) {
  const asking = vehicle.gauge ? "Tank Capacity" : "Tank Capacity and fuel gauge";
  return (
    <View
      testID="capacity-nudge"
      style={{
        gap: 12,
        padding: 16,
        borderRadius: radius.lg,
        borderCurve: "continuous",
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: obsidian.hairlineBright,
        backgroundColor: obsidian.surface,
      }}
    >
      <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
        <Gauge size={18} color={obsidian.champagne} strokeWidth={2} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text accessibilityRole="header" style={[typography.headline, { color: obsidian.ivory }]}>
            {`How big is ${vehicle.name}'s tank?`}
          </Text>
          <Text style={[typography.footnote, { color: obsidian.ivoryMuted }]}>
            {`Add its ${asking}, and Octane can work out its Fuel Economy even when you don\u2019t fill to full.`}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        <NeoPopButton
          testID="capacity-nudge-add"
          label="Add details"
          compact
          onPress={onAdd}
          style={{ flex: 1 }}
        />
        <Pressable
          testID="capacity-nudge-dismiss"
          accessibilityRole="button"
          accessibilityLabel="Not now"
          accessibilityHint={`Stops asking about ${vehicle.name}`}
          onPress={onDismiss}
          hitSlop={8}
          style={({ pressed }) => ({
            minHeight: 44,
            paddingHorizontal: 12,
            justifyContent: "center",
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Text style={[typography.subhead, { color: obsidian.ivoryMuted }]}>Not now</Text>
        </Pressable>
      </View>
    </View>
  );
}
