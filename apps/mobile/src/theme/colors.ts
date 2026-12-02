import { Platform, useColorScheme } from "react-native";
import { Color } from "expo-router";

/**
 * Static-safe platform semantic colors (resolved natively on iOS/Android).
 */
export const semanticColors = {
  label: Platform.select({
    ios: Color.ios.label,
    android: Color.android.dynamic.onSurface,
    default: "#F8FAFC",
  })!,
  secondaryLabel: Platform.select({
    ios: Color.ios.secondaryLabel,
    android: Color.android.dynamic.onSurfaceVariant,
    default: "#94A3B8",
  })!,
  separator: Platform.select({
    ios: Color.ios.separator,
    android: Color.android.dynamic.outlineVariant,
    default: "rgba(255, 255, 255, 0.10)",
  })!,
  systemBackground: Platform.select({
    ios: Color.ios.systemBackground,
    android: Color.android.dynamic.surface,
    default: "#0B0F17",
  })!,
};

/**
 * Octane telemetry brand palette tuned for high-contrast legibility in both
 * Dark (Obsidian Carbon) and Light (Precision Slate) appearances.
 */
export const brandPalettes = {
  dark: {
    canvas: "#0B0F17",
    surface: "#121826",
    surfaceElevated: "#182032",
    surfaceMuted: "#0F1521",
    border: "rgba(255, 255, 255, 0.08)",
    borderStrong: "rgba(255, 255, 255, 0.15)",
    textPrimary: "#F8FAFC",
    textSecondary: "#94A3B8",
    textMuted: "#64748B",
    accent: "#F59E0B",
    accentSoft: "rgba(245, 158, 11, 0.14)",
    accentContrast: "#0B0F17",
    emerald: "#10B981",
    emeraldSoft: "rgba(16, 185, 129, 0.14)",
    danger: "#EF4444",
    dangerSoft: "rgba(239, 68, 68, 0.14)",
    sky: "#38BDF8",
    skySoft: "rgba(56, 189, 248, 0.14)",
    tabBar: "#0E1420",
  },
  light: {
    canvas: "#F5F7FA",
    surface: "#FFFFFF",
    surfaceElevated: "#FFFFFF",
    surfaceMuted: "#EEF2F6",
    border: "rgba(15, 23, 42, 0.08)",
    borderStrong: "rgba(15, 23, 42, 0.16)",
    textPrimary: "#0F172A",
    textSecondary: "#475569",
    textMuted: "#64748B",
    accent: "#D97706",
    accentSoft: "rgba(217, 119, 6, 0.12)",
    accentContrast: "#FFFFFF",
    emerald: "#059669",
    emeraldSoft: "rgba(5, 150, 105, 0.12)",
    danger: "#DC2626",
    dangerSoft: "rgba(220, 38, 38, 0.10)",
    sky: "#0284C7",
    skySoft: "rgba(2, 132, 199, 0.12)",
    tabBar: "#FFFFFF",
  },
} as const;

export type OctanePalette = (typeof brandPalettes)["dark"] | (typeof brandPalettes)["light"];

export function useOctaneColors(): OctanePalette {
  const scheme = useColorScheme();
  // Default to dark telemetry look when system scheme is unspecified
  return scheme === "light" ? brandPalettes.light : brandPalettes.dark;
}
