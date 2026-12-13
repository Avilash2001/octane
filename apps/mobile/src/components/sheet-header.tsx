import { router, type Href } from "expo-router";
import { X } from "lucide-react-native";
import React from "react";
import { Pressable, Text, View } from "react-native";
import { fonts, obsidian, radius, typography } from "@/theme";

/** Dismisses a sheet, or lands on `fallback` when it was opened as a deep link. */
export function closeSheet(fallback: Href) {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace(fallback);
  }
}

/**
 * Shared sheet header: editorial Playfair title, an optional supporting line
 * and a 44pt close control, so every sheet opens with the same frame.
 */
export function SheetHeader({
  title,
  subtitle,
  onClose,
  closeTestID,
  closeLabel,
}: {
  title: string;
  /** A sentence of context, or a custom node such as a location line. */
  subtitle?: React.ReactNode;
  onClose: () => void;
  closeTestID: string;
  closeLabel: string;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
      <View style={{ flex: 1, gap: 6, paddingTop: 2 }}>
        <Text
          accessibilityRole="header"
          style={{
            fontFamily: fonts.display,
            fontSize: 28,
            lineHeight: 34,
            letterSpacing: -0.4,
            color: obsidian.ivory,
          }}
        >
          {title}
        </Text>
        {typeof subtitle === "string" ? (
          <Text style={[typography.footnote, { color: obsidian.ivoryMuted }]}>
            {subtitle}
          </Text>
        ) : (
          subtitle ?? null
        )}
      </View>
      <Pressable
        testID={closeTestID}
        accessibilityRole="button"
        accessibilityLabel={closeLabel}
        hitSlop={8}
        onPress={onClose}
        style={({ pressed }) => ({
          width: 40,
          height: 40,
          borderRadius: radius.full,
          backgroundColor: pressed ? obsidian.surfaceRaised : obsidian.surface,
          borderWidth: 1,
          borderColor: obsidian.hairline,
          alignItems: "center",
          justifyContent: "center",
        })}
      >
        <X size={17} color={obsidian.ivoryMuted} strokeWidth={2} />
      </Pressable>
    </View>
  );
}
