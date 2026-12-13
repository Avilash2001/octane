import React from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { obsidian, radius, spacing } from "@/theme";

export function HairlineDivider({
  vertical = false,
  bright = false,
  style,
}: {
  vertical?: boolean;
  bright?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const color = bright ? obsidian.hairlineBright : obsidian.hairline;
  return (
    <View
      style={[
        vertical
          ? { width: StyleSheet.hairlineWidth, backgroundColor: color }
          : { height: StyleSheet.hairlineWidth, backgroundColor: color },
        style,
      ]}
    />
  );
}

export function HairlineSurface({
  children,
  raised = false,
  style,
}: {
  children: React.ReactNode;
  raised?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        {
          backgroundColor: raised ? obsidian.surfaceRaised : obsidian.surface,
          borderRadius: radius.lg,
          borderCurve: "continuous",
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: raised ? obsidian.hairlineBright : obsidian.hairline,
          padding: spacing.lg,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
