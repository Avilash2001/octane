import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { Car, Gauge, Plus, TrendingUp } from "lucide-react-native";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { fonts, obsidian, shadows } from "@/theme";

export type FloatingTabBarProps = BottomTabBarProps;

export interface FloatingTabDockProps extends FloatingTabBarProps {
  onLogFillUp?: () => void;
}

const TAB_CONFIG: Record<
  string,
  {
    label: string;
    renderIcon: (color: string) => React.ReactNode;
  }
> = {
  index: {
    label: "Overview",
    renderIcon: (color) => <Gauge size={18} color={color} strokeWidth={2} />,
  },
  analytics: {
    label: "Insights",
    renderIcon: (color) => (
      <TrendingUp size={18} color={color} strokeWidth={2} />
    ),
  },
  garage: {
    label: "Garage",
    renderIcon: (color) => <Car size={18} color={color} strokeWidth={2} />,
  },
};

const VISIBLE_TAB_NAMES = new Set(["index", "analytics", "garage"]);

/** The dock's height: 48pt tabs, the CTA's 2.5pt press shadow, padding and border. */
export const FLOATING_DOCK_HEIGHT = 67;

/** How far the dock floats above the screen's bottom edge. */
export function floatingDockBottom(bottomInset: number): number {
  return Math.max(bottomInset, 12);
}
const PRESS_EASING = Easing.bezier(0.23, 1, 0.32, 1);

/**
 * Floating Obsidian 3-tab dock (`Overview`, `Insights`, `Garage`) with static
 * `BlurView` backdrop and a prominent tactile `+` Log Fill-Up action button.
 */
export function FloatingTabDock({
  state,
  emitter,
  navigateToTab,
  insets,
  onLogFillUp,
}: FloatingTabDockProps) {
  const reduced = useReducedMotion();
  const ctaPress = useSharedValue(0);

  const ctaAnimatedStyle = useAnimatedStyle(() => {
    const p = ctaPress.get();
    if (reduced) {
      return {
        opacity: 1 - p * 0.14,
        transform: [{ translateX: 0 }, { translateY: 0 }],
      };
    }
    return {
      transform: [{ translateX: p * 2.5 }, { translateY: p * 2.5 }],
    };
  }, [reduced]);

  const animateCta = (target: number) => {
    ctaPress.set(
      withTiming(target, {
        duration: 105,
        easing: PRESS_EASING,
        reduceMotion: ReduceMotion.System,
      })
    );
  };

  const visibleRoutes = state.routes.filter((route) =>
    VISIBLE_TAB_NAMES.has(route.name)
  );
  const bottomOffset = floatingDockBottom(insets.bottom);

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        left: 16,
        right: 16,
        bottom: bottomOffset,
        alignItems: "center",
      }}
    >
      <View
        style={{
          width: "100%",
          maxWidth: 460,
          borderRadius: 28,
          borderCurve: "continuous",
          overflow: "hidden",
          borderWidth: 1,
          borderColor: obsidian.hairlineBright,
          backgroundColor: obsidian.surfaceGlass,
          boxShadow: shadows.floatingDock,
        }}
      >
        <BlurView
          intensity={40}
          tint="dark"
          style={StyleSheet.absoluteFill}
        />

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 8,
            paddingVertical: 7,
            gap: 6,
          }}
        >
          {visibleRoutes.map((route) => {
            const routeIndex = state.routes.findIndex(
              (r) => r.key === route.key
            );
            const isFocused = state.index === routeIndex;
            const meta = TAB_CONFIG[route.name] ?? {
              label: route.name,
              renderIcon: (color: string) => (
                <Gauge size={18} color={color} strokeWidth={2} />
              ),
            };
            const tint = isFocused ? obsidian.champagne : obsidian.ivoryMuted;

            const handlePress = () => {
              if (process.env.EXPO_OS === "ios") {
                void Haptics.selectionAsync();
              }
              const event = emitter.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              });
              if (!isFocused && !event.defaultPrevented) {
                navigateToTab(route.key);
              }
            };

            return (
              <Pressable
                key={route.key}
                testID={`dock-tab-${route.name}`}
                accessibilityRole="tab"
                accessibilityLabel={meta.label}
                accessibilityState={{ selected: isFocused }}
                onPress={handlePress}
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                style={({ pressed }) => ({
                  flex: 1,
                  minHeight: 48,
                  minWidth: 44,
                  borderRadius: 21,
                  borderCurve: "continuous",
                  backgroundColor: isFocused
                    ? obsidian.champagneSoft
                    : "transparent",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 3,
                  opacity: pressed ? 0.78 : 1,
                })}
              >
                {meta.renderIcon(tint)}
                <Text
                  numberOfLines={1}
                  style={{
                    fontFamily: isFocused ? fonts.sansBold : fonts.sansSemi,
                    fontSize: 10,
                    letterSpacing: 0.3,
                    color: tint,
                  }}
                >
                  {meta.label}
                </Text>
              </Pressable>
            );
          })}

          {/* Prominent tactile + Log Fill-Up trigger */}
          <View
            style={{
              position: "relative",
              paddingRight: 2.5,
              paddingBottom: 2.5,
              marginLeft: 2,
            }}
          >
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                top: 2.5,
                left: 2.5,
                right: 0,
                bottom: 0,
                borderRadius: 20,
                borderCurve: "continuous",
                backgroundColor: obsidian.champagneShadow,
              }}
            />
            <Pressable
              testID="dock-log-fillup-button"
              accessibilityRole="button"
              accessibilityLabel="Log Fill-Up"
              hitSlop={4}
              pressRetentionOffset={{ top: 10, bottom: 10, left: 10, right: 10 }}
              onPressIn={() => {
                animateCta(1);
                if (process.env.EXPO_OS === "ios") {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                }
              }}
              onPressOut={() => animateCta(0)}
              onPress={() => {
                if (process.env.EXPO_OS === "ios") {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                }
                if (onLogFillUp) {
                  onLogFillUp();
                } else {
                  router.push("/add-fillup");
                }
              }}
            >
              <Animated.View
                style={[
                  {
                    minHeight: 48,
                    minWidth: 56,
                    paddingHorizontal: 14,
                    borderRadius: 20,
                    borderCurve: "continuous",
                    backgroundColor: obsidian.champagne,
                    borderWidth: 1,
                    borderColor: obsidian.champagneBright,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 4,
                  },
                  ctaAnimatedStyle,
                ]}
              >
                <Plus size={18} color={obsidian.ink} strokeWidth={2.6} />
                <Text
                  style={{
                    fontFamily: fonts.sansBold,
                    fontSize: 11,
                    letterSpacing: 0.7,
                    textTransform: "uppercase",
                    color: obsidian.ink,
                  }}
                >
                  Log
                </Text>
              </Animated.View>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}
