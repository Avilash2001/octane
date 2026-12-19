import * as Haptics from "expo-haptics";
import React from "react";
import {
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type AccessibilityActionEvent,
  type LayoutChangeEvent,
} from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { fonts, obsidian, typography } from "@/theme";
import {
  barCenterX,
  buildSmoothAreaPath,
  buildSmoothLinePath,
  buildStepBandPaths,
  clamp,
  layoutBandSteps,
  layoutBars,
  layoutLinePoints,
  pointX,
  projectBarIndex,
  projectScrubIndex,
  type PlotFrame,
} from "@/view-models/chart-geometry";
import type { ChartSeries, EconomyBandSpan } from "@/view-models/insights-view-model";

const CHART_HEIGHT = 156;
/** Keeps the curve's lowest and highest Intervals off the axis floor and top. */
const CURVE_RANGE_PADDING = 0.18;
/** Keeps the band's widest range off the axis floor and top. */
const BAND_RANGE_PADDING = 0.08;
/** Points are evenly spaced, so each gets its date while they fit legibly. */
const MAX_LABELLED_POINTS = 6;
const READOUT_BAND = 58;
const SETTLE_SPRING = { damping: 22, stiffness: 320, reduceMotion: ReduceMotion.System };
// Opacity only, so it is kept under Reduced Motion (spec #1: drop translations
// and springs, keep clear opacity/colour transitions).
const FADE = { duration: 140, reduceMotion: ReduceMotion.Never };

export interface ScrubberChartProps {
  /** "band": one range step per readout, from `bands`. */
  kind: "curve" | "bars" | "band";
  series: ChartSeries;
  /** For "band": each readout's range (null: none at that step). */
  bands?: readonly (EconomyBandSpan | null)[];
  accent: string;
  testID: string;
  /** Accessibility name of the chart, e.g. "Fuel Economy". */
  title: string;
  /** Points needed before the chart draws (a curve needs two). */
  minPoints?: number;
  emptyMessage: string;
}

/**
 * Touch-and-drag scrubber chart. The hairline and floating readout move on the
 * UI thread from Reanimated shared values; React state changes only when the
 * scrubbed index changes (with a causal iOS selection tick), never per frame.
 * Under Reduced Motion the hairline snaps between points instead of gliding.
 */
export function ScrubberChart({
  kind,
  series,
  bands: bandSpans,
  accent,
  testID,
  title,
  minPoints = 1,
  emptyMessage,
}: ScrubberChartProps) {
  const reduced = useReducedMotion();
  const { width: windowWidth } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = React.useState<number | null>(null);
  const width = measuredWidth ?? Math.max(0, windowWidth - 40);

  const { readouts, axisLabels } = series;
  const count = readouts.length;
  const lastIndex = count - 1;
  const [selected, setSelected] = React.useState(lastIndex);
  const selectedIndex = clamp(selected, 0, Math.max(0, lastIndex));

  const frame: PlotFrame = React.useMemo(
    () =>
      kind === "curve"
        ? { width, height: CHART_HEIGHT, padLeft: 10, padRight: 10, padTop: 14, padBottom: 14 }
        : kind === "band"
          ? { width, height: CHART_HEIGHT, padLeft: 0, padRight: 0, padTop: 14, padBottom: 14 }
          : { width, height: CHART_HEIGHT, padLeft: 0, padRight: 0, padTop: 10, padBottom: 0 },
    [kind, width]
  );
  const plotLeft = frame.padLeft;
  const plotWidth = Math.max(0, width - frame.padLeft - frame.padRight);
  const baselineY = CHART_HEIGHT - frame.padBottom;

  const values = React.useMemo(() => readouts.map((r) => r.value), [readouts]);
  const points = React.useMemo(
    () => (kind === "curve" ? layoutLinePoints(values, frame, CURVE_RANGE_PADDING) : []),
    [kind, values, frame]
  );
  const bars = React.useMemo(
    () => (kind === "bars" ? layoutBars(values, frame, { maxBarWidth: 36, minHeight: 6 }) : []),
    [kind, values, frame]
  );

  const bandSteps = React.useMemo(
    () => (kind === "band" ? layoutBandSteps(bandSpans ?? [], frame, BAND_RANGE_PADDING) : []),
    [kind, bandSpans, frame]
  );
  const bandPaths = React.useMemo(() => buildStepBandPaths(bandSteps), [bandSteps]);

  // A band steps through slots like the bars do.
  const project = kind === "curve" ? projectScrubIndex : projectBarIndex;
  const snapX = kind === "curve" ? pointX : barCenterX;
  const restX = snapX(selectedIndex, count, plotLeft, plotWidth);

  // UI-thread scrub state.
  const scrubX = useSharedValue(restX);
  const scrubbing = useSharedValue(0);
  const activeIndex = useSharedValue(selectedIndex);
  const readoutWidth = useSharedValue(0);

  const commitIndex = React.useCallback((index: number) => {
    setSelected(index);
    if (process.env.EXPO_OS === "ios") {
      void Haptics.selectionAsync();
    }
  }, []);

  const scrubTo = (x: number) => {
    "worklet";
    const index = project(x, count, plotLeft, plotWidth);
    if (index < 0) return;
    scrubX.set(
      reduced
        ? snapX(index, count, plotLeft, plotWidth)
        : clamp(x, plotLeft, plotLeft + plotWidth)
    );
    if (index !== activeIndex.get()) {
      activeIndex.set(index);
      scheduleOnRN(commitIndex, index);
    }
  };

  const pan = usePanGesture({
    testID: `${testID}-gesture`,
    activeOffsetX: [-6, 6],
    failOffsetY: [-14, 14],
    onActivate: (event) => {
      "worklet";
      scrubbing.set(1);
      scrubTo(event.x);
    },
    onUpdate: (event) => {
      "worklet";
      scrubTo(event.x);
    },
    onFinalize: () => {
      "worklet";
      scrubbing.set(0);
    },
  });

  // At rest the selected bar already carries the champagne highlight, so the
  // bar chart's hairline only appears while scrubbing (it would otherwise
  // slice through the bar's face).
  const restHairlineOpacity = kind === "bars" ? 0 : 0.4;
  const hairlineStyle = useAnimatedStyle(() => {
    const isScrubbing = scrubbing.get() > 0;
    const x = isScrubbing ? scrubX.get() : reduced ? restX : withSpring(restX, SETTLE_SPRING);
    return {
      opacity: withTiming(isScrubbing ? 1 : restHairlineOpacity, FADE),
      transform: [{ translateX: x }],
    };
  }, [reduced, restX, restHairlineOpacity]);

  const readoutStyle = useAnimatedStyle(() => {
    const isScrubbing = scrubbing.get() > 0;
    const anchor = isScrubbing ? scrubX.get() : restX;
    const w = readoutWidth.get();
    const left = clamp(anchor - w / 2, 0, Math.max(0, width - w));
    return {
      transform: [{ translateX: isScrubbing || reduced ? left : withSpring(left, SETTLE_SPRING) }],
    };
  }, [reduced, restX, width]);

  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    const step = event.nativeEvent.actionName === "increment" ? 1 : -1;
    const next = clamp(selectedIndex + step, 0, lastIndex);
    activeIndex.set(next);
    setSelected(next);
  };

  if (count < minPoints) {
    return (
      // Holds the chart's footprint so sections don't jump as data arrives.
      <View
        testID={`${testID}-empty`}
        style={{
          height: CHART_HEIGHT,
          justifyContent: "flex-end",
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderColor: obsidian.hairlineBright,
          paddingBottom: 18,
        }}
      >
        <Svg
          width={width}
          height={CHART_HEIGHT}
          style={{ position: "absolute", top: 0, left: 0 }}
          pointerEvents="none"
        >
          {[0.33, 0.66].map((f) => (
            <Line
              key={f}
              x1={0}
              x2={width}
              y1={CHART_HEIGHT * f}
              y2={CHART_HEIGHT * f}
              stroke={obsidian.hairline}
              strokeWidth={StyleSheet.hairlineWidth}
              strokeDasharray="3 5"
            />
          ))}
        </Svg>
        <Text style={[typography.footnote, { color: obsidian.ivoryMuted, maxWidth: 280 }]}>
          {emptyMessage}
        </Text>
      </View>
    );
  }

  const readout = readouts[selectedIndex]!;
  const gradientId = `${testID}-fill`;

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={title}
      accessibilityHint="Swipe up or down, or drag across the chart, to inspect each point"
      accessibilityValue={{ text: readout.accessibilityLabel }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={onAccessibilityAction}
    >
      {/* Floating telemetry readout */}
      <View style={{ height: READOUT_BAND }}>
        <Animated.View
          testID={`${testID}-readout`}
          onLayout={(e: LayoutChangeEvent) => readoutWidth.set(e.nativeEvent.layout.width)}
          style={[{ position: "absolute", left: 0, top: 0, paddingHorizontal: 2 }, readoutStyle]}
        >
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 5 }}>
            <Text
              testID={`${testID}-readout-value`}
              style={{
                fontFamily: fonts.monoBold,
                fontSize: 24,
                lineHeight: 30,
                color: obsidian.ivory,
                fontVariant: ["tabular-nums"],
              }}
            >
              {readout.valueLabel}
            </Text>
            {readout.unitLabel ? (
              <Text style={[typography.caption, { color: accent }]}>{readout.unitLabel}</Text>
            ) : null}
          </View>
          <Text
            testID={`${testID}-readout-detail`}
            numberOfLines={1}
            style={[typography.caption, { color: obsidian.ivorySubtle, fontVariant: ["tabular-nums"] }]}
          >
            {readout.dateLabel} · {readout.detailLabel}
          </Text>
        </Animated.View>
      </View>

      <GestureDetector gesture={pan}>
        <View
          collapsable={false}
          onLayout={(e: LayoutChangeEvent) => setMeasuredWidth(e.nativeEvent.layout.width)}
          style={{ height: CHART_HEIGHT }}
        >
          <Svg width={width} height={CHART_HEIGHT}>
            <Defs>
              <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={kind === "curve" ? accent : obsidian.surfaceRaised} stopOpacity={kind === "curve" ? 0.26 : 1} />
                <Stop offset="1" stopColor={kind === "curve" ? accent : obsidian.surface} stopOpacity={kind === "curve" ? 0 : 1} />
              </LinearGradient>
            </Defs>

            {[0.33, 0.66].map((ratio) => (
              <Line
                key={ratio}
                x1={0}
                x2={width}
                y1={frame.padTop + (baselineY - frame.padTop) * ratio}
                y2={frame.padTop + (baselineY - frame.padTop) * ratio}
                stroke={obsidian.hairline}
                strokeWidth={StyleSheet.hairlineWidth}
              />
            ))}
            <Line x1={0} x2={width} y1={baselineY} y2={baselineY} stroke={obsidian.hairlineBright} strokeWidth={StyleSheet.hairlineWidth} />

            {kind === "curve" ? (
              <>
                <Path d={buildSmoothAreaPath(points, baselineY)} fill={`url(#${gradientId})`} />
                <Path
                  d={buildSmoothLinePath(points)}
                  fill="none"
                  stroke={accent}
                  strokeWidth={2.25}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {points[selectedIndex] ? (
                  <Circle
                    cx={points[selectedIndex].x}
                    cy={points[selectedIndex].y}
                    r={5}
                    fill={obsidian.canvas}
                    stroke={accent}
                    strokeWidth={2}
                  />
                ) : null}
              </>
            ) : kind === "band" ? (
              <>
                {bandPaths.map((d, i) => (
                  <Path
                    key={`band-${i}`}
                    testID={`${testID}-band-${i}`}
                    d={d}
                    fill={accent}
                    fillOpacity={0.2}
                    stroke={accent}
                    strokeOpacity={0.7}
                    strokeWidth={1.25}
                    strokeLinejoin="round"
                  />
                ))}
                {bandSteps[selectedIndex] ? (
                  <Rect
                    testID={`${testID}-selected-step`}
                    x={bandSteps[selectedIndex].x0}
                    y={bandSteps[selectedIndex].yTop}
                    width={bandSteps[selectedIndex].x1 - bandSteps[selectedIndex].x0}
                    height={bandSteps[selectedIndex].yBottom - bandSteps[selectedIndex].yTop}
                    fill={accent}
                    fillOpacity={0.45}
                  />
                ) : null}
              </>
            ) : (
              bars.map((bar, i) => {
                const isSelected = i === selectedIndex;
                return (
                  <React.Fragment key={readouts[i]!.id}>
                    {/* NeoPOP depth edge */}
                    <Rect
                      x={bar.x + 3}
                      y={bar.y + 3}
                      width={bar.width}
                      height={Math.max(0, bar.height - 3)}
                      rx={3}
                      fill={isSelected ? obsidian.champagneShadow : obsidian.canvas}
                    />
                    <Rect
                      testID={`${testID}-bar-${i}`}
                      x={bar.x}
                      y={bar.y}
                      width={bar.width}
                      height={bar.height}
                      rx={3}
                      fill={isSelected ? accent : `url(#${gradientId})`}
                      stroke={isSelected ? obsidian.champagneBright : obsidian.hairlineBright}
                      strokeWidth={StyleSheet.hairlineWidth}
                    />
                  </React.Fragment>
                );
              })
            )}
          </Svg>

          {/* Vertical scrub hairline */}
          <Animated.View
            testID={`${testID}-hairline`}
            pointerEvents="none"
            style={[
              {
                position: "absolute",
                top: 0,
                bottom: 0,
                left: 0,
                width: 1,
                marginLeft: -0.5,
                backgroundColor: obsidian.ivoryMuted,
              },
              hairlineStyle,
            ]}
          />
        </View>
      </GestureDetector>

      {/* Axis labels */}
      <View style={{ height: 22, marginTop: 6 }}>
        {(kind === "bars"
          ? axisLabels.map((label, i) => ({ label, x: bars[i]?.centerX ?? 0, i }))
          : curveAxisIndices(count, selectedIndex).map((i) => ({
              label: axisLabels[i] ?? "",
              x:
                kind === "band"
                  ? barCenterX(i, count, plotLeft, plotWidth)
                  : points[i]?.x ?? 0,
              i,
            }))
        ).map(({ label, x, i }) => (
          <Text
            key={`${i}-${label}`}
            numberOfLines={1}
            style={[
              typography.caption,
              {
                position: "absolute",
                width: 56,
                left: clamp(x - 28, 0, Math.max(0, width - 56)),
                textAlign:
                  kind === "bars" || (i > 0 && i < lastIndex)
                    ? "center"
                    : i === 0
                      ? "left"
                      : "right",
                color: i === selectedIndex ? obsidian.ivory : obsidian.ivorySubtle,
              },
            ]}
          >
            {label}
          </Text>
        ))}
      </View>
    </View>
  );
}

/**
 * Which curve points get a date under them: every point while they fit,
 * otherwise the first, the last and the one being read.
 */
function curveAxisIndices(count: number, selectedIndex: number): number[] {
  if (count <= 0) return [];
  if (count <= MAX_LABELLED_POINTS) return Array.from({ length: count }, (_, i) => i);
  // Skip the read point's date when it would collide with an end label.
  const clearOfEnds = selectedIndex > 1 && selectedIndex < count - 2;
  return clearOfEnds ? [0, selectedIndex, count - 1] : [0, count - 1];
}
