import { FUEL_VARIANTS, type FuelVariantId } from "@octane/core";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Check, X } from "lucide-react-native";
import React, { useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type TextInputInstance,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FinishSwatches } from "@/components/add-vehicle/finish-swatches";
import { ObsidianField } from "@/components/add-vehicle/obsidian-field";
import { SelectorPills } from "@/components/log-fill-up/selector-pills";
import { NeoPopButton } from "@/components/neo-pop-button";
import { VehiclePass } from "@/components/vehicle-pass";
import { useOctaneStore } from "@/state/octane-store";
import { obsidian, radius, typography } from "@/theme";
import {
  buildPreviewPass,
  CURRENCY_PRESETS,
  UNIT_PRESETS,
  validateVehicleDraft,
  type VehicleDraft,
} from "@/view-models/add-vehicle-view-model";

const GUTTER = 20;
const MAX_PREVIEW_WIDTH = 420;

const UNIT_OPTIONS = UNIT_PRESETS.map((p) => ({ id: p.id, label: p.label }));
const CURRENCY_OPTIONS = CURRENCY_PRESETS.map((code) => ({ id: code, label: code }));
const FUEL_VARIANT_OPTIONS = FUEL_VARIANTS.map((meta) => ({
  id: meta.id,
  label: meta.shortLabel,
  dotColor: meta.accentColor,
}));

const INITIAL_DRAFT: VehicleDraft = {
  name: "",
  makeModel: "",
  year: "",
  unitPreset: "metric",
  currency: "INR",
  defaultFuelVariant: "petrol_normal",
  finishId: "obsidian-brass",
};

function closeSheet() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace("/(tabs)/garage");
  }
}

/** Add Vehicle: obsidian inputs, presets and the curated metallic finishes (spec #1). */
export default function AddVehicleScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const { addVehicle } = useOctaneStore();

  const [draft, setDraft] = useState<VehicleDraft>(INITIAL_DRAFT);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Synchronous in-flight guard: `saving` only disables the button after a re-render.
  const savingRef = useRef(false);
  const makeModelRef = useRef<TextInputInstance>(null);
  const yearRef = useRef<TextInputInstance>(null);
  const [currentYear] = useState(() => new Date().getFullYear());

  const validation = validateVehicleDraft(draft, { submitted, currentYear });
  const previewPass = useMemo(() => buildPreviewPass(draft), [draft]);
  const previewWidth = Math.min(width - GUTTER * 2, MAX_PREVIEW_WIDTH);

  const update =
    <K extends keyof VehicleDraft>(key: K) =>
    (value: VehicleDraft[K]) =>
      setDraft((prev) => ({ ...prev, [key]: value }));

  const handleSave = async () => {
    setSubmitted(true);
    setSaveError(null);
    const { values, errors } = validateVehicleDraft(draft, {
      submitted: true,
      currentYear,
    });
    if (!values) {
      // accessibilityLiveRegion is Android-only; announce for VoiceOver too.
      const firstError = errors.name ?? errors.year;
      if (firstError) AccessibilityInfo.announceForAccessibility(firstError);
      return;
    }
    if (savingRef.current) return;

    savingRef.current = true;
    Keyboard.dismiss();
    setSaving(true);
    try {
      await addVehicle(values);
      if (process.env.EXPO_OS === "ios") {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      closeSheet();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save this Vehicle.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      // Android is edge-to-edge (no adjustResize), so it needs avoidance too.
      behavior={process.env.EXPO_OS === "ios" ? "padding" : "height"}
      style={{ flex: 1, backgroundColor: obsidian.canvas }}
    >
      <ScrollView
        testID="add-vehicle-scroll"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{ paddingTop: 24, paddingBottom: 24, gap: 24 }}
      >
        <View
          style={{
            paddingHorizontal: GUTTER,
            flexDirection: "row",
            alignItems: "flex-start",
            gap: 12,
          }}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[typography.micro, { color: obsidian.champagne }]}>
              Collector Vault
            </Text>
            <Text
              accessibilityRole="header"
              style={[typography.title, { color: obsidian.ivory }]}
            >
              Add Vehicle
            </Text>
          </View>
          <Pressable
            testID="close-add-vehicle"
            accessibilityRole="button"
            accessibilityLabel="Close Add Vehicle"
            onPress={closeSheet}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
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

        <View style={{ alignItems: "center" }}>
          <VehiclePass
            testID="add-vehicle-preview"
            pass={previewPass}
            width={previewWidth}
            reducedMotion={reduced}
          />
        </View>

        <FinishSwatches
          selectedId={draft.finishId}
          onSelect={update("finishId")}
        />

        <View style={{ paddingHorizontal: GUTTER, gap: 14 }}>
          <ObsidianField
            testID="add-vehicle-name"
            label="Vehicle Name"
            value={draft.name}
            onChangeText={update("name")}
            placeholder="Daily Creta, Himalayan 450…"
            error={validation.errors.name}
            onSubmitEditing={() => makeModelRef.current?.focus()}
          />
          <View style={{ flexDirection: "row", gap: 12 }}>
            <ObsidianField
              testID="add-vehicle-make-model"
              inputRef={makeModelRef}
              label="Make & Model"
              value={draft.makeModel}
              onChangeText={update("makeModel")}
              placeholder="Hyundai Creta"
              onSubmitEditing={() => yearRef.current?.focus()}
              style={{ flex: 2 }}
            />
            <ObsidianField
              testID="add-vehicle-year"
              inputRef={yearRef}
              label="Year"
              value={draft.year}
              onChangeText={update("year")}
              placeholder="2024"
              error={validation.errors.year}
              keyboardType="number-pad"
              maxLength={4}
              autoCapitalize="none"
              returnKeyType="done"
              style={{ flex: 1 }}
            />
          </View>
        </View>

        <PresetSection title="Units">
          <SelectorPills
            accessibilityLabel="Units"
            testIDPrefix="unit-preset"
            options={UNIT_OPTIONS}
            selectedId={draft.unitPreset}
            onSelect={update("unitPreset")}
          />
        </PresetSection>

        <PresetSection title="Currency">
          <SelectorPills
            accessibilityLabel="Currency"
            testIDPrefix="currency"
            options={CURRENCY_OPTIONS}
            selectedId={draft.currency}
            onSelect={update("currency")}
          />
        </PresetSection>

        <PresetSection title="Default Fuel Variant">
          <SelectorPills<FuelVariantId>
            accessibilityLabel="Default Fuel Variant"
            testIDPrefix="fuel-variant-pill"
            options={FUEL_VARIANT_OPTIONS}
            selectedId={draft.defaultFuelVariant}
            onSelect={update("defaultFuelVariant")}
          />
        </PresetSection>
      </ScrollView>

      <View
        testID="add-vehicle-footer"
        style={{
          paddingHorizontal: GUTTER,
          paddingTop: 12,
          paddingBottom: Math.max(insets.bottom, 12),
          gap: 8,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: obsidian.hairline,
          backgroundColor: obsidian.canvas,
        }}
      >
        {saveError ? (
          <Text
            selectable
            testID="add-vehicle-save-error"
            style={[typography.subhead, { color: obsidian.crimson }]}
          >
            {saveError}
          </Text>
        ) : null}
        <NeoPopButton
          testID="save-vehicle"
          label="Save Vehicle"
          loading={saving}
          icon={<Check size={16} color="#0A0A0C" strokeWidth={2.6} />}
          onPress={() => void handleSave()}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function PresetSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={{ gap: 10 }}>
      <Text
        accessibilityRole="header"
        style={[
          typography.micro,
          { color: obsidian.ivoryMuted, paddingHorizontal: GUTTER },
        ]}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}
