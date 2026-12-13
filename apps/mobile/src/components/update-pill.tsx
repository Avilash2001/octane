import * as Haptics from "expo-haptics";
import { useSegments } from "expo-router";
import { RotateCw, X } from "lucide-react-native";
import React from "react";
import { Pressable, Text, View } from "react-native";
import {
  FLOATING_DOCK_HEIGHT,
  floatingDockBottom,
} from "@/components/floating-tab-dock";
import { useOctaneStore } from "@/state/octane-store";
import { fonts, obsidian, shadows } from "@/theme";

/** Gap between the pill and the top of the tab dock. */
const DOCK_GAP = 10;

/**
 * True while a sheet (Log Fill-Up, Settings, …) is presented over the tabs:
 * the route is then outside the `(tabs)` group.
 */
function useIsSheetOpen(): boolean {
  const segments = useSegments() as string[];
  return segments[0] !== "(tabs)";
}

/**
 * "Update ready · Restart": a slim champagne pill floating just above the tab
 * dock on every tab once an update has downloaded. Tapping it restarts into
 * the update; its ✕ hides it for the rest of the session. It is hidden while
 * any sheet is open, so an update never applies in the middle of logging.
 */
export function UpdatePill({ bottomInset }: { bottomInset: number }) {
  const { updates, applyUpdate, dismissUpdatePill } = useOctaneStore();
  const sheetOpen = useIsSheetOpen();

  if (updates.status.phase !== "ready" || updates.pillDismissed || sheetOpen) {
    return null;
  }

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        left: 16,
        right: 16,
        bottom: floatingDockBottom(bottomInset) + FLOATING_DOCK_HEIGHT + DOCK_GAP,
        alignItems: "center",
      }}
    >
      <View
        testID="update-pill"
        style={{
          flexDirection: "row",
          alignItems: "center",
          borderRadius: 999,
          borderCurve: "continuous",
          backgroundColor: obsidian.champagne,
          borderWidth: 1,
          borderColor: obsidian.champagneBright,
          boxShadow: shadows.glowChampagne,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Update ready. Restart to update"
          hitSlop={{ top: 6, bottom: 6, left: 6 }}
          onPress={() => {
            if (process.env.EXPO_OS === "ios") {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            }
            void applyUpdate();
          }}
          style={({ pressed }) => ({
            minHeight: 36,
            paddingLeft: 14,
            paddingRight: 6,
            flexDirection: "row",
            alignItems: "center",
            gap: 7,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <RotateCw size={14} color={obsidian.ink} strokeWidth={2.4} />
          <Text
            style={{
              fontFamily: fonts.sansBold,
              fontSize: 12,
              letterSpacing: 0.3,
              color: obsidian.ink,
            }}
          >
            Update ready · Restart
          </Text>
        </Pressable>
        <View
          style={{ width: 1, height: 16, backgroundColor: obsidian.champagneShadow }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss update"
          hitSlop={{ top: 6, bottom: 6, right: 6 }}
          onPress={dismissUpdatePill}
          style={({ pressed }) => ({
            minHeight: 36,
            minWidth: 40,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <X size={14} color={obsidian.ink} strokeWidth={2.4} />
        </Pressable>
      </View>
    </View>
  );
}
