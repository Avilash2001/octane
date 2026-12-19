import React from "react";
import { Pressable, Text, View } from "react-native";
import { obsidian, typography } from "@/theme";

function formatTime(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/**
 * Says the form is a Fill-Up Draft kept across the fuelling, and offers to
 * discard it and start over.
 */
export function FillUpDraftBar({
  expiresAtMs,
  onDiscard,
}: {
  expiresAtMs: number;
  onDiscard: () => void;
}) {
  return (
    <View
      testID="fill-up-draft"
      style={{
        paddingHorizontal: 20,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
      }}
    >
      <Text style={[typography.footnote, { flex: 1, color: obsidian.ivoryMuted }]}>
        Fill-Up Draft kept on this phone until {formatTime(expiresAtMs)}
      </Text>
      <Pressable
        testID="discard-fill-up-draft"
        accessibilityRole="button"
        accessibilityLabel="Discard Fill-Up Draft"
        onPress={onDiscard}
        hitSlop={8}
      >
        <Text style={[typography.subhead, { color: obsidian.champagne }]}>Discard draft</Text>
      </Pressable>
    </View>
  );
}
