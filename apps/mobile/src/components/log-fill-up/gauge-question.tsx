import type { Gauge } from "@octane/core";
import React, { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { FullScreenPhoto } from "@/components/log-fill-up/scan-slots";
import { SelectorPills } from "@/components/log-fill-up/selector-pills";
import { obsidian, radius, typography } from "@/theme";
import { BAR_COUNT_CHOICES } from "@/view-models/add-vehicle-view-model";

const GAUGE_TYPE_OPTIONS = [
  { id: "bars", label: "Bars" },
  { id: "needle", label: "Needle" },
] as const;

const BAR_COUNT_OPTIONS = BAR_COUNT_CHOICES.map((n) => ({ id: String(n), label: String(n) }));

/**
 * Where the Gauge Reading picker goes when the Vehicle has no gauge set: the
 * Dashboard Photo with "What gauge does this Vehicle have?". A needle answers
 * at once; bars answer once their count is picked. Skipping leaves the gauge
 * unset.
 */
export function GaugeQuestion({
  photoUri,
  saving = false,
  onAnswer,
  onSkip,
}: {
  photoUri: string;
  /** The answer is being saved to the Vehicle. */
  saving?: boolean;
  onAnswer: (gauge: Gauge) => void;
  onSkip: () => void;
}) {
  const [type, setType] = useState<"bars" | "needle" | "">("");
  const [viewing, setViewing] = useState(false);

  return (
    <View testID="fill-up-gauge-question" style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Pressable
          testID="fill-up-gauge-question-photo"
          accessibilityRole="imagebutton"
          accessibilityLabel="View the Dashboard Photo"
          onPress={() => setViewing(true)}
        >
          <Image
            source={{ uri: photoUri }}
            style={{ width: 56, height: 44, borderRadius: radius.sm }}
            resizeMode="cover"
          />
        </Pressable>
        <View style={{ flex: 1, gap: 2 }}>
          <Text
            accessibilityRole="header"
            style={[typography.subhead, { color: obsidian.ivory }]}
          >
            What gauge does this Vehicle have?
          </Text>
          <Text style={[typography.caption, { color: obsidian.ivorySubtle }]}>
            Saved to the Vehicle, then read from this photo
          </Text>
        </View>
        <Pressable
          testID="fill-up-gauge-question-skip"
          accessibilityRole="button"
          accessibilityLabel="Skip"
          accessibilityHint="Leaves the gauge unset"
          disabled={saving}
          onPress={onSkip}
          hitSlop={8}
          style={({ pressed }) => ({
            minHeight: 44,
            paddingHorizontal: 8,
            justifyContent: "center",
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Text style={[typography.subhead, { color: obsidian.ivoryMuted }]}>Skip</Text>
        </Pressable>
      </View>
      {/* The pills carry their own 20pt gutter; cancel the form's. */}
      <View style={{ marginHorizontal: -20, gap: 8 }}>
        <SelectorPills<"bars" | "needle" | "">
          accessibilityLabel="Fuel gauge"
          testIDPrefix="fill-up-gauge-question-type"
          options={GAUGE_TYPE_OPTIONS}
          selectedId={type}
          onSelect={(id) => {
            if (saving) return;
            setType(id);
            if (id === "needle") onAnswer({ type: "needle" });
          }}
        />
        {type === "bars" ? (
          <>
            <Text
              style={[typography.caption, { color: obsidian.ivorySubtle, paddingHorizontal: 20 }]}
            >
              Bars on a full tank
            </Text>
            <SelectorPills
              accessibilityLabel="Bars on a full tank"
              testIDPrefix="fill-up-gauge-question-bars"
              options={BAR_COUNT_OPTIONS}
              selectedId=""
              onSelect={(id) => {
                if (!saving) onAnswer({ type: "bars", barCount: Number(id) });
              }}
            />
          </>
        ) : null}
      </View>
      {viewing ? <FullScreenPhoto uri={photoUri} onClose={() => setViewing(false)} /> : null}
    </View>
  );
}
