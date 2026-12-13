import { ChevronDown, ChevronUp } from "lucide-react-native";
import React from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { fonts, obsidian, radius, typography } from "@/theme";
import { SelectorPills } from "@/components/log-fill-up/selector-pills";

export const TIME_OPTIONS = [
  { id: "0", label: "Now" },
  { id: "1", label: "Yesterday" },
  { id: "2", label: "2 days ago" },
] as const;

export type TimeOptionId = (typeof TIME_OPTIONS)[number]["id"];

/**
 * Progressive disclosure for the optional extras (timestamp, station, notes):
 * collapsed to one summary row so the pump flow stays three inputs deep.
 */
export function FillUpDetails({
  expanded,
  onToggle,
  timeOption,
  onTimeOptionChange,
  stationName,
  onStationNameChange,
  notes,
  onNotesChange,
}: {
  expanded: boolean;
  onToggle: () => void;
  timeOption: TimeOptionId;
  onTimeOptionChange: (id: TimeOptionId) => void;
  stationName: string;
  onStationNameChange: (text: string) => void;
  notes: string;
  onNotesChange: (text: string) => void;
}) {
  const timeLabel = TIME_OPTIONS.find((t) => t.id === timeOption)?.label ?? "Now";
  const summary = [timeLabel, stationName.trim() || null].filter(Boolean).join(" • ");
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
        <View testID="fill-up-details" style={{ gap: 12 }}>
          <SelectorPills
            accessibilityLabel="Fill-Up time"
            testIDPrefix="fill-up-time"
            options={TIME_OPTIONS}
            selectedId={timeOption}
            onSelect={(id) => onTimeOptionChange(id as TimeOptionId)}
          />
          <View style={{ paddingHorizontal: 20, gap: 10 }}>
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
        </View>
      ) : null}
    </View>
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
