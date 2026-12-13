import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Cloud, MapPin } from "lucide-react-native";
import React from "react";
import { Pressable, Text, View } from "react-native";
import type { SyncAccountState } from "@/state/octane-store";
import { fonts, obsidian } from "@/theme";

export interface TopStatusPillsProps {
  locationLabel: string;
  syncState: SyncAccountState;
  onOpenBenchmarkSelector?: () => void;
  onOpenSyncProfile?: () => void;
}

/**
 * Compact header status pills: the location pill opens the Benchmark Selector
 * sheet (city override + GPS refresh), then the Sync Profile pill as the rightmost (top-right) element that opens the sheet.
 * Each pill satisfies >= 44x44pt effective touch area via hitSlop.
 */
export function TopStatusPills({
  locationLabel,
  syncState,
  onOpenBenchmarkSelector,
  onOpenSyncProfile,
}: TopStatusPillsProps) {
  const isConnected = Boolean(syncState.userId);
  const statusLabel = isConnected ? "Synced" : "Local";

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Pressable
        testID="location-benchmark-pill"
        accessibilityRole="button"
        accessibilityLabel={`Open Benchmark Selector — ${locationLabel}`}
        onPress={() => {
          if (process.env.EXPO_OS === "ios") {
            void Haptics.selectionAsync();
          }
          if (onOpenBenchmarkSelector) {
            onOpenBenchmarkSelector();
          } else {
            router.push("/benchmark-selector");
          }
        }}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={({ pressed }) => ({
          minHeight: 34,
          minWidth: 44,
          paddingHorizontal: 11,
          borderRadius: 999,
          backgroundColor: obsidian.surface,
          borderWidth: 1,
          borderColor: obsidian.hairline,
          flexDirection: "row",
          alignItems: "center",
          gap: 5,
          opacity: pressed ? 0.72 : 1,
        })}
      >
        <MapPin size={12} color={obsidian.emerald} strokeWidth={2.2} />
        <Text
          numberOfLines={1}
          style={{
            fontFamily: fonts.mono,
            fontSize: 11,
            color: obsidian.ivoryMuted,
            maxWidth: 110,
          }}
        >
          {locationLabel}
        </Text>
      </Pressable>
      <Pressable
        testID="sync-profile-pill"
        accessibilityRole="button"
        accessibilityLabel={
          isConnected
            ? "Open Sync Profile — Cloud Sync Connected"
            : "Open Sync Profile — Local Mode"
        }
        onPress={() => {
          if (process.env.EXPO_OS === "ios") {
            void Haptics.selectionAsync();
          }
          if (onOpenSyncProfile) {
            onOpenSyncProfile();
          } else {
            router.push("/sync-profile");
          }
        }}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={({ pressed }) => ({
          minHeight: 34,
          minWidth: 44,
          paddingHorizontal: 10,
          borderRadius: 999,
          backgroundColor: obsidian.surface,
          borderWidth: 1,
          borderColor: obsidian.hairline,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          opacity: pressed ? 0.72 : 1,
        })}
      >
        <View
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: isConnected ? obsidian.emerald : obsidian.champagne,
          }}
        />
        <Cloud size={13} color={obsidian.ivoryMuted} strokeWidth={2} />
        <Text
          style={{
            fontFamily: fonts.mono,
            fontSize: 10,
            letterSpacing: 0.6,
            color: obsidian.ivoryMuted,
          }}
        >
          {statusLabel}
        </Text>
      </Pressable>

    </View>
  );
}
