import * as Haptics from "expo-haptics";
import { ChevronRight } from "lucide-react-native";
import React from "react";
import { Pressable, Text, View } from "react-native";
import { HairlineDivider } from "@/components/hairline";
import { InsightsSectionLabel } from "@/components/insights/insights-sections";
import { fonts, obsidian, spacing, typography } from "@/theme";

const TABULAR = { fontVariant: ["tabular-nums" as const] };

/**
 * A Settings section: micro-caps label, then its rows separated by hairlines
 * and framed top and bottom, so sections read as one list.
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
      <HairlineDivider />
      {rows.map((child, index) => (
        <React.Fragment key={index}>
          {index > 0 ? <HairlineDivider /> : null}
          {child}
        </React.Fragment>
      ))}
      <HairlineDivider />
    </View>
  );
}

/**
 * One Settings row: a label with an optional supporting line on the left, a
 * value on the right. With `onPress` it becomes a 52pt navigation row with a
 * chevron; without, it is plain read-only information.
 */
export function SettingsRow({
  testID,
  label,
  detail,
  value,
  leading,
  onPress,
  accessibilityLabel,
}: {
  testID: string;
  label: string;
  detail?: string;
  value?: string;
  leading?: React.ReactNode;
  onPress?: () => void;
  /** Defaults to "label: value, detail". */
  accessibilityLabel?: string;
}) {
  const content = (
    <>
      {leading}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[typography.subhead, { color: obsidian.ivory }]}>{label}</Text>
        {detail ? (
          <Text
            numberOfLines={1}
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
            ...TABULAR,
          }}
        >
          {value}
        </Text>
      ) : null}
      {onPress ? (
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

  const spokenLabel =
    accessibilityLabel ??
    [label, [value, detail].filter(Boolean).join(", ")].filter(Boolean).join(": ");

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={spokenLabel}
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
