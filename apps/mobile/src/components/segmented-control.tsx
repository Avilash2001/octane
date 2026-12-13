import * as Haptics from "expo-haptics";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fonts, obsidian, radius } from "@/theme";

/**
 * Hairline two-or-three-way switch for a mode (not an action): a recessed
 * obsidian track with the selected segment raised.
 */
export function SegmentedControl<Id extends string>({
  options,
  selectedId,
  onSelect,
  accessibilityLabel,
}: {
  options: readonly { id: Id; label: string }[];
  selectedId: Id;
  onSelect: (id: Id) => void;
  accessibilityLabel: string;
}) {
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={{
        flexDirection: "row",
        padding: 3,
        gap: 3,
        borderRadius: radius.md + 2,
        borderCurve: "continuous",
        backgroundColor: obsidian.canvas,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: obsidian.hairlineBright,
      }}
    >
      {options.map((option) => {
        const selected = option.id === selectedId;
        return (
          <Pressable
            key={option.id}
            testID={`segment-${option.id}`}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            onPress={() => {
              if (selected) return;
              if (process.env.EXPO_OS === "ios") {
                void Haptics.selectionAsync();
              }
              onSelect(option.id);
            }}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: 40,
              borderRadius: radius.md - 1,
              borderCurve: "continuous",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: selected
                ? obsidian.surfaceRaised
                : pressed
                  ? obsidian.surface
                  : "transparent",
              borderWidth: selected ? StyleSheet.hairlineWidth : 0,
              borderColor: obsidian.hairlineBright,
            })}
          >
            <Text
              numberOfLines={1}
              style={{
                fontFamily: selected ? fonts.sansBold : fonts.sansSemi,
                fontSize: 13,
                color: selected ? obsidian.champagneBright : obsidian.ivoryMuted,
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
