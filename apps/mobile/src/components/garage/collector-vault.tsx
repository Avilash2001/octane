import * as Haptics from "expo-haptics";
import { Archive, Pencil, Plus } from "lucide-react-native";
import React from "react";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { confirmDestructive } from "@/components/confirm-destructive";
import { NeoPopButton } from "@/components/neo-pop-button";
import { PASS_HEIGHT, PASS_RADIUS, VehiclePass } from "@/components/vehicle-pass";
import { obsidian, radius, typography } from "@/theme";
import type { VehiclePassModel } from "@/view-models/overview-view-model";

const GUTTER = 20;
const MAX_PASS_WIDTH = 560;

/** Native confirmation before a Vehicle is archived (a tombstone, not undoable in-app). */
export function confirmVehicleArchive(vehicleName: string, onConfirm: () => void) {
  confirmDestructive({
    title: `Archive ${vehicleName}?`,
    message:
      "This Vehicle and its Fill-Ups leave your Garage, Overview and Insights. This can't be undone.",
    actionLabel: "Archive",
    onConfirm,
  });
}

function useVaultPassWidth() {
  const { width } = useWindowDimensions();
  return Math.min(width - GUTTER * 2, MAX_PASS_WIDTH);
}

/** A 44pt round control pinned to a Vault pass, such as Edit or Archive. */
function PassActionButton({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        width: 44,
        height: 44,
        borderRadius: radius.full,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {({ pressed }) => (
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: radius.full,
            borderWidth: 1,
            borderColor: obsidian.hairline,
            backgroundColor: pressed ? "rgba(0, 0, 0, 0.55)" : "rgba(0, 0, 0, 0.32)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {children}
        </View>
      )}
    </Pressable>
  );
}

/** Vertical stack of full-strength Vehicle Passes with selection, edit and archive. */
export function VaultPassList({
  passes,
  onSelectVehicle,
  onEditVehicle,
  onArchiveVehicle,
}: {
  passes: VehiclePassModel[];
  onSelectVehicle: (vehicleId: string) => void;
  onEditVehicle: (vehicleId: string) => void;
  onArchiveVehicle: (vehicleId: string) => void;
}) {
  const passWidth = useVaultPassWidth();
  const reduced = useReducedMotion();

  const select = (pass: VehiclePassModel) => {
    if (pass.isActive) return;
    if (process.env.EXPO_OS === "ios") {
      void Haptics.selectionAsync();
    }
    onSelectVehicle(pass.vehicleId);
  };

  return (
    <View style={{ alignItems: "center", gap: 16 }}>
      {passes.map((pass) => (
        <View key={pass.vehicleId} testID={`vault-pass-${pass.vehicleId}`}>
          <VehiclePass
            pass={pass}
            width={passWidth}
            reducedMotion={reduced}
            recedeWhenInactive={false}
            showActiveBadge
            onPress={() => select(pass)}
            accessorySlots={2}
            accessory={
              <View style={{ flexDirection: "row" }}>
                <PassActionButton
                  label={`Edit ${pass.name}`}
                  onPress={() => onEditVehicle(pass.vehicleId)}
                >
                  <Pencil size={14} color={obsidian.ivoryMuted} strokeWidth={2} />
                </PassActionButton>
                <PassActionButton
                  label={`Archive ${pass.name}`}
                  onPress={() =>
                    confirmVehicleArchive(pass.name, () => onArchiveVehicle(pass.vehicleId))
                  }
                >
                  <Archive size={14} color={obsidian.ivoryMuted} strokeWidth={2} />
                </PassActionButton>
              </View>
            }
          />
        </View>
      ))}
    </View>
  );
}

/** Atmospheric empty vault: a glowing, unclaimed pass silhouette and the CTA. */
export function EmptyVault({ onAddVehicle }: { onAddVehicle: () => void }) {
  const passWidth = useVaultPassWidth();

  return (
    <View testID="garage-empty-vault" style={{ gap: 28 }}>
      <View
        accessible
        accessibilityLabel="Empty Vehicle Pass slot"
        style={{ alignItems: "center", justifyContent: "center" }}
      >
        <Svg
          width={passWidth}
          height={PASS_HEIGHT + 48}
          style={{ position: "absolute" }}
        >
          <Defs>
            <RadialGradient id="vaultGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={obsidian.champagne} stopOpacity="0.16" />
              <Stop offset="70%" stopColor={obsidian.champagne} stopOpacity="0.03" />
              <Stop offset="100%" stopColor={obsidian.canvas} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect width={passWidth} height={PASS_HEIGHT + 48} fill="url(#vaultGlow)" />
        </Svg>
        <View
          style={{
            width: passWidth,
            height: PASS_HEIGHT,
            borderRadius: PASS_RADIUS,
            borderCurve: "continuous",
            borderWidth: 1,
            borderStyle: "dashed",
            borderColor: obsidian.hairlineBright,
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
          }}
        >
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: radius.full,
              borderWidth: 1,
              borderColor: obsidian.champagneSoft,
              backgroundColor: obsidian.surface,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Plus size={20} color={obsidian.champagne} strokeWidth={2} />
          </View>
          <Text style={[typography.micro, { color: obsidian.ivorySubtle }]}>
            Pass slot • Unclaimed
          </Text>
        </View>
      </View>

      <View style={{ gap: 10 }}>
        <Text style={[typography.editorialHeadline, { color: obsidian.ivory }]}>
          Your vault is waiting.
        </Text>
        <Text style={[typography.body, { color: obsidian.ivoryMuted }]}>
          Each Vehicle earns a metallic pass that keeps its odometer, Fill-Ups
          and fuel economy on record.
        </Text>
      </View>

      <NeoPopButton
        testID="garage-add-vehicle"
        label="Add Vehicle"
        icon={<Plus size={16} color={obsidian.ink} strokeWidth={2.6} />}
        onPress={onAddVehicle}
      />
    </View>
  );
}
