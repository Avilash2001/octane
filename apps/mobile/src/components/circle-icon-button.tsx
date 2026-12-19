import React from "react";
import { Pressable } from "react-native";
import { obsidian, radius } from "@/theme";

/**
 * Round 40pt icon control on a hairline-bordered surface, with hitSlop for a
 * 44pt touch target: the sheet close button and the tab header's Settings gear.
 */
export function CircleIconButton({
  testID,
  accessibilityLabel,
  onPress,
  children,
}: {
  testID: string;
  accessibilityLabel: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: radius.full,
        backgroundColor: pressed ? obsidian.surfaceRaised : obsidian.surface,
        borderWidth: 1,
        borderColor: obsidian.hairline,
        alignItems: "center",
        justifyContent: "center",
      })}
    >
      {children}
    </Pressable>
  );
}
