import { Camera, ImagePlus, X } from "lucide-react-native";
import React, { useState } from "react";
import { Image, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CircleIconButton } from "@/components/circle-icon-button";
import { obsidian, radius, typography } from "@/theme";
import { SCAN_PHOTO_KINDS, type ScanPhotoKind } from "@/scan/scan-reader";

/** Each photo slot's words: on the slot, and on the camera's framing guide. */
export const SCAN_SLOT_COPY: Record<
  ScanPhotoKind,
  { title: string; photo: string; hint: string; guide: string }
> = {
  dashboard: {
    title: "1 · Dashboard",
    photo: "Dashboard Photo",
    hint: "Before fuelling",
    guide: "Ignition on, before fuelling",
  },
  pump: {
    title: "2 · Pump",
    photo: "Pump Photo",
    hint: "After the pump stops",
    guide: "Wait until the pump stops",
  },
};

/**
 * The two Scan photo slots above the Log Fill-Up inputs. A slot opens the
 * camera, or picks a photo from the gallery, then shows its photo's
 * thumbnail, which opens full screen.
 */
export function ScanSlots({
  photos,
  cameraDenied,
  onOpenCamera,
  onImport,
  onOpenSettings,
}: {
  photos: Partial<Record<ScanPhotoKind, string>>;
  /** Camera permission was refused: say so and offer Settings. */
  cameraDenied: boolean;
  onOpenCamera: (slot: ScanPhotoKind) => void;
  /** Picks this slot's photo from the gallery instead, for backfilling. */
  onImport: (slot: ScanPhotoKind) => void;
  onOpenSettings: () => void;
}) {
  const [viewing, setViewing] = useState<string | null>(null);

  return (
    <View style={{ paddingHorizontal: 20, gap: 10 }}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        {SCAN_PHOTO_KINDS.map((slot) => (
          <PhotoSlot
            key={slot}
            slot={slot}
            photoUri={photos[slot]}
            onPress={() => onOpenCamera(slot)}
            onImport={() => onImport(slot)}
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
  onPress,
  onImport,
  onView,
}: {
  slot: ScanPhotoKind;
  photoUri: string | undefined;
  onPress: () => void;
  onImport: () => void;
  onView: (uri: string) => void;
}) {
  const copy = SCAN_SLOT_COPY[slot];
  return (
    <Pressable
      testID={`scan-slot-${slot}`}
      accessibilityRole="button"
      accessibilityLabel={`${copy.title} photo`}
      accessibilityHint={photoUri ? "Take it again" : copy.hint}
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
      })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={[typography.micro, { color: obsidian.ivory }]}>{copy.title}</Text>
        <Pressable
          testID={`scan-slot-${slot}-gallery`}
          accessibilityRole="button"
          accessibilityLabel={`Pick the ${slot} photo from the gallery`}
          onPress={onImport}
          hitSlop={10}
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
        >
          <ImagePlus size={18} color={obsidian.ivoryMuted} />
        </Pressable>
      </View>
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
          <Camera size={18} color={obsidian.champagne} />
          <Text style={[typography.footnote, { flexShrink: 1, color: obsidian.ivorySubtle }]}>
            {copy.hint}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

/** A Scan photo full screen, to check a field against what the display showed. */
export function FullScreenPhoto({ uri, onClose }: { uri: string; onClose: () => void }) {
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
