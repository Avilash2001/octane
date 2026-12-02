import type { Vehicle } from "@octane/core";
import * as Haptics from "expo-haptics";
import { Plus } from "lucide-react-native";
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { radius, shadows, spacing, typography, useOctaneColors } from "@/theme";

export function OctaneCard({
  children,
  elevated = false,
  style,
}: {
  children: React.ReactNode;
  elevated?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useOctaneColors();
  return (
    <View
      style={[
        {
          backgroundColor: elevated ? colors.surfaceElevated : colors.surface,
          borderRadius: radius.lg,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: colors.border,
          padding: spacing.lg,
          boxShadow: elevated ? shadows.raised : shadows.card,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export function OctaneButton({
  title,
  onPress,
  variant = "primary",
  disabled = false,
  loading = false,
  icon,
  style,
}: {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useOctaneColors();

  const paletteMap: Record<
    ButtonVariant,
    { bg: string; text: string; border?: string }
  > = {
    primary: { bg: colors.accent, text: colors.accentContrast },
    secondary: {
      bg: colors.surfaceElevated,
      text: colors.textPrimary,
      border: colors.borderStrong,
    },
    ghost: { bg: "transparent", text: colors.accent },
    danger: { bg: colors.dangerSoft, text: colors.danger },
  };

  const chosen = paletteMap[variant];
  const isDisabled = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={() => {
        if (process.env.EXPO_OS === "ios") {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        onPress?.();
      }}
      style={({ pressed }) => [
        {
          minHeight: 48,
          borderRadius: radius.md,
          borderCurve: "continuous",
          backgroundColor: chosen.bg,
          borderWidth: chosen.border ? 1 : 0,
          borderColor: chosen.border,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: spacing.sm,
          opacity: isDisabled ? 0.45 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.98 : 1 }],
          boxShadow: variant === "primary" ? shadows.glowAmber : undefined,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={chosen.text} />
      ) : (
        <>
          {icon}
          <Text
            style={[
              typography.headline,
              { color: chosen.text, textAlign: "center" },
            ]}
          >
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const colors = useOctaneColors();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: spacing.xs,
      }}
    >
      <Text
        style={[
          typography.caption,
          {
            color: colors.textSecondary,
            textTransform: "uppercase",
            letterSpacing: 0.9,
            fontWeight: "700",
          },
        ]}
      >
        {title}
      </Text>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          hitSlop={10}
          style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
        >
          <Text
            style={[
              typography.subhead,
              { color: colors.accent, fontWeight: "600" },
            ]}
          >
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function VehiclePillStrip({
  vehicles,
  activeVehicleId,
  onSelect,
  onAddVehicle,
}: {
  vehicles: Vehicle[];
  activeVehicleId: string | null;
  onSelect: (id: string) => void;
  onAddVehicle?: () => void;
}) {
  const colors = useOctaneColors();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.xs }}
    >
      {vehicles.map((v) => {
        const selected = v.id === activeVehicleId;
        return (
          <Pressable
            key={v.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => {
              if (process.env.EXPO_OS === "ios") {
                void Haptics.selectionAsync();
              }
              onSelect(v.id);
            }}
            style={({ pressed }) => ({
              minHeight: 44,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderRadius: radius.full,
              backgroundColor: selected ? colors.accentSoft : colors.surface,
              borderWidth: 1,
              borderColor: selected ? colors.accent : colors.border,
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.sm,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: radius.full,
                backgroundColor: v.accentColor || colors.accent,
              }}
            />
            <Text
              style={[
                typography.subhead,
                {
                  color: selected ? colors.textPrimary : colors.textSecondary,
                  fontWeight: selected ? "700" : "500",
                },
              ]}
            >
              {v.name}
            </Text>
          </Pressable>
        );
      })}

      {onAddVehicle ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add Vehicle"
          onPress={onAddVehicle}
          style={({ pressed }) => ({
            minHeight: 44,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
            borderRadius: radius.full,
            backgroundColor: colors.surfaceMuted,
            borderWidth: 1,
            borderColor: colors.borderStrong,
            borderStyle: "dashed",
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.xs,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <Plus size={15} color={colors.textSecondary} strokeWidth={2} />
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            Vehicle
          </Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}
