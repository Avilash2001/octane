import * as Haptics from "expo-haptics";
import { Plus, Sparkles } from "lucide-react-native";
import React from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { NeoPopButton } from "@/components/neo-pop-button";
import { OctaneLogo } from "@/components/octane-logo";
import { fonts, obsidian, radius, typography } from "@/theme";

export interface ClubWelcomeStageProps {
  header: React.ReactNode;
  topInset: number;
  bottomInset: number;
  onAddVehicle: () => void;
  onPreviewSampleGarage: () => Promise<void> | void;
}

/**
 * First-run Obsidian Club Welcome: atmospheric champagne glow stage, editorial
 * headline, tactile NeoPOP "Add First Vehicle" CTA and one-tap sample garage.
 */
export function ClubWelcomeStage({
  header,
  topInset,
  bottomInset,
  onAddVehicle,
  onPreviewSampleGarage,
}: ClubWelcomeStageProps) {
  const { width } = useWindowDimensions();
  const stageWidth = Math.min(width - 48, 320);
  const stageHeight = stageWidth * 0.78;
  const [isLoadingSample, setIsLoadingSample] = React.useState(false);

  const previewSample = async () => {
    if (isLoadingSample) return;
    if (process.env.EXPO_OS === "ios") {
      void Haptics.selectionAsync();
    }
    setIsLoadingSample(true);
    try {
      await onPreviewSampleGarage();
    } catch {
      Alert.alert(
        "Sample Garage unavailable",
        "The Sample Garage couldn't be loaded. Please try again."
      );
    } finally {
      setIsLoadingSample(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: obsidian.canvas }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingTop: topInset + 18,
          paddingHorizontal: 24,
          paddingBottom: bottomInset + 120,
          flexGrow: 1,
          justifyContent: "space-between",
          gap: 28,
        }}
      >
        {header}

        <View
          testID="club-welcome-stage"
          accessible
          accessibilityLabel="Octane Club, local-first membership"
          style={{ alignItems: "center", justifyContent: "center" }}
        >
          <Svg width={stageWidth} height={stageHeight}>
            <Defs>
              <RadialGradient id="clubGlow" cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor={obsidian.champagne} stopOpacity="0.22" />
                <Stop offset="65%" stopColor={obsidian.champagne} stopOpacity="0.05" />
                <Stop offset="100%" stopColor={obsidian.canvas} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect width={stageWidth} height={stageHeight} fill="url(#clubGlow)" />
            <Circle
              cx={stageWidth / 2}
              cy={stageHeight / 2}
              r={stageWidth * 0.34}
              stroke={obsidian.hairlineBright}
              strokeWidth={1}
              fill="none"
            />
            <Circle
              cx={stageWidth / 2}
              cy={stageHeight / 2}
              r={stageWidth * 0.24}
              stroke={obsidian.champagneSoft}
              strokeDasharray="4 6"
              strokeWidth={1.2}
              fill="none"
            />
          </Svg>
          <View style={{ position: "absolute", alignItems: "center", gap: 6 }}>
            <OctaneLogo size={54} />
            <Text style={[typography.micro, { color: obsidian.champagne }]}>
              Octane Club • Local First
            </Text>
          </View>
        </View>

        <View style={{ gap: 18 }}>
          <View style={{ gap: 10 }}>
            <Text
              accessibilityRole="header"
              style={[typography.editorialHeadline, { color: obsidian.ivory }]}
            >
              Every drop, measured in precision.
            </Text>
            <Text style={[typography.body, { color: obsidian.ivoryMuted }]}>
              Add your Vehicle once, then log each Fill-Up in seconds. Octane
              measures economy across every Interval and weighs your Pump Unit
              Price against the Local Benchmark Price — privately, on-device.
            </Text>
          </View>

          <View style={{ gap: 12, paddingTop: 4 }}>
            <NeoPopButton
              testID="add-first-vehicle"
              label="Add First Vehicle"
              icon={<Plus size={16} color="#0A0A0C" strokeWidth={2.6} />}
              onPress={onAddVehicle}
            />
            <Pressable
              testID="preview-sample-garage"
              accessibilityRole="button"
              accessibilityLabel="Preview Sample Garage"
              accessibilityState={{ busy: isLoadingSample, disabled: isLoadingSample }}
              disabled={isLoadingSample}
              onPress={() => void previewSample()}
              style={({ pressed }) => ({
                minHeight: 48,
                borderRadius: radius.md + 2,
                borderCurve: "continuous",
                borderWidth: 1,
                borderColor: obsidian.hairlineBright,
                backgroundColor: pressed ? obsidian.surfaceRaised : obsidian.surface,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                opacity: isLoadingSample ? 0.6 : 1,
              })}
            >
              <Sparkles size={15} color={obsidian.champagne} strokeWidth={2} />
              <Text
                style={{
                  fontFamily: fonts.sansSemi,
                  fontSize: 13,
                  letterSpacing: 0.6,
                  color: obsidian.ivory,
                }}
              >
                Preview Sample Garage
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
