import { MS_PER_DAY } from "@octane/core";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react-native";
import React from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { fonts, obsidian, radius, typography } from "@/theme";

/** How far back a receipt can be backfilled. */
export const MAX_DAYS_AGO = 60;

/** Local calendar label for a Fill-Up logged `daysAgo` days before `referenceMs`. */
export function describeLoggedDay(daysAgo: number, referenceMs: number): string {
  if (daysAgo === 0) return "Now";
  if (daysAgo === 1) return "Yesterday";
  return new Date(referenceMs - daysAgo * MS_PER_DAY).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/**
 * Progressive disclosure for the optional extras (timestamp, station, notes):
 * collapsed to one summary row so the pump flow stays three inputs deep.
 */
export function FillUpDetails({
  expanded,
  onToggle,
  daysAgo,
  onDaysAgoChange,
  referenceMs,
  stationName,
  onStationNameChange,
  notes,
  onNotesChange,
}: {
  expanded: boolean;
  onToggle: () => void;
  /** Whole days before now the Fill-Up happened (0 = now). */
  daysAgo: number;
  onDaysAgoChange: (daysAgo: number) => void;
  /** When the flow opened; anchors the backfill day labels. */
  referenceMs: number;
  stationName: string;
  onStationNameChange: (text: string) => void;
  notes: string;
  onNotesChange: (text: string) => void;
}) {
  const dayLabel = describeLoggedDay(daysAgo, referenceMs);
  const summary = [dayLabel, stationName.trim() || null].filter(Boolean).join(" • ");
  const Chevron = expanded ? ChevronUp : ChevronDown;

  return (
    <View style={{ gap: 12 }}>
      <Pressable
        testID="fill-up-details-toggle"
        accessibilityRole="button"
        accessibilityLabel="Time, station and notes"
        accessibilityState={{ expanded }}
        onPress={onToggle}
        style={{
          minHeight: 44,
          marginHorizontal: 20,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: obsidian.hairline,
          paddingTop: 10,
        }}
      >
        <Text style={[typography.micro, { color: obsidian.ivoryMuted }]}>
          Time, station & notes
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={[typography.caption, { color: obsidian.ivorySubtle }]}>
            {summary}
          </Text>
          <Chevron size={16} color={obsidian.ivoryMuted} />
        </View>
      </Pressable>

      {expanded ? (
        <View testID="fill-up-details" style={{ paddingHorizontal: 20, gap: 10 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              minHeight: 48,
              borderRadius: radius.md,
              borderCurve: "continuous",
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: obsidian.hairlineBright,
              backgroundColor: obsidian.surface,
            }}
          >
            <StepButton
              testID="fill-up-time-earlier"
              label="One day earlier"
              disabled={daysAgo >= MAX_DAYS_AGO}
              onPress={() => onDaysAgoChange(Math.min(daysAgo + 1, MAX_DAYS_AGO))}
            >
              <ChevronLeft size={18} color={obsidian.ivory} />
            </StepButton>
            <Text
              testID="fill-up-time-label"
              accessibilityLiveRegion="polite"
              style={{ fontFamily: fonts.sansSemi, fontSize: 15, color: obsidian.ivory }}
            >
              {dayLabel}
            </Text>
            <StepButton
              testID="fill-up-time-later"
              label="One day later"
              disabled={daysAgo <= 0}
              onPress={() => onDaysAgoChange(Math.max(daysAgo - 1, 0))}
            >
              <ChevronRight size={18} color={obsidian.ivory} />
            </StepButton>
          </View>
          <DetailInput
            testID="fill-up-station"
            label="Station"
            value={stationName}
            onChangeText={onStationNameChange}
            placeholder="e.g. IndianOil, Shell, BPCL"
          />
          <DetailInput
            testID="fill-up-notes"
            label="Notes"
            value={notes}
            onChangeText={onNotesChange}
            placeholder="Trip or driving notes"
          />
        </View>
      ) : null}
    </View>
  );
}

function StepButton({
  testID,
  label,
  disabled,
  onPress,
  children,
}: {
  testID: string;
  label: string;
  disabled: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        width: 48,
        height: 48,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.3 : 1,
      }}
    >
      {children}
    </Pressable>
  );
}

function DetailInput({
  testID,
  label,
  value,
  onChangeText,
  placeholder,
}: {
  testID: string;
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
}) {
  return (
    <TextInput
      testID={testID}
      accessibilityLabel={label}
      value={value}
      onChangeText={onChangeText}
      placeholder={`${label} (optional), ${placeholder}`}
      placeholderTextColor={obsidian.ivorySubtle}
      keyboardAppearance="dark"
      returnKeyType="done"
      selectionColor={obsidian.champagne}
      style={{
        minHeight: 48,
        paddingHorizontal: 14,
        borderRadius: radius.md,
        borderCurve: "continuous",
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: obsidian.hairlineBright,
        backgroundColor: obsidian.surface,
        color: obsidian.ivory,
        fontFamily: fonts.sans,
        fontSize: 15,
      }}
    />
  );
}
