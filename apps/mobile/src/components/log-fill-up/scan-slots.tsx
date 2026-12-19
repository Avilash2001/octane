import { Camera, X } from "lucide-react-native";
import React, { useState } from "react";
import { Image, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CircleIconButton } from "@/components/circle-icon-button";
import { obsidian, radius, typography } from "@/theme";
import type { ScanSlot } from "@/view-models/log-fill-up-view-model";

const SLOT_COPY: Record<ScanSlot, { title: string; hint: string }> = {
  dashboard: { title: "1 · Dashboard", hint: "Coming soon" },
  pump: { title: "2 · Pump", hint: "After the pump stops" },
};

/** Slots that read in this build; the Dashboard Photo comes next. */
const READING_SLOTS: ReadonlySet<ScanSlot> = new Set(["pump"]);

/**
 * The two Scan photo slots above the Log Fill-Up inputs. A slot opens the
 * camera, then shows its photo's thumbnail, which opens full screen.
 */
export function ScanSlots({
  photos,
  cameraDenied,
  onOpenCamera,
  onOpenSettings,
}: {
  photos: Partial<Record<ScanSlot, string>>;
  /** Camera permission was refused: say so and offer Settings. */
  cameraDenied: boolean;
  onOpenCamera: (slot: ScanSlot) => void;
  onOpenSettings: () => void;
}) {
  const [viewing, setViewing] = useState<string | null>(null);

  return (
    <View style={{ paddingHorizontal: 20, gap: 10 }}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        {(["dashboard", "pump"] as const).map((slot) => (
          <PhotoSlot
            key={slot}
            slot={slot}
            photoUri={photos[slot]}
            enabled={READING_SLOTS.has(slot)}
            onPress={() => onOpenCamera(slot)}
            onView={setViewing}
          />
        ))}
      </View>
      {cameraDenied ? (
        <View
          testID="scan-camera-denied"
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <Text style={[typography.footnote, { flex: 1, color: obsidian.ivoryMuted }]}>
            The camera is off for Octane. Turn it on in Settings, or type the values below.
          </Text>
          <Pressable
            testID="scan-open-settings"
            accessibilityRole="button"
            onPress={onOpenSettings}
            hitSlop={8}
          >
            <Text style={[typography.subhead, { color: obsidian.champagne }]}>Open Settings</Text>
          </Pressable>
        </View>
      ) : null}
      {viewing ? <FullScreenPhoto uri={viewing} onClose={() => setViewing(null)} /> : null}
    </View>
  );
}

function PhotoSlot({
  slot,
  photoUri,
  enabled,
  onPress,
  onView,
}: {
  slot: ScanSlot;
  photoUri: string | undefined;
  enabled: boolean;
  onPress: () => void;
  onView: (uri: string) => void;
}) {
  const copy = SLOT_COPY[slot];
  return (
    <Pressable
      testID={`scan-slot-${slot}`}
      accessibilityRole="button"
      accessibilityLabel={`${copy.title} photo`}
      accessibilityHint={enabled ? (photoUri ? "Take it again" : copy.hint) : copy.hint}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 96,
        padding: 12,
        gap: 8,
        borderRadius: radius.md,
        borderCurve: "continuous",
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: photoUri ? obsidian.champagne : obsidian.hairlineBright,
        backgroundColor: pressed ? obsidian.surfaceRaised : obsidian.surface,
        opacity: enabled ? 1 : 0.55,
      })}
    >
      <Text style={[typography.micro, { color: obsidian.ivory }]}>{copy.title}</Text>
      {photoUri ? (
        <Pressable
          testID={`scan-slot-${slot}-thumbnail`}
          accessibilityRole="imagebutton"
          accessibilityLabel={`View the ${slot} photo`}
          onPress={() => onView(photoUri)}
          style={{ flex: 1 }}
        >
          <Image
            source={{ uri: photoUri }}
            style={{ flex: 1, minHeight: 48, borderRadius: radius.sm }}
            resizeMode="cover"
          />
        </Pressable>
      ) : (
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Camera size={18} color={enabled ? obsidian.champagne : obsidian.ivorySubtle} />
          <Text style={[typography.footnote, { flexShrink: 1, color: obsidian.ivorySubtle }]}>
            {copy.hint}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

function FullScreenPhoto({ uri, onClose }: { uri: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View testID="scan-photo-full" style={{ flex: 1, backgroundColor: "#000" }}>
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="contain" />
        <View style={{ position: "absolute", top: insets.top + 12, right: 20 }}>
          <CircleIconButton
            testID="scan-photo-full-close"
            accessibilityLabel="Close photo"
            onPress={onClose}
          >
            <X size={20} color={obsidian.ivory} />
          </CircleIconButton>
        </View>
      </View>
    </Modal>
  );
}
