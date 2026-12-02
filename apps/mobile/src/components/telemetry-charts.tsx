import {
  formatCurrency,
  formatElapsed,
  type IntervalMetric,
  type MonthlySpendPoint,
} from "@octane/core";
import React, { useState } from "react";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";
import { radius, spacing, typography, useOctaneColors } from "@/theme";

export function EconomyTrendChart({
  intervals,
  economyUnit,
}: {
  intervals: IntervalMetric[];
  economyUnit: string;
}) {
  const colors = useOctaneColors();
  const { width } = useWindowDimensions();
  const valid = intervals.filter(
    (iv): iv is IntervalMetric & { fuelEconomy: number } =>
      typeof iv.fuelEconomy === "number" && Number.isFinite(iv.fuelEconomy)
  );
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  if (valid.length < 2) {
    return (
      <View
        style={{
          paddingVertical: spacing.xl,
          alignItems: "center",
          gap: spacing.xs,
        }}
      >
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          Log at least 3 fill-ups on one vehicle to unlock trend telemetry.
        </Text>
      </View>
    );
  }

  const chartWidth = Math.min(width - spacing.lg * 4, 520);
  const chartHeight = 148;
  const padX = 14;
  const padY = 18;
  const innerW = Math.max(120, chartWidth - padX * 2);
  const innerH = chartHeight - padY * 2;

  const values = valid.map((v) => v.fuelEconomy);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(0.5, maxVal - minVal);

  const coords = valid.map((item, idx) => {
    const x =
      padX + (valid.length === 1 ? innerW / 2 : (idx / (valid.length - 1)) * innerW);
    const y =
      padY + innerH - ((item.fuelEconomy - minVal) / span) * innerH;
    return { x, y, item };
  });

  const linePath = coords
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L ${coords[coords.length - 1]!.x.toFixed(1)} ${(
    chartHeight - padY
  ).toFixed(1)} L ${coords[0]!.x.toFixed(1)} ${(chartHeight - padY).toFixed(1)} Z`;

  const activeIdx =
    selectedIndex !== null && selectedIndex < coords.length
      ? selectedIndex
      : coords.length - 1;
  const focused = coords[activeIdx]!;

  return (
    <View style={{ gap: spacing.md }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "baseline",
        }}
      >
        <View>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {selectedIndex !== null ? "Selected Interval" : "Latest Interval"}
          </Text>
          <Text
            selectable
            style={[typography.metricSmall, { color: colors.emerald }]}
          >
            {focused.item.fuelEconomy.toFixed(1)} {economyUnit}
          </Text>
        </View>
        <Text
          selectable
          style={[typography.caption, { color: colors.textSecondary }]}
        >
          +{focused.item.distanceDelta.toFixed(0)} dist •{" "}
          {formatElapsed(focused.item.elapsedMs)} elapsed
        </Text>
      </View>

      <Svg width={chartWidth} height={chartHeight}>
        <Defs>
          <LinearGradient id="econArea" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.emerald} stopOpacity="0.32" />
            <Stop offset="1" stopColor={colors.emerald} stopOpacity="0.01" />
          </LinearGradient>
        </Defs>

        {[0.25, 0.5, 0.75].map((ratio) => {
          const y = padY + innerH * ratio;
          return (
            <Line
              key={ratio}
              x1={padX}
              y1={y}
              x2={chartWidth - padX}
              y2={y}
              stroke={colors.border}
              strokeDasharray="4 4"
              strokeWidth="1"
            />
          );
        })}

        <Path d={areaPath} fill="url(#econArea)" />
        <Path
          d={linePath}
          fill="none"
          stroke={colors.emerald}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {coords.map((pt, idx) => {
          const isFocus = idx === activeIdx;
          return (
            <Circle
              key={pt.item.fillUpId}
              cx={pt.x}
              cy={pt.y}
              r={isFocus ? 5.5 : 3.5}
              fill={isFocus ? colors.accent : colors.emerald}
              stroke={colors.surface}
              strokeWidth="2"
              onPress={() => setSelectedIndex(idx)}
            />
          );
        })}
      </Svg>

      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: spacing.xs,
        }}
      >
        {coords.slice(-5).map((pt, idx) => {
          const actualIdx = Math.max(0, coords.length - 5) + idx;
          const active = actualIdx === activeIdx;
          return (
            <Pressable
              key={pt.item.fillUpId}
              onPress={() => setSelectedIndex(actualIdx)}
              style={{
                paddingHorizontal: spacing.sm,
                paddingVertical: spacing.xs,
                borderRadius: radius.sm,
                backgroundColor: active ? colors.emeraldSoft : colors.surfaceMuted,
              }}
            >
              <Text
                style={[
                  typography.caption,
                  {
                    color: active ? colors.emerald : colors.textSecondary,
                    fontVariant: ["tabular-nums"],
                  },
                ]}
              >
                {pt.item.loggedAt.slice(5, 10)} ({pt.item.fuelEconomy.toFixed(1)})
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function MonthlySpendChart({
  months,
  currency,
}: {
  months: MonthlySpendPoint[];
  currency: string;
}) {
  const colors = useOctaneColors();
  const { width } = useWindowDimensions();
  const recent = months.slice(-6);

  if (recent.length === 0) {
    return (
      <Text style={[typography.subhead, { color: colors.textSecondary }]}>
        Monthly spend bars appear once fill-ups are logged.
      </Text>
    );
  }

  const maxSpend = Math.max(...recent.map((m) => m.totalSpent), 1);
  const chartWidth = Math.min(width - spacing.lg * 4, 520);
  const chartHeight = 120;
  const slotW = chartWidth / recent.length;
  const barW = Math.min(34, slotW * 0.56);

  return (
    <View style={{ gap: spacing.sm }}>
      <Svg width={chartWidth} height={chartHeight}>
        {recent.map((m, i) => {
          const barH = Math.max(8, (m.totalSpent / maxSpend) * (chartHeight - 16));
          const x = i * slotW + (slotW - barW) / 2;
          const y = chartHeight - barH;
          const isLast = i === recent.length - 1;
          return (
            <Rect
              key={m.monthKey}
              x={x}
              y={y}
              width={barW}
              height={barH}
              rx={6}
              fill={isLast ? colors.accent : colors.sky}
              opacity={isLast ? 1 : 0.65}
            />
          );
        })}
      </Svg>

      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        {recent.map((m) => (
          <View key={m.monthKey} style={{ flex: 1, alignItems: "center", gap: 2 }}>
            <Text
              numberOfLines={1}
              style={[
                typography.caption,
                { color: colors.textPrimary, fontVariant: ["tabular-nums"] },
              ]}
            >
              {formatCurrency(m.totalSpent, currency, 0)}
            </Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              {m.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
