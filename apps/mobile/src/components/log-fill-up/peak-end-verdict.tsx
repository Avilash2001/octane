import { Check } from "lucide-react-native";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BENCHMARK_TONE_COLOR } from "@/components/log-fill-up/live-readout";
import { NeoPopButton } from "@/components/neo-pop-button";
import { fonts, obsidian, radius, typography } from "@/theme";
import type { PeakEndVerdict as PeakEndVerdictModel } from "@/view-models/log-fill-up-view-model";

const REVEAL_EASING = Easing.bezier(0.23, 1, 0.32, 1);
const REVEAL_DURATION_MS = 420;

/**
 * Signature Peak-End confirmation shown after "Seal Fill-Up": the Economy Range
 * as the hero with how this Fill-Up moved it, then the benchmark savings or
 * premium, then a single Done CTA.
 */
export function PeakEndVerdict({
  verdict,
  vehicleName,
  onDone,
}: {
  verdict: PeakEndVerdictModel;
  vehicleName: string;
  onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const reveal = useSharedValue(0);

  React.useEffect(() => {
    reveal.set(
      withTiming(1, {
        duration: REVEAL_DURATION_MS,
        easing: REVEAL_EASING,
        reduceMotion: ReduceMotion.System,
      })
    );
    // Reveal once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cardStyle = useAnimatedStyle(() => {
    const progress = reveal.get();
    return {
      opacity: progress,
      transform: [{ translateY: reduced ? 0 : (1 - progress) * 24 }],
    };
  }, [reduced]);

  const { range, benchmark } = verdict;

  return (
    <View
      testID="peak-end-verdict"
      style={{
        flex: 1,
        backgroundColor: obsidian.canvas,
        paddingHorizontal: 20,
        paddingTop: 28,
        paddingBottom: Math.max(insets.bottom, 16),
      }}
    >
      <View style={{ flex: 1, justifyContent: "center", paddingBottom: 24 }}>
      <Animated.View
        style={[
          {
            gap: 22,
            padding: 22,
            borderRadius: radius.xl,
            borderCurve: "continuous",
            backgroundColor: obsidian.surfaceRaised,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: obsidian.hairlineBright,
          },
          cardStyle,
        ]}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: obsidian.champagne,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Check size={22} color={obsidian.ink} strokeWidth={3} />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              accessibilityRole="header"
              style={{ fontFamily: fonts.display, fontSize: 26, color: obsidian.ivory }}
            >
              Fill-Up Sealed
            </Text>
            <Text numberOfLines={1} style={[typography.footnote, { color: obsidian.ivoryMuted }]}>
              {vehicleName}
            </Text>
          </View>
        </View>

        <View testID="peak-end-range" style={{ gap: 4 }}>
          <Text style={[typography.micro, { color: obsidian.ivorySubtle }]}>
            Economy Range
          </Text>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
            <Text
              testID="peak-end-range-value"
              style={[
                typography.heroMetric,
                {
                  fontSize: 64,
                  lineHeight: 70,
                  color:
                    range.movement === "none" || range.movement === "lost"
                      ? obsidian.ivoryMuted
                      : obsidian.champagne,
                },
              ]}
            >
              {range.value}
            </Text>
            <Text style={[typography.metricSmall, { color: obsidian.ivoryMuted }]}>
              {range.spread ? `${range.unit} ${range.spread}` : range.unit}
            </Text>
          </View>
          <Text
            testID="peak-end-range-headline"
            style={{ fontFamily: fonts.sansBold, fontSize: 18, color: obsidian.ivory }}
          >
            {range.headline}
          </Text>
          <Text style={[typography.body, { color: obsidian.ivoryMuted }]}>
            {range.caption}
          </Text>
        </View>

        {benchmark ? (
          <View
            testID="peak-end-benchmark"
            style={{
              gap: 2,
              paddingTop: 16,
              borderTopWidth: StyleSheet.hairlineWidth,
              borderColor: obsidian.hairline,
            }}
          >
            <Text
              style={{
                fontFamily: fonts.sansBold,
                fontSize: 20,
                color: BENCHMARK_TONE_COLOR[benchmark.tone],
              }}
            >
              {benchmark.headline}
            </Text>
            <Text style={[typography.subhead, { color: obsidian.ivoryMuted }]}>
              {benchmark.caption}
            </Text>
          </View>
        ) : null}

        <Text
          testID="peak-end-summary"
          style={[typography.caption, { color: obsidian.ivorySubtle, letterSpacing: 0 }]}
        >
          {verdict.summary}
        </Text>
      </Animated.View>
      </View>

      <NeoPopButton testID="peak-end-done" label="Done" onPress={onDone} />
    </View>
  );
}
