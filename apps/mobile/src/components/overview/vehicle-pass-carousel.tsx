import * as Haptics from "expo-haptics";
import { Plus } from "lucide-react-native";
import React from "react";
import {
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { PASS_HEIGHT, PASS_RADIUS, VehiclePass } from "@/components/vehicle-pass";
import { obsidian, typography } from "@/theme";
import {
  resolvePassIndex,
  type VehiclePassModel,
} from "@/view-models/overview-view-model";

const PASS_GAP = 12;
const ADD_STUB_WIDTH = 96;
const EDGE_INSET = 20;
const PEEK = 28;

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
  // Narrower than the screen so the next pass (or the Add Vehicle stub) peeks
  // in from the right edge, telling the deck it can be swiped.
  const passWidth = Math.min(width - EDGE_INSET * 2 - PEEK, 420);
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
