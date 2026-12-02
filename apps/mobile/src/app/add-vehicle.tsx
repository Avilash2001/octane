import {
  FUEL_VARIANTS,
  type DistanceUnit,
  type FuelVariantId,
  type VolumeUnit,
} from "@octane/core";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Check } from "lucide-react-native";
import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { OctaneButton, OctaneCard } from "@/components/ui-primitives";
import { useOctaneStore } from "@/state/octane-store";
import { radius, spacing, typography, useOctaneColors } from "@/theme";

const CURRENCIES = ["INR", "USD", "AED", "SGD", "EUR", "GBP"];
const ACCENT_SWATCHES = ["#F59E0B", "#10B981", "#38BDF8", "#A78BFA", "#FB7185"];

export default function AddVehicleScreen() {
  const colors = useOctaneColors();
  const { addVehicle } = useOctaneStore();

  const [name, setName] = useState("");
  const [makeModel, setMakeModel] = useState("");
  const [yearStr, setYearStr] = useState("");
  const [unitPreset, setUnitPreset] = useState<"metric" | "imperial">("metric");
  const [currency, setCurrency] = useState("INR");
  const [defaultFuelVariant, setDefaultFuelVariant] =
    useState<FuelVariantId>("petrol_normal");
  const [accentColor, setAccentColor] = useState(ACCENT_SWATCHES[0]!);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const distanceUnit: DistanceUnit = unitPreset === "metric" ? "km" : "mi";
  const volumeUnit: VolumeUnit = unitPreset === "metric" ? "L" : "gal";

  const handleSave = async () => {
    setErrorMsg(null);
    if (!name.trim()) {
      setErrorMsg("Give this vehicle a short name (e.g. Daily Civic or Moto).");
      return;
    }

    const parsedYear = Number.parseInt(yearStr, 10);
    setSaving(true);
    try {
      await addVehicle({
        name: name.trim(),
        makeModel: makeModel.trim() || undefined,
        year: Number.isFinite(parsedYear) ? parsedYear : undefined,
        distanceUnit,
        volumeUnit,
        currency,
        defaultFuelVariant,
        accentColor,
      });
      if (process.env.EXPO_OS === "ios") {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      router.back();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save vehicle.");
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={process.env.EXPO_OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: colors.canvas }}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.lg,
        }}
      >
        <OctaneCard elevated style={{ gap: spacing.md }}>
          <View style={{ gap: spacing.xs }}>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              Vehicle Nickname *
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="e.g. Daily Creta, Himalayan 450, City Sedan"
              placeholderTextColor={colors.textMuted}
              autoFocus
              style={{
                minHeight: 48,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.borderStrong,
                backgroundColor: colors.surfaceMuted,
                color: colors.textPrimary,
                paddingHorizontal: spacing.md,
                ...typography.body,
              }}
            />
          </View>

          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <View style={{ flex: 2, gap: spacing.xs }}>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                Make & Model
              </Text>
              <TextInput
                value={makeModel}
                onChangeText={setMakeModel}
                placeholder="Hyundai Creta / Tata Nexon"
                placeholderTextColor={colors.textMuted}
                style={{
                  minHeight: 46,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.surfaceMuted,
                  color: colors.textPrimary,
                  paddingHorizontal: spacing.md,
                  ...typography.body,
                }}
              />
            </View>
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                Year
              </Text>
              <TextInput
                value={yearStr}
                onChangeText={setYearStr}
                placeholder="2024"
                placeholderTextColor={colors.textMuted}
                keyboardType="number-pad"
                maxLength={4}
                style={{
                  minHeight: 46,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.surfaceMuted,
                  color: colors.textPrimary,
                  paddingHorizontal: spacing.md,
                  ...typography.body,
                }}
              />
            </View>
          </View>
        </OctaneCard>

        {/* Units */}
        <View style={{ gap: spacing.sm }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            MEASUREMENT UNITS
          </Text>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <OctaneButton
              title="Metric (km & L)"
              variant={unitPreset === "metric" ? "primary" : "secondary"}
              onPress={() => setUnitPreset("metric")}
              style={{ flex: 1 }}
            />
            <OctaneButton
              title="Imperial (mi & gal)"
              variant={unitPreset === "imperial" ? "primary" : "secondary"}
              onPress={() => setUnitPreset("imperial")}
              style={{ flex: 1 }}
            />
          </View>
        </View>

        {/* Currency */}
        <View style={{ gap: spacing.sm }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            CURRENCY
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.sm }}
          >
            {CURRENCIES.map((code) => {
              const selected = code === currency;
              return (
                <Pressable
                  key={code}
                  onPress={() => setCurrency(code)}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: spacing.md,
                    borderRadius: radius.md,
                    backgroundColor: selected ? colors.accentSoft : colors.surface,
                    borderWidth: 1,
                    borderColor: selected ? colors.accent : colors.border,
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={[
                      typography.subhead,
                      {
                        color: selected ? colors.accent : colors.textPrimary,
                        fontWeight: "700",
                      },
                    ]}
                  >
                    {code}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Default Fuel Variant */}
        <View style={{ gap: spacing.sm }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            DEFAULT FUEL GRADE
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.sm }}
          >
            {FUEL_VARIANTS.map((meta) => {
              const selected = meta.id === defaultFuelVariant;
              return (
                <Pressable
                  key={meta.id}
                  onPress={() => setDefaultFuelVariant(meta.id)}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: spacing.md,
                    borderRadius: radius.md,
                    backgroundColor: selected ? colors.accentSoft : colors.surface,
                    borderWidth: 1,
                    borderColor: selected ? colors.accent : colors.border,
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={[
                      typography.subhead,
                      {
                        color: selected ? colors.accent : colors.textPrimary,
                        fontWeight: "600",
                      },
                    ]}
                  >
                    {meta.shortLabel}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Accent Badge Color */}
        <View style={{ gap: spacing.sm }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            GARAGE COLOR TAG
          </Text>
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            {ACCENT_SWATCHES.map((swatch) => {
              const selected = swatch === accentColor;
              return (
                <Pressable
                  key={swatch}
                  onPress={() => setAccentColor(swatch)}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: radius.full,
                    backgroundColor: swatch,
                    borderWidth: selected ? 3 : 0,
                    borderColor: colors.textPrimary,
                  }}
                />
              );
            })}
          </View>
        </View>

        {errorMsg ? (
          <Text selectable style={[typography.subhead, { color: colors.danger }]}>
            {errorMsg}
          </Text>
        ) : null}

        <OctaneButton
          title="Save Vehicle"
          loading={saving}
          icon={<Check size={18} color={colors.accentContrast} strokeWidth={2.5} />}
          onPress={() => void handleSave()}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
