import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { obsidian, typography } from "@/theme";
import type { FuelLeftModel } from "@/view-models/overview-view-model";

/**
 * Fuel Left for the active Vehicle, worded from its last Fill-Up: what was in
 * the tank then and where it should run out, never a claim about the level now.
 */
export function FuelLeftNote({ model }: { model: FuelLeftModel }) {
  return (
    <View
      testID="overview-fuel-left"
      accessible
      accessibilityLabel={model.accessibilityLabel}
      style={{
        marginHorizontal: 20,
        gap: 6,
        paddingBottom: 16,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderColor: obsidian.hairline,
      }}
    >
      <Text style={[typography.micro, { color: obsidian.ivorySubtle, letterSpacing: 1.8 }]}>
        {model.title}
      </Text>
      <Text selectable style={[typography.footnote, { color: obsidian.ivory }]}>
        {model.summary}
      </Text>
      {model.reserveLabel ? (
        <Text style={[typography.footnote, { color: obsidian.ivoryMuted }]}>
          {model.reserveLabel}
        </Text>
      ) : null}
    </View>
  );
}
