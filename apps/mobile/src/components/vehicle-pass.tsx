import { Clock } from "lucide-react-native";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, {
  Defs,
  Line,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";
import { fonts, motion, obsidian, radius, shadows, typography } from "@/theme";
import type { VehiclePassModel } from "@/view-models/overview-view-model";

export const PASS_HEIGHT = 214;
export const PASS_RADIUS = radius.xl;
const PASS_PADDING = 20;
/** Room kept clear in the header for each 44pt accessory control (e.g. Archive). */
const ACCESSORY_SIZE = 44;
const INACTIVE_SCALE_DROP = 0.04;
const INACTIVE_OPACITY_DROP = 0.38;
const EMPHASIS_EASING = Easing.bezier(0.23, 1, 0.32, 1);

export interface VehiclePassProps {
  pass: VehiclePassModel;
  width: number;
  reducedMotion: boolean;
  /** Omit for a non-interactive pass (e.g. the Add Vehicle preview). */
  onPress?: () => void;
  /** Deck passes recede when inactive; Vault and preview passes hold full strength. */
  recedeWhenInactive?: boolean;
  /** Shows an "Active" chip on the active pass (Garage selection feedback). */
  showActiveBadge?: boolean;
  /**
   * A 44pt control pinned top-right, outside the pass's own press target so
   * screen readers reach it separately. Replaces the elapsed-time pill.
   */
  accessory?: React.ReactNode;
  /** How many 44pt controls the accessory holds side by side. */
  accessorySlots?: number;
  testID?: string;
}

/**
 * The metallic Vehicle Pass: curated finish gradient, Fuel Variant badge,
 * oversized tabular fuel economy, odometer and Fill-Up count. Shared by the
 * Overview deck, the Garage vault and the Add Vehicle preview.
 */
export function VehiclePass({
  pass,
  width,
  reducedMotion,
  onPress,
  recedeWhenInactive = true,
  showActiveBadge = false,
  accessory,
  accessorySlots = 1,
  testID = `vehicle-pass-${pass.vehicleId}`,
}: VehiclePassProps) {
  const { finish, isActive, vehicleId } = pass;
  const emphasized = isActive || !recedeWhenInactive;
  const emphasis = useSharedValue(emphasized ? 1 : 0);

  React.useEffect(() => {
    emphasis.set(
      withTiming(emphasized ? 1 : 0, {
        duration: motion.base,
        easing: EMPHASIS_EASING,
        reduceMotion: ReduceMotion.System,
      })
    );
  }, [emphasis, emphasized]);

  const emphasisStyle = useAnimatedStyle(() => {
    const recede = 1 - emphasis.get();
    return {
      opacity: 1 - INACTIVE_OPACITY_DROP * recede,
      transform: [{ scale: reducedMotion ? 1 : 1 - INACTIVE_SCALE_DROP * recede }],
    };
  }, [reducedMotion]);

  const hasEconomy = pass.economyValue !== "--";
  const gradientId = `passGrad-${vehicleId}`;
  const glowId = `passGlow-${vehicleId}`;
  const economyLabel = hasEconomy
    ? [`${pass.economyValue} ${pass.economyUnit}`, pass.economySpread, pass.economyNote]
        .filter(Boolean)
        .join(" ")
    : "no economy yet";
  const a11yLabel = `${pass.name} Vehicle Pass, ${finish.label}, ${economyLabel}, ${pass.fillUpCountLabel}${
    showActiveBadge && isActive ? ", active" : ""
  }`;

  const card = (
    <Animated.View
      testID={`${testID}-motion`}
      style={[
        {
          width,
          height: PASS_HEIGHT,
          borderRadius: PASS_RADIUS,
          borderCurve: "continuous",
          overflow: "hidden",
          borderWidth: 1,
          borderColor: isActive ? obsidian.specularTop : obsidian.hairline,
          boxShadow: isActive ? shadows.floatingDock : undefined,
        },
        emphasisStyle,
      ]}
    >
      <Svg width={width} height={PASS_HEIGHT} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={finish.gradientStart} />
            <Stop offset="52%" stopColor={finish.gradientMid} />
            <Stop offset="100%" stopColor={finish.gradientEnd} />
          </LinearGradient>
          <RadialGradient id={glowId} cx="88%" cy="14%" r="55%">
            <Stop offset="0%" stopColor={finish.accent} stopOpacity="0.22" />
            <Stop offset="100%" stopColor={finish.gradientEnd} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width={width} height={PASS_HEIGHT} fill={`url(#${gradientId})`} />
        <Rect width={width} height={PASS_HEIGHT} fill={`url(#${glowId})`} />
        <Line
          x1={18}
          y1={1}
          x2={width - 18}
          y2={1}
          stroke={obsidian.specularTop}
          strokeWidth={1}
        />
      </Svg>

      <View style={{ flex: 1, padding: PASS_PADDING, justifyContent: "space-between" }}>
        {/* Pass header: finish, Vehicle name, make & model, elapsed time */}
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 12,
            // Keep the name clear of the pinned accessory.
            paddingRight: accessory ? ACCESSORY_SIZE * accessorySlots - 8 : 0,
          }}
        >
          <View style={{ gap: 3, flex: 1, minWidth: 0 }}>
            <Text
              testID={`${testID}-finish`}
              numberOfLines={1}
              style={[typography.micro, { color: finish.accent }]}
            >
              {finish.label}
            </Text>
            <Text
              numberOfLines={1}
              style={{
                fontFamily: fonts.sansBold,
                fontSize: 19,
                lineHeight: 24,
                letterSpacing: -0.3,
                color: obsidian.ivory,
              }}
            >
              {pass.name}
            </Text>
            {pass.subtitle ? (
              <Text
                numberOfLines={1}
                style={[typography.footnote, { color: obsidian.ivoryMuted }]}
              >
                {pass.subtitle}
              </Text>
            ) : null}
          </View>

          {pass.elapsedLabel && !accessory ? (
            <View
              accessible
              accessibilityLabel={`Last Fill-Up ${pass.elapsedLabel}`}
              style={{
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: radius.full,
                backgroundColor: "rgba(0, 0, 0, 0.35)",
                borderWidth: 1,
                borderColor: obsidian.hairline,
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
              }}
            >
              <Clock size={11} color={finish.accent} />
              <Text
                style={[
                  typography.caption,
                  { color: obsidian.ivory, fontVariant: ["tabular-nums"] },
                ]}
              >
                {pass.elapsedLabel}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Oversized tabular Economy Range, with the grade badges */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <View style={{ flexShrink: 1, gap: 2 }}>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
              <Text
                selectable
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[
                  typography.heroMetric,
                  { color: pass.economyMuted ? obsidian.ivorySubtle : obsidian.ivory },
                ]}
              >
                {hasEconomy ? pass.economyValue : "—"}
              </Text>
              <Text
                style={{
                  fontFamily: fonts.monoBold,
                  fontSize: 13,
                  letterSpacing: 1.2,
                  color: pass.economyMuted ? obsidian.ivorySubtle : finish.accent,
                }}
              >
                {pass.economyUnit}
              </Text>
              {pass.economySpread ? (
                <Text
                  style={[
                    typography.metricSmall,
                    { color: obsidian.ivoryMuted },
                  ]}
                >
                  {pass.economySpread}
                </Text>
              ) : null}
            </View>
            {pass.economyNote ? (
              <Text
                numberOfLines={1}
                style={[typography.caption, { color: obsidian.ivoryMuted }]}
              >
                {pass.economyNote}
              </Text>
            ) : null}
          </View>
          <View
            style={{
              // Stacked so Active + a long Fuel Variant never crowd the figure.
              alignItems: "flex-end",
              gap: 6,
              paddingBottom: 10,
              flexShrink: 1,
            }}
          >
            {showActiveBadge && isActive ? (
              <View
                testID={`${testID}-active-badge`}
                style={{
                  height: 22,
                  paddingHorizontal: 8,
                  borderRadius: radius.full,
                  backgroundColor: finish.accent,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                <View
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: 3,
                    backgroundColor: obsidian.ink,
                  }}
                />
                <Text style={[typography.micro, { color: obsidian.ink, letterSpacing: 1.2 }]}>
                  Active
                </Text>
              </View>
            ) : null}
            <View
              testID={`${testID}-fuel-variant`}
              style={{
                height: 22,
                justifyContent: "center",
                paddingHorizontal: 8,
                borderRadius: radius.full,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: finish.accent,
                backgroundColor: "rgba(0, 0, 0, 0.28)",
                flexShrink: 1,
              }}
            >
              <Text
                numberOfLines={1}
                style={[typography.caption, { color: finish.accent }]}
              >
                {pass.fuelVariantLabel}
              </Text>
            </View>
          </View>
        </View>

        {/* Pass footer: latest odometer + Fill-Up count */}
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: obsidian.hairline,
            paddingTop: 10,
          }}
        >
          {pass.odometerLabel ? (
            <>
              <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
                <Text style={[typography.micro, { color: obsidian.ivorySubtle }]}>
                  Odometer
                </Text>
                <Text
                  testID={`${testID}-odometer`}
                  style={[
                    typography.caption,
                    { color: obsidian.ivoryMuted, fontVariant: ["tabular-nums"] },
                  ]}
                >
                  {pass.odometerLabel}
                </Text>
              </View>
              <Text
                testID={`${testID}-fill-up-count`}
                style={[
                  typography.caption,
                  { color: obsidian.ivory, fontFamily: fonts.monoBold },
                ]}
              >
                {pass.fillUpCountLabel}
              </Text>
            </>
          ) : (
            <Text
              testID={`${testID}-fill-up-count`}
              numberOfLines={1}
              style={[typography.footnote, { color: obsidian.ivorySubtle, flexShrink: 1 }]}
            >
              {pass.fillUpCountLabel}
            </Text>
          )}
        </View>
      </View>
    </Animated.View>
  );

  return (
    <View style={{ width, height: PASS_HEIGHT }}>
      {onPress ? (
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={a11yLabel}
          accessibilityHint={isActive ? undefined : "Selects this Vehicle"}
          accessibilityState={{ selected: isActive }}
          onPress={onPress}
        >
          {card}
        </Pressable>
      ) : (
        <View testID={testID} accessible accessibilityLabel={a11yLabel}>
          {card}
        </View>
      )}
      {accessory ? (
        <View
          style={{
            position: "absolute",
            top: PASS_PADDING - 8,
            right: PASS_PADDING - 8,
          }}
        >
          {accessory}
        </View>
      ) : null}
    </View>
  );
}
