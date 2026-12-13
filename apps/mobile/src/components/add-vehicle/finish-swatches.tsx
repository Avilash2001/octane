import * as Haptics from "expo-haptics";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import { obsidian, radius, typography } from "@/theme";
import {
  METALLIC_FINISHES,
  type MetallicFinish,
  type MetallicFinishId,
} from "@/theme/metallic-finishes";

const SWATCH_SIZE = 52;
const DISC_SIZE = 40;

/** The 5 curated metallic finishes as brushed-metal discs with a selection ring. */
export function FinishSwatches({
  selectedId,
  onSelect,
}: {
  selectedId: MetallicFinishId;
  onSelect: (id: MetallicFinishId) => void;
}) {
  const selected =
    METALLIC_FINISHES.find((f) => f.id === selectedId) ?? METALLIC_FINISHES[0]!;

  return (
    <View style={{ gap: 12, paddingHorizontal: 20 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: 12,
        }}
      >
        <Text
          accessibilityRole="header"
          style={[typography.micro, { color: obsidian.ivoryMuted }]}
        >
          Metallic Finish
        </Text>
        <Text
          testID="finish-selected-label"
          accessibilityLiveRegion="polite"
          numberOfLines={1}
          style={[typography.caption, { color: selected.accent, flexShrink: 1 }]}
        >
          {selected.label}
        </Text>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        {METALLIC_FINISHES.map((finish) => (
          <FinishSwatch
            key={finish.id}
            finish={finish}
            selected={finish.id === selectedId}
            onPress={() => {
              if (finish.id === selectedId) return;
              if (process.env.EXPO_OS === "ios") {
                void Haptics.selectionAsync();
              }
              onSelect(finish.id);
            }}
          />
        ))}
      </View>
    </View>
  );
}

function FinishSwatch({
  finish,
  selected,
  onPress,
}: {
  finish: MetallicFinish;
  selected: boolean;
  onPress: () => void;
}) {
  const gradientId = `swatch-${finish.id}`;
  const r = DISC_SIZE / 2;

  return (
    <Pressable
      testID={`finish-swatch-${finish.id}`}
      accessibilityRole="button"
      accessibilityLabel={finish.label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        width: SWATCH_SIZE,
        height: SWATCH_SIZE,
        borderRadius: radius.full,
        borderWidth: selected ? 1.5 : StyleSheet.hairlineWidth,
        borderColor: selected ? finish.accent : obsidian.hairline,
        alignItems: "center",
        justifyContent: "center",
        boxShadow: selected ? `0 0 16px ${finish.glow}` : undefined,
      }}
    >
      <Svg width={DISC_SIZE} height={DISC_SIZE}>
        <Defs>
          <LinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={finish.accent} stopOpacity="0.9" />
            <Stop offset="38%" stopColor={finish.gradientStart} />
            <Stop offset="100%" stopColor={finish.gradientEnd} />
          </LinearGradient>
        </Defs>
        <Circle cx={r} cy={r} r={r - 0.5} fill={`url(#${gradientId})`} />
        <Circle
          cx={r}
          cy={r}
          r={r - 0.5}
          fill="none"
          stroke={obsidian.specularTop}
          strokeWidth={1}
        />
      </Svg>
    </Pressable>
  );
}
