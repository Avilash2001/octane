import { MS_PER_DAY } from "@octane/core";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react-native";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ObsidianField } from "@/components/add-vehicle/obsidian-field";
import { fonts, obsidian, radius, typography } from "@/theme";
import { MAX_DAYS_AGO } from "@/view-models/log-fill-up-view-model";

const FROM_PHOTO = "Date from photo";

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

export type FillUpTime =
  | {
      kind: "backfill";
      /** Whole days before now the Fill-Up happened (0 = now). */
      daysAgo: number;
      onDaysAgoChange: (daysAgo: number) => void;
      /** When the flow opened; anchors the backfill day labels. */
      referenceMs: number;
      /** The day was set from a gallery photo's taken-at time. */
      fromPhoto?: boolean;
    }
  | { kind: "fixed"; label: string };

/**
 * Progressive disclosure for the optional extras (timestamp, station, notes):
 * collapsed to one summary row so the pump flow stays three inputs deep.
 */
export function FillUpDetails({
  expanded,
  onToggle,
  time,
  stationName,
  onStationNameChange,
  notes,
  onNotesChange,
}: {
  expanded: boolean;
  onToggle: () => void;
  /** A backfill stepper when logging; a fixed day when editing a past Fill-Up. */
  time: FillUpTime;
  stationName: string;
  onStationNameChange: (text: string) => void;
  notes: string;
  onNotesChange: (text: string) => void;
}) {
  const dayLabel =
    time.kind === "fixed" ? time.label : describeLoggedDay(time.daysAgo, time.referenceMs);
  const fromPhoto = time.kind === "backfill" && time.fromPhoto === true;
  const summary = [dayLabel, fromPhoto ? FROM_PHOTO : null, stationName.trim() || null]
    .filter(Boolean)
    .join(" • ");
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
        <Text
          numberOfLines={1}
          style={[typography.micro, { color: obsidian.ivoryMuted, flexShrink: 0 }]}
        >
          Time, station & notes
        </Text>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: 6,
            flexShrink: 1,
            marginLeft: 12,
          }}
        >
          <Text
            numberOfLines={1}
            style={[typography.caption, { color: obsidian.ivorySubtle, flexShrink: 1 }]}
          >
            {summary}
          </Text>
          <Chevron size={16} color={obsidian.ivoryMuted} />
        </View>
      </Pressable>

      {expanded ? (
        <View testID="fill-up-details" style={{ paddingHorizontal: 20, gap: 10 }}>
          {time.kind === "fixed" ? (
            <View style={[stepperFrame, { justifyContent: "center" }]}>
              <Text
                testID="fill-up-time-label"
                style={{ fontFamily: fonts.sansSemi, fontSize: 15, color: obsidian.ivory }}
              >
                {dayLabel}
              </Text>
            </View>
          ) : (
            <BackfillStepper
              daysAgo={time.daysAgo}
              onDaysAgoChange={time.onDaysAgoChange}
              dayLabel={dayLabel}
            />
          )}
          {fromPhoto ? (
            <Text
              testID="fill-up-time-from-photo"
              style={[typography.caption, { color: obsidian.ivorySubtle, textAlign: "center" }]}
            >
              {FROM_PHOTO}
            </Text>
          ) : null}
          <ObsidianField
            testID="fill-up-station"
            label="Station · optional"
            value={stationName}
            onChangeText={onStationNameChange}
            placeholder="IndianOil, Shell, BPCL…"
          />
          <ObsidianField
            testID="fill-up-notes"
            label="Notes · optional"
            value={notes}
            onChangeText={onNotesChange}
            placeholder="Trip or driving notes"
            autoCapitalize="sentences"
            returnKeyType="done"
          />
        </View>
      ) : null}
    </View>
  );
}

const stepperFrame = {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  minHeight: 48,
  borderRadius: radius.md,
  borderCurve: "continuous",
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: obsidian.hairlineBright,
  backgroundColor: obsidian.surface,
} as const;

function BackfillStepper({
  daysAgo,
  onDaysAgoChange,
  dayLabel,
}: {
  daysAgo: number;
  onDaysAgoChange: (daysAgo: number) => void;
  dayLabel: string;
}) {
  return (
    <View style={stepperFrame}>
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
