import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Check, LocateFixed, MapPin, X } from "lucide-react-native";
import React from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { HairlineDivider } from "@/components/hairline";
import { BenchmarkQuoteList, InsightsSectionLabel } from "@/components/insights/insights-sections";
import { NeoPopButton } from "@/components/neo-pop-button";
import { useOctaneStore } from "@/state/octane-store";
import { obsidian, radius, spacing, typography } from "@/theme";
import {
  buildBenchmarkCityOptions,
  buildBenchmarkQuoteRows,
} from "@/view-models/insights-view-model";

function closeSheet() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace("/(tabs)/analytics");
  }
}

/**
 * Benchmark Selector sheet, opened from the location status pill: switch the
 * Indian city whose pump rates set the Local Benchmark Price, or refresh it
 * from GPS.
 */
export default function BenchmarkSelectorScreen() {
  const {
    activeVehicle,
    location,
    localQuotes,
    isRefreshingPrices,
    refreshLocalPrices,
    selectIndianCity,
  } = useOctaneStore();

  const cities = React.useMemo(
    () => buildBenchmarkCityOptions(location.regionLabel),
    [location.regionLabel]
  );
  const volumeUnit = activeVehicle?.volumeUnit ?? "L";
  const quoteRows = React.useMemo(
    () => buildBenchmarkQuoteRows(volumeUnit, localQuotes),
    [volumeUnit, localQuotes]
  );

  const chooseCity = (city: string, isActive: boolean) => {
    if (process.env.EXPO_OS === "ios") {
      void Haptics.selectionAsync();
    }
    if (!isActive) {
      void selectIndianCity(city);
    }
    closeSheet();
  };

  return (
    <View style={{ flex: 1, backgroundColor: obsidian.canvas }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingTop: spacing.xl,
          paddingHorizontal: spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.xl,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.md }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[typography.micro, { color: obsidian.champagne }]}>
              Local Benchmark Price
            </Text>
            <Text accessibilityRole="header" style={[typography.title, { color: obsidian.ivory }]}>
              Benchmark Selector
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <MapPin size={12} color={obsidian.emerald} strokeWidth={2.2} />
              <Text
                testID="benchmark-region-label"
                selectable
                style={[typography.caption, { color: obsidian.ivoryMuted }]}
              >
                {location.regionLabel}
              </Text>
            </View>
          </View>
          <Pressable
            testID="close-benchmark-selector"
            accessibilityRole="button"
            accessibilityLabel="Close Benchmark Selector"
            hitSlop={8}
            onPress={closeSheet}
            style={({ pressed }) => ({
              minHeight: 44,
              minWidth: 44,
              borderRadius: radius.full,
              backgroundColor: obsidian.surface,
              borderWidth: 1,
              borderColor: obsidian.hairline,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.72 : 1,
            })}
          >
            <X size={18} color={obsidian.ivoryMuted} strokeWidth={2} />
          </Pressable>
        </View>

        <View style={{ gap: spacing.sm }}>
          <NeoPopButton
            testID="benchmark-refresh-gps"
            tone="obsidian"
            label={isRefreshingPrices ? "Locating…" : "Refresh GPS Location"}
            loading={isRefreshingPrices}
            icon={<LocateFixed size={16} color={obsidian.ivory} strokeWidth={2.2} />}
            onPress={() => void refreshLocalPrices(true)}
          />
          {location.permissionStatus === "denied" ? (
            <Text
              testID="benchmark-gps-denied"
              style={[typography.caption, { color: obsidian.ivorySubtle }]}
            >
              Location access is off. Pick your city below instead.
            </Text>
          ) : null}
        </View>

        <View>
          <InsightsSectionLabel title={`Per ${volumeUnit} in ${location.regionLabel}`} />
          <BenchmarkQuoteList rows={quoteRows} testID="selector-quotes" />
        </View>

        <View>
          <InsightsSectionLabel title="Indian City Benchmarks" />
          {cities.map((option, index) => (
            <View key={option.city}>
              {index > 0 ? <HairlineDivider /> : null}
              <Pressable
                testID={`benchmark-city-${option.city}`}
                accessibilityRole="button"
                accessibilityLabel={`${option.city}, ${option.state}`}
                accessibilityState={{ selected: option.isActive }}
                onPress={() => chooseCity(option.city, option.isActive)}
                style={({ pressed }) => ({
                  minHeight: 52,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.md,
                  backgroundColor: pressed ? obsidian.surface : "transparent",
                })}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={[
                      typography.subhead,
                      { color: option.isActive ? obsidian.champagneBright : obsidian.ivory },
                    ]}
                  >
                    {option.city}
                  </Text>
                  <Text style={[typography.caption, { color: obsidian.ivorySubtle }]}>
                    {option.state}
                  </Text>
                </View>
                {option.isActive ? (
                  <Check size={16} color={obsidian.champagne} strokeWidth={2.4} />
                ) : null}
              </Pressable>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
