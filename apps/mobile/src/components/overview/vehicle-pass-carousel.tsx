import * as Haptics from "expo-haptics";
import { Clock, Plus } from "lucide-react-native";
import React from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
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
import {
  resolvePassIndex,
  type VehiclePassModel,
} from "@/view-models/overview-view-model";

const PASS_HEIGHT = 214;
const PASS_GAP = 12;
const PASS_RADIUS = radius.xl;
const ADD_STUB_WIDTH = 96;
const EDGE_INSET = 20;
const INACTIVE_SCALE_DROP = 0.04;
const INACTIVE_OPACITY_DROP = 0.38;
const EMPHASIS_EASING = Easing.bezier(0.23, 1, 0.32, 1);

export interface VehiclePassCarouselProps {
  passes: VehiclePassModel[];
  onSelectVehicle: (vehicleId: string) => void;
  onAddVehicle: () => void;
}

/**
 * Horizontal snap-scrolling deck of metallic Vehicle Passes. Swiping or tapping
 * selects the active Vehicle with a causal selection haptic; inactive passes
 * recede (scale only when OS Reduced Motion is off).
 */
export function VehiclePassCarousel({
  passes,
  onSelectVehicle,
  onAddVehicle,
}: VehiclePassCarouselProps) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const scrollRef = React.useRef<ScrollViewInstance>(null);
  const passWidth = Math.min(width - EDGE_INSET * 2, 420);
  const snapInterval = passWidth + PASS_GAP;
  const activeIndex = passes.findIndex((p) => p.isActive);
  // Wide screens: pad the tail so the last pass can still reach its snap offset.
  const trailingInset = Math.max(
    EDGE_INSET,
    width - EDGE_INSET - snapInterval - ADD_STUB_WIDTH
  );

  // Keep the active pass in view when selection changes (tap, sample load, other tabs).
  React.useEffect(() => {
    if (activeIndex < 0) return;
    scrollRef.current?.scrollTo({ x: activeIndex * snapInterval, animated: !reduced });
  }, [activeIndex, snapInterval, reduced]);

  const select = (vehicleId: string) => {
    if (vehicleId === passes[activeIndex]?.vehicleId) return;
    if (process.env.EXPO_OS === "ios") {
      void Haptics.selectionAsync();
    }
    onSelectVehicle(vehicleId);
  };

  const onMomentumScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = resolvePassIndex(
      e.nativeEvent.contentOffset.x,
      snapInterval,
      passes.length
    );
    const target = passes[index];
    if (target) select(target.vehicleId);
  };

  return (
    <ScrollView
      ref={scrollRef}
      testID="vehicle-pass-carousel"
      horizontal
      showsHorizontalScrollIndicator={false}
      decelerationRate="fast"
      snapToInterval={snapInterval}
      snapToAlignment="start"
      onMomentumScrollEnd={onMomentumScrollEnd}
      contentContainerStyle={{
        paddingLeft: EDGE_INSET,
        paddingRight: trailingInset,
        gap: PASS_GAP,
      }}
    >
      {passes.map((pass) => (
        <VehiclePass
          key={pass.vehicleId}
          pass={pass}
          width={passWidth}
          reducedMotion={reduced}
          onPress={() => select(pass.vehicleId)}
        />
      ))}

      <Pressable
        testID="add-vehicle-stub"
        accessibilityRole="button"
        accessibilityLabel="Add another Vehicle"
        onPress={onAddVehicle}
        style={({ pressed }) => ({
          width: ADD_STUB_WIDTH,
          height: PASS_HEIGHT,
          borderRadius: PASS_RADIUS,
          borderCurve: "continuous",
          borderWidth: 1,
          borderStyle: "dashed",
          borderColor: obsidian.hairlineBright,
          backgroundColor: pressed ? obsidian.surfaceRaised : obsidian.surface,
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
        })}
      >
        <Plus size={22} color={obsidian.champagne} strokeWidth={2} />
        <Text
          style={[
            typography.micro,
            { color: obsidian.ivoryMuted, textAlign: "center", paddingHorizontal: 8 },
          ]}
        >
          Add Vehicle
        </Text>
      </Pressable>
    </ScrollView>
  );
}

function VehiclePass({
  pass,
  width,
  reducedMotion,
  onPress,
}: {
  pass: VehiclePassModel;
  width: number;
  reducedMotion: boolean;
  onPress: () => void;
}) {
  const { finish, isActive, vehicleId } = pass;
  const emphasis = useSharedValue(isActive ? 1 : 0);

  React.useEffect(() => {
    emphasis.set(
      withTiming(isActive ? 1 : 0, {
        duration: motion.base,
        easing: EMPHASIS_EASING,
        reduceMotion: ReduceMotion.System,
      })
    );
  }, [emphasis, isActive]);

  const emphasisStyle = useAnimatedStyle(() => {
    const recede = 1 - emphasis.get();
    return {
      opacity: 1 - INACTIVE_OPACITY_DROP * recede,
      transform: [{ scale: reducedMotion ? 1 : 1 - INACTIVE_SCALE_DROP * recede }],
    };
  }, [reducedMotion]);

  const gradientId = `passGrad-${vehicleId}`;
  const glowId = `passGlow-${vehicleId}`;

  return (
    <Pressable
      testID={`vehicle-pass-${vehicleId}`}
      accessibilityRole="button"
      accessibilityLabel={`${pass.name} Vehicle Pass, ${pass.economyValue} ${pass.economyUnit}`}
      accessibilityHint={isActive ? undefined : "Selects this Vehicle"}
      accessibilityState={{ selected: isActive }}
      onPress={onPress}
    >
      <Animated.View
        testID={`vehicle-pass-${vehicleId}-motion`}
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

        <View style={{ flex: 1, padding: 20, justifyContent: "space-between" }}>
          {/* Pass header: finish, Vehicle name, Fuel Variant badge, elapsed time */}
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: 12,
            }}
          >
            <View style={{ gap: 4, flex: 1 }}>
              <Text
                numberOfLines={1}
                style={[typography.micro, { color: finish.accent }]}
              >
                {finish.label}
              </Text>
              <Text
                numberOfLines={1}
                style={{
                  fontFamily: fonts.sansBold,
                  fontSize: 18,
                  letterSpacing: -0.3,
                  color: obsidian.ivory,
                }}
              >
                {pass.name}
              </Text>
              <View
                testID={`vehicle-pass-${vehicleId}-fuel-variant`}
                style={{
                  alignSelf: "flex-start",
                  paddingHorizontal: 8,
                  paddingVertical: 2,
                  borderRadius: radius.full,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: finish.accent,
                  backgroundColor: "rgba(0, 0, 0, 0.28)",
                }}
              >
                <Text style={[typography.caption, { color: finish.accent }]}>
                  {pass.fuelVariantLabel}
                </Text>
              </View>
            </View>

            {pass.elapsedLabel ? (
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

          {/* Oversized tabular average fuel economy */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
              <Text selectable style={[typography.heroMetric, { color: obsidian.ivory }]}>
                {pass.economyValue}
              </Text>
              <Text
                style={{
                  fontFamily: fonts.monoBold,
                  fontSize: 13,
                  letterSpacing: 1.2,
                  color: finish.accent,
                }}
              >
                {pass.economyUnit}
              </Text>
            </View>
            {pass.subtitle ? (
              <Text
                numberOfLines={1}
                style={[typography.caption, { color: obsidian.ivoryMuted, flexShrink: 1 }]}
              >
                {pass.subtitle}
              </Text>
            ) : null}
          </View>

          {/* Pass footer: latest odometer + Fill-Up count */}
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: obsidian.hairline,
              paddingTop: 10,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
              {pass.odometerLabel ? (
                <>
                  <Text style={[typography.micro, { color: obsidian.ivorySubtle }]}>
                    Odometer
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: obsidian.ivoryMuted, fontVariant: ["tabular-nums"] },
                    ]}
                  >
                    {pass.odometerLabel}
                  </Text>
                </>
              ) : (
                <Text style={[typography.caption, { color: obsidian.ivorySubtle }]}>
                  Log a Fill-Up to start tracking
                </Text>
              )}
            </View>
            <Text
              style={[
                typography.caption,
                { color: obsidian.ivory, fontFamily: fonts.monoBold },
              ]}
            >
              {pass.fillUpCountLabel}
            </Text>
          </View>
        </View>
      </Animated.View>
    </Pressable>
  );
}
