import type { FullFill, GaugeReading } from "@octane/core";
import * as Haptics from "expo-haptics";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fonts, obsidian, radius, typography } from "@/theme";
import type { GaugeRowMark } from "@/view-models/log-fill-up-view-model";

function selectionHaptic() {
  if (process.env.EXPO_OS === "ios") void Haptics.selectionAsync();
}

/**
 * One-tap "Tank full" toggle: whether this Fill-Up left the tank full. It
 * shows the Full Fill guess until the rider taps it.
 */
export function TankFullToggle({
  value,
  guessed = false,
  onChange,
}: {
  value: FullFill;
  /** The value shown is Octane's guess, not the rider's answer. */
  guessed?: boolean;
  onChange: (value: FullFill) => void;
}) {
  const checked = value === "full";
  return (
    <Pressable
      testID="fill-up-tank-full"
      accessibilityRole="switch"
      accessibilityLabel="Tank full"
      accessibilityHint={guessed ? "Guessed from the amounts" : undefined}
      accessibilityState={{ checked }}
      onPress={() => {
        selectionHaptic();
        onChange(checked ? "partial" : "full");
      }}
      style={({ pressed }) => ({
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View style={{ flexShrink: 1, gap: 2 }}>
        <Text style={[typography.micro, { color: obsidian.ivoryMuted }]}>Tank full</Text>
        <Text style={[typography.caption, { color: obsidian.ivorySubtle }]}>
          {checked ? "Filled until the pump stopped" : "Partial fill"}
          {guessed ? (
            <Text testID="fill-up-tank-full-guessed">{" · guessed from the amounts"}</Text>
          ) : null}
        </Text>
      </View>
      <View
        style={{
          width: 46,
          height: 28,
          borderRadius: radius.full,
          padding: 3,
          justifyContent: "center",
          alignItems: checked ? "flex-end" : "flex-start",
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: checked ? obsidian.champagne : obsidian.hairlineBright,
          backgroundColor: checked ? obsidian.champagneSoft : obsidian.surface,
        }}
      >
        <View
          style={{
            width: 20,
            height: 20,
            borderRadius: 10,
            backgroundColor: checked ? obsidian.champagne : obsidian.ivorySubtle,
          }}
        />
      </View>
    </Pressable>
  );
}

/**
 * The gauge row: the Gauge Reading just before fuelling, as one tappable mark
 * per bar (eighths for a needle) plus a Reserve chip. Optional and blank by
 * default; tapping the chosen mark again clears it.
 */
export function GaugeRow({
  marks,
  value,
  onChange,
}: {
  marks: readonly GaugeRowMark[];
  value: GaugeReading | null;
  onChange: (value: GaugeReading | null) => void;
}) {
  const pick = (reading: GaugeReading) => {
    selectionHaptic();
    onChange(value === reading ? null : reading);
  };
  const reserve = value === "reserve";
  const filledTo = typeof value === "number" ? value : 0;

  return (
    <View testID="fill-up-gauge-row" style={{ gap: 8 }}>
      <Text style={[typography.micro, { color: obsidian.ivoryMuted }]}>
        Gauge before fuelling · optional
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Pressable
          testID="fill-up-gauge-reserve"
          accessibilityRole="button"
          accessibilityLabel="Reserve"
          accessibilityState={{ selected: reserve }}
          onPress={() => pick("reserve")}
          style={{
            minHeight: 44,
            paddingHorizontal: 12,
            marginRight: 4,
            borderRadius: radius.full,
            justifyContent: "center",
            borderWidth: reserve ? 1 : StyleSheet.hairlineWidth,
            borderColor: reserve ? obsidian.crimson : obsidian.hairlineBright,
            backgroundColor: reserve ? obsidian.crimsonSoft : obsidian.surface,
          }}
        >
          <Text
            style={{
              fontFamily: reserve ? fonts.sansBold : fonts.sansSemi,
              fontSize: 13,
              color: reserve ? obsidian.crimson : obsidian.ivoryMuted,
            }}
          >
            Reserve
          </Text>
        </Pressable>
        {marks.map((mark) => {
          const filled = mark.reading <= filledTo;
          return (
            <Pressable
              key={mark.reading}
              testID={`fill-up-gauge-mark-${mark.reading}`}
              accessibilityRole="button"
              accessibilityLabel={mark.accessibilityLabel}
              accessibilityState={{ selected: value === mark.reading }}
              onPress={() => pick(mark.reading)}
              hitSlop={{ top: 4, bottom: 4 }}
              style={{ flex: 1, minHeight: 44, justifyContent: "center" }}
            >
              <View
                style={{
                  height: 20,
                  borderRadius: 3,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: filled ? obsidian.champagne : obsidian.hairlineBright,
                  backgroundColor: filled ? obsidian.champagne : obsidian.surface,
                }}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
