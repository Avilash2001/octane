import { LocateFixed, MapPin } from "lucide-react-native";
import React from "react";
import { ScrollView, Text, View } from "react-native";
import { NeoPopButton } from "@/components/neo-pop-button";
import { obsidian, typography } from "@/theme";

export interface LocationPrimerStageProps {
  topInset: number;
  bottomInset: number;
  /** Resolves once location is asked for and detected. */
  onUseApproximateLocation: () => Promise<void>;
  onChooseCity: () => void;
}

/**
 * The one-time Location Primer: says why Octane wants approximate location
 * before the OS prompt appears, and offers picking the Benchmark City instead.
 */
export function LocationPrimerStage({
  topInset,
  bottomInset,
  onUseApproximateLocation,
  onChooseCity,
}: LocationPrimerStageProps) {
  // Busy while the OS prompt is up, so a second tap can't ask twice.
  const [isAsking, setIsAsking] = React.useState(false);

  const askForLocation = async () => {
    if (isAsking) return;
    setIsAsking(true);
    try {
      await onUseApproximateLocation();
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <View testID="location-primer" style={{ flex: 1, backgroundColor: obsidian.canvas }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingTop: topInset + 14,
          paddingHorizontal: 20,
          // Floating dock height plus breathing room.
          paddingBottom: bottomInset + 104,
          flexGrow: 1,
          justifyContent: "flex-end",
          gap: 28,
        }}
      >
        <View style={{ gap: 14 }}>
          <View
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              borderWidth: 1,
              borderColor: obsidian.hairlineBright,
              backgroundColor: obsidian.champagneSoft,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MapPin size={22} color={obsidian.champagne} strokeWidth={2} />
          </View>
          <Text style={[typography.micro, { color: obsidian.champagne }]}>
            Benchmark City
          </Text>
          <Text
            accessibilityRole="header"
            style={[
              typography.editorialHeadline,
              { fontSize: 34, lineHeight: 40, color: obsidian.ivory },
            ]}
          >
            Prices for your city
          </Text>
          <Text style={[typography.body, { color: obsidian.ivoryMuted }]}>
            Octane weighs every Pump Unit Price against the Local Benchmark Price
            in your city. Your approximate location is enough to find it, or you
            can pick the city yourself. You can change it any time in Settings.
          </Text>
        </View>

        <View style={{ gap: 12 }}>
          <NeoPopButton
            testID="location-primer-use-location"
            label="Use approximate location"
            loading={isAsking}
            icon={<LocateFixed size={16} color={obsidian.ink} strokeWidth={2.4} />}
            onPress={() => void askForLocation()}
          />
          <NeoPopButton
            testID="location-primer-choose-city"
            tone="obsidian"
            label="Choose my city"
            disabled={isAsking}
            icon={<MapPin size={16} color={obsidian.ivory} strokeWidth={2.2} />}
            onPress={onChooseCity}
          />
        </View>
      </ScrollView>
    </View>
  );
}
