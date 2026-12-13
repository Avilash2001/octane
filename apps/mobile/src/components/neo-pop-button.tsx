import * as Haptics from "expo-haptics";
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { fonts, obsidian } from "@/theme";

const PRESS_EASING = Easing.bezier(0.23, 1, 0.32, 1);
const PRESS_DURATION_MS = 110;

export interface NeoPopButtonProps {
  label: string;
  onPress?: () => void;
  icon?: React.ReactNode;
  tone?: "champagne" | "obsidian";
  compact?: boolean;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Tactile NeoPOP-style 3D bevelled CTA with UI-thread press depression,
 * causal iOS haptic impact, >= 44x44pt touch target, and OS Reduced Motion support.
 */
export function NeoPopButton({
  label,
  onPress,
  icon,
  tone = "champagne",
  compact = false,
  disabled = false,
  loading = false,
  style,
  testID,
}: NeoPopButtonProps) {
  const reduced = useReducedMotion();
  const pressProgress = useSharedValue(0);

  const isChampagne = tone === "champagne";
  const faceBg = isChampagne ? obsidian.champagne : obsidian.surfaceRaised;
  const edgeBg = isChampagne ? obsidian.champagneShadow : "#2A2A34";
  const borderColor = isChampagne
    ? obsidian.champagneBright
    : obsidian.hairlineBright;
  const textColor = isChampagne ? obsidian.ink : obsidian.ivory;
  const depth = compact ? 3 : 4;
  const isDisabled = disabled || loading;

  const animatedFaceStyle = useAnimatedStyle(() => {
    const progress = pressProgress.get();
    if (reduced) {
      return {
        opacity: isDisabled ? 0.45 : 1 - progress * 0.14,
        transform: [{ translateX: 0 }, { translateY: 0 }],
      };
    }
    return {
      opacity: isDisabled ? 0.45 : 1,
      transform: [
        { translateX: progress * depth },
        { translateY: progress * depth },
      ],
    };
  }, [depth, isDisabled, reduced]);

  const animateTo = (target: number) => {
    pressProgress.set(
      withTiming(target, {
        duration: PRESS_DURATION_MS,
        easing: PRESS_EASING,
        reduceMotion: ReduceMotion.System,
      })
    );
  };

  return (
    <View
      style={[
        { position: "relative", paddingRight: depth, paddingBottom: depth },
        style,
      ]}
    >
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: depth,
          left: depth,
          right: 0,
          bottom: 0,
          borderRadius: 14,
          borderCurve: "continuous",
          backgroundColor: edgeBg,
          opacity: isDisabled ? 0.4 : 1,
        }}
      />
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: isDisabled, busy: !!loading }}
        disabled={isDisabled}
        hitSlop={compact ? 4 : 0}
        pressRetentionOffset={{ top: 12, bottom: 12, left: 12, right: 12 }}
        onPressIn={() => {
          animateTo(1);
          if (process.env.EXPO_OS === "ios") {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          }
        }}
        onPressOut={() => {
          animateTo(0);
        }}
        onPress={() => {
          if (process.env.EXPO_OS === "ios") {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          }
          onPress?.();
        }}
      >
        <Animated.View
          testID={testID ? `${testID}-face` : "neo-pop-face"}
          style={[
            {
              minHeight: compact ? 44 : 52,
              minWidth: 44,
              borderRadius: 14,
              borderCurve: "continuous",
              backgroundColor: faceBg,
              borderWidth: 1,
              borderColor,
              paddingHorizontal: compact ? 16 : 20,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
            },
            animatedFaceStyle,
          ]}
        >
          {loading ? (
            <ActivityIndicator color={textColor} />
          ) : (
            <>
              {icon}
              <Text
                numberOfLines={1}
                style={{
                  fontFamily: fonts.sansBold,
                  fontSize: compact ? 13 : 14,
                  letterSpacing: 0.9,
                  textTransform: "uppercase",
                  color: textColor,
                }}
              >
                {label}
              </Text>
            </>
          )}
        </Animated.View>
      </Pressable>
    </View>
  );
}
