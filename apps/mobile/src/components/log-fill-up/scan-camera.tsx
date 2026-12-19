import * as Haptics from "expo-haptics";
import { Flashlight, FlashlightOff, X } from "lucide-react-native";
import React, { useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CircleIconButton } from "@/components/circle-icon-button";
import { obsidian, radius, typography } from "@/theme";
import {
  readScan,
  withFrame,
  type ScanContext,
  type ScanFrame,
  type ScanReading,
} from "@/scan/scan-reader";
import type { ScanPort, ScanViewfinderHandle } from "@/services/scan-port";

export interface ScanCapture {
  photoUri: string;
  reading: ScanReading;
  /** The frames it was read from, to read the same photo again (e.g. once its gauge is known). */
  frames: readonly ScanFrame[];
}

/**
 * The live camera for one photo slot: a framing guide, a torch toggle and a
 * shutter. It snaps by itself once the Scan Reader says the values are
 * steady, ticks a haptic, and hands back the photo and what was read.
 */
export function ScanCamera({
  port,
  guide,
  context,
  onCaptured,
  onClose,
}: {
  port: ScanPort;
  /** The framing guide's line, e.g. "Wait until the pump stops". */
  guide: string;
  context: ScanContext;
  onCaptured: (capture: ScanCapture) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const viewfinder = useRef<ScanViewfinderHandle>(null);
  const frames = useRef<ScanFrame[]>([]);
  // Synchronous guard: a steady frame and a shutter tap can land together.
  const snapping = useRef(false);
  const [torch, setTorch] = useState(false);
  // Assume a torch until the camera says otherwise.
  const [torchAvailable, setTorchAvailable] = useState(true);
  const { Viewfinder } = port;

  const snap = async () => {
    if (snapping.current || !viewfinder.current) return;
    snapping.current = true;
    try {
      const { uri } = await viewfinder.current.capture();
      void Haptics.selectionAsync();
      const read = frames.current;
      onCaptured({ photoUri: uri, reading: readScan(read, context), frames: read });
    } catch {
      // The capture failed: stay live so the rider can try again.
      snapping.current = false;
    }
  };

  const onFrame = (frame: ScanFrame) => {
    if (snapping.current) return;
    // The last few seconds, one frame per interval of the camera's cadence.
    const kept = withFrame(frames.current, frame);
    frames.current = kept;
    if (kept[kept.length - 1] !== frame) return;
    if (readScan(kept, context).steady) void snap();
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: "#000" }}>
        <Viewfinder
          ref={viewfinder}
          style={StyleSheet.absoluteFill}
          torch={torch}
          onTorchAvailable={setTorchAvailable}
          onFrame={onFrame}
        />
        <View
          pointerEvents="box-none"
          style={{
            flex: 1,
            paddingTop: insets.top + 12,
            paddingBottom: insets.bottom + 24,
            paddingHorizontal: 20,
            justifyContent: "space-between",
          }}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <CircleIconButton testID="scan-close" accessibilityLabel="Close camera" onPress={onClose}>
              <X size={20} color={obsidian.ivory} />
            </CircleIconButton>
            {torchAvailable ? (
              <CircleIconButton
                testID="scan-torch"
                accessibilityLabel={torch ? "Turn torch off" : "Turn torch on"}
                onPress={() => setTorch((on) => !on)}
              >
                {torch ? (
                  <Flashlight size={20} color={obsidian.champagne} />
                ) : (
                  <FlashlightOff size={20} color={obsidian.ivory} />
                )}
              </CircleIconButton>
            ) : null}
          </View>

          <View pointerEvents="none" style={{ alignItems: "center", gap: 14 }}>
            <View
              testID="scan-framing-guide"
              style={{
                width: "100%",
                aspectRatio: 1.6,
                borderRadius: radius.lg,
                borderCurve: "continuous",
                borderWidth: 2,
                borderColor: obsidian.champagne,
              }}
            />
            <Text
              style={[
                typography.subhead,
                {
                  color: obsidian.ivory,
                  textAlign: "center",
                  backgroundColor: "rgba(0, 0, 0, 0.55)",
                  borderRadius: radius.full,
                  overflow: "hidden",
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                },
              ]}
            >
              {guide}
            </Text>
          </View>

          <View style={{ alignItems: "center" }}>
            <Pressable
              testID="scan-shutter"
              accessibilityRole="button"
              accessibilityLabel="Take photo"
              onPress={() => void snap()}
              style={({ pressed }) => ({
                width: 76,
                height: 76,
                borderRadius: 38,
                borderWidth: 4,
                borderColor: obsidian.ivory,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <View
                style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: obsidian.ivory }}
              />
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
