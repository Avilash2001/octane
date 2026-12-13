import * as Haptics from "expo-haptics";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { fonts, obsidian, radius } from "@/theme";

export interface SelectorPillOption<Id extends string = string> {
  id: Id;
  label: string;
  /** Optional colour dot (e.g. the Fuel Variant's accent). */
  dotColor?: string;
}

/** Horizontal, single-select hairline pill row with a causal selection haptic. */
export function SelectorPills<Id extends string>({
  options,
  selectedId,
  onSelect,
  testIDPrefix,
  accessibilityLabel,
}: {
  options: readonly SelectorPillOption<Id>[];
  selectedId: Id;
  onSelect: (id: Id) => void;
  testIDPrefix: string;
  accessibilityLabel: string;
}) {
  return (
    <ScrollView
      horizontal
      accessibilityLabel={accessibilityLabel}
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      // ScrollViews grow by default; inside a flexGrow form that stretches the
      // pills into tall ovals. Hold the row to its content height.
      style={{ flexGrow: 0, flexShrink: 0 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 20, alignItems: "center" }}
    >
      {options.map((option) => {
        const selected = option.id === selectedId;
        return (
          <Pressable
            key={option.id}
            testID={`${testIDPrefix}-${option.id}`}
            accessibilityRole="button"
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
              minHeight: 44,
              paddingHorizontal: 16,
              borderRadius: radius.full,
              borderWidth: selected ? 1 : StyleSheet.hairlineWidth,
              borderColor: selected ? obsidian.champagne : obsidian.hairlineBright,
              backgroundColor: selected ? obsidian.champagneSoft : obsidian.surface,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              opacity: pressed && !selected ? 0.75 : 1,
            })}
          >
            {option.dotColor ? (
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: option.dotColor,
                }}
              />
            ) : null}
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
    </ScrollView>
  );
}
