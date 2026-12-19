import * as Haptics from "expo-haptics";
import { ChevronRight } from "lucide-react-native";
import React from "react";
import { Pressable, Text, View } from "react-native";
import { HairlineDivider } from "@/components/hairline";
import { InsightsSectionLabel } from "@/components/insights/insights-sections";
import { fonts, obsidian, spacing, typography } from "@/theme";

/**
 * A Settings section: micro-caps label, then its rows with hairlines between
 * them, like the city list in the Benchmark Selector.
 */
export function SettingsSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View>
      <InsightsSectionLabel title={title} />
      {rows.map((child, index) => (
        <React.Fragment key={index}>
          {index > 0 ? <HairlineDivider /> : null}
          {child}
        </React.Fragment>
      ))}
    </View>
  );
}

/**
 * One Settings row: a label with an optional supporting line on the left, a
 * value on the right. With `onPress` it becomes a 52pt navigation row with a
 * chevron (a danger row is an action: no chevron); without, it is plain
 * read-only information.
 */
export function SettingsRow({
  testID,
  label,
  detail,
  detailLines = 1,
  value,
  leading,
  onPress,
  accessibilityLabel,
  tone = "default",
}: {
  testID: string;
  label: string;
  detail?: string;
  /** Lines the supporting line may wrap to before it truncates. Defaults to 1. */
  detailLines?: number;
  value?: string;
  leading?: React.ReactNode;
  onPress?: () => void;
  /** Defaults to the label. */
  accessibilityLabel?: string;
  /**
   * "danger" marks a destructive action rather than navigation: crimson, no
   * chevron, and muted while the row is inert.
   */
  tone?: "default" | "danger";
}) {
  const labelColor =
    tone === "danger"
      ? onPress
        ? obsidian.crimson
        : obsidian.ivorySubtle
      : obsidian.ivory;
  const content = (
    <>
      {leading}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[typography.subhead, { color: labelColor }]}>{label}</Text>
        {detail ? (
          <Text
            numberOfLines={detailLines}
            style={[typography.caption, { color: obsidian.ivorySubtle }]}
          >
            {detail}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text
          selectable={!onPress}
          numberOfLines={1}
          style={{
            fontFamily: fonts.mono,
            fontSize: 13,
            color: obsidian.ivoryMuted,
            flexShrink: 1,
            maxWidth: "55%",
          }}
        >
          {value}
        </Text>
      ) : null}
      {onPress && tone !== "danger" ? (
        <ChevronRight size={16} color={obsidian.ivorySubtle} strokeWidth={2} />
      ) : null}
    </>
  );

  const rowStyle = {
    minHeight: 52,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: spacing.md,
    paddingVertical: spacing.sm,
  };

  if (!onPress) {
    return (
      <View testID={testID} style={rowStyle}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={() => {
        if (process.env.EXPO_OS === "ios") {
          void Haptics.selectionAsync();
        }
        onPress();
      }}
      style={({ pressed }) => ({
        ...rowStyle,
        backgroundColor: pressed ? obsidian.surface : "transparent",
      })}
    >
      {content}
    </Pressable>
  );
}
