import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { MapPin } from "lucide-react-native";
import React from "react";
import { Pressable, Text, View } from "react-native";
import type { SyncAccountState } from "@/state/octane-store";
import { fonts, obsidian } from "@/theme";

export interface TopStatusPillsProps {
  locationLabel: string;
  syncState: SyncAccountState;
  onOpenSyncProfile?: () => void;
}

/**
 * Compact header status pills: the location pill opens the Benchmark Selector
 * sheet (city override + GPS refresh), then the Sync Profile pill that opens
 * its sheet (the tab header's Settings gear follows it).
 * Each pill satisfies >= 44x44pt effective touch area via hitSlop.
 */
export function TopStatusPills({
  locationLabel,
  syncState,
  onOpenSyncProfile,
}: TopStatusPillsProps) {
  const isConnected = Boolean(syncState.userId);
  const statusLabel = isConnected ? "Synced" : "Local";
  // "Bengaluru, IN" → "Bengaluru": the pill only needs the city to stay compact.
  const cityLabel = locationLabel.split(",")[0]?.trim() || locationLabel;

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1, minWidth: 0 }}>
      <Pressable
        testID="location-benchmark-pill"
        accessibilityRole="button"
        accessibilityLabel={`Open Benchmark Selector — ${locationLabel}`}
        onPress={() => {
          if (process.env.EXPO_OS === "ios") {
            void Haptics.selectionAsync();
          }
          router.push("/benchmark-selector");
        }}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={({ pressed }) => ({
          // On a narrow phone this pill gives up width first: the city truncates.
          flexShrink: 1,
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
            flexShrink: 1,
            maxWidth: 96,
          }}
        >
          {cityLabel}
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
          flexShrink: 0,
          minHeight: 34,
          minWidth: 44,
          paddingHorizontal: 12,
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
