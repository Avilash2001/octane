import { FUEL_VARIANTS, type FuelVariantId, type Vehicle } from "@octane/core";
import * as Haptics from "expo-haptics";
import { Check } from "lucide-react-native";
import React, { useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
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
import { confirmDestructive } from "@/components/confirm-destructive";
import { SelectorPills } from "@/components/log-fill-up/selector-pills";
import { NeoPopButton } from "@/components/neo-pop-button";
import { closeSheet, SheetHeader } from "@/components/sheet-header";
import { VehiclePass } from "@/components/vehicle-pass";
import { useOctaneStore } from "@/state/octane-store";
import { fuelVariantTone, obsidian, radius, typography } from "@/theme";
import {
  BAR_COUNT_CHOICES,
  buildPreviewPass,
  capacityExample,
  changeUnitPreset,
  currencyChoices,
  describeFillUpImpact,
  draftFromVehicle,
  GAUGE_CHOICES,
  keepUnchangedCapacity,
  keepUnchangedFinish,
  modelSuggestions,
  selectModelProfile,
  UNIT_PRESETS,
  unitPresetFor,
  validateVehicleDraft,
  type ModelSuggestion,
  type UnitPresetId,
  type VehicleDraft,
  type VehicleDraftValues,
} from "@/view-models/add-vehicle-view-model";

const GUTTER = 20;
const MAX_PREVIEW_WIDTH = 420;

const UNIT_OPTIONS = UNIT_PRESETS.map((p) => ({ id: p.id, label: p.label }));
const BAR_COUNT_OPTIONS = BAR_COUNT_CHOICES.map((n) => ({ id: String(n), label: String(n) }));
const FUEL_VARIANT_OPTIONS = FUEL_VARIANTS.map((meta) => ({
  id: meta.id,
  label: meta.shortLabel,
  dotColor: fuelVariantTone(meta.id),
}));

const NEW_VEHICLE_DRAFT: VehicleDraft = {
  name: "",
  makeModel: "",
  year: "",
  unitPreset: "metric",
  currency: "INR",
  defaultFuelVariant: "petrol_normal",
  finishId: "obsidian-brass",
  tankCapacity: "",
  gaugeType: "none",
  barCount: null,
};

const closeVehicleSheet = () => closeSheet("/(tabs)/garage");

const ADD_COPY = {
  title: "Add Vehicle",
  subtitle: "Choose a metallic finish for its pass.",
  closeTestID: "close-add-vehicle",
  closeLabel: "Close Add Vehicle",
  saveLabel: "Save Vehicle",
};

const EDIT_COPY = {
  title: "Edit Vehicle",
  subtitle: "Update its details or give its pass a new finish.",
  closeTestID: "close-edit-vehicle",
  closeLabel: "Close Edit Vehicle",
  saveLabel: "Save Changes",
};

/**
 * Add Vehicle (spec #1), and the same sheet editing a saved Vehicle when given
 * its id: obsidian inputs, presets and the curated metallic finishes.
 */
export function VehicleSheet({ vehicleId }: { vehicleId?: string }) {
  const { isHydrated, vehicles } = useOctaneStore();

  if (vehicleId === undefined) return <VehicleForm />;

  if (!isHydrated) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: obsidian.canvas,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color={obsidian.champagne} />
      </View>
    );
  }

  const vehicle = vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) return <MissingVehicle />;
  return <VehicleForm key={vehicle.id} vehicle={vehicle} />;
}

function MissingVehicle() {
  return (
    <View style={{ flex: 1, backgroundColor: obsidian.canvas, padding: GUTTER, paddingTop: 24, gap: 16 }}>
      <SheetHeader
        title={EDIT_COPY.title}
        closeTestID={EDIT_COPY.closeTestID}
        closeLabel={EDIT_COPY.closeLabel}
        onClose={closeVehicleSheet}
      />
      <Text style={[typography.body, { color: obsidian.ivoryMuted }]}>
        This Vehicle is no longer in your Garage.
      </Text>
    </View>
  );
}

function VehicleForm({ vehicle }: { vehicle?: Vehicle }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const { addVehicle, updateVehicle, fillUps } = useOctaneStore();
  const copy = vehicle ? EDIT_COPY : ADD_COPY;

  const [draft, setDraft] = useState<VehicleDraft>(() =>
    vehicle ? draftFromVehicle(vehicle) : NEW_VEHICLE_DRAFT
  );
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Synchronous in-flight guard: `saving` only disables the button after a re-render.
  const savingRef = useRef(false);
  const makeModelRef = useRef<TextInputInstance>(null);
  const yearRef = useRef<TextInputInstance>(null);
  // Suggestions follow typing only, so an edited Vehicle's saved name doesn't open them.
  const [makeModelTyped, setMakeModelTyped] = useState(false);
  const [currentYear] = useState(() => new Date().getFullYear());

  const vehicleFillUps = useMemo(
    () => (vehicle ? fillUps.filter((f) => f.vehicleId === vehicle.id) : []),
    [fillUps, vehicle]
  );
  const validation = validateVehicleDraft(draft, { submitted, currentYear });
  const previewPass = useMemo(
    () =>
      buildPreviewPass(
        draft,
        vehicle ? { units: vehicle, fillUps: vehicleFillUps } : undefined
      ),
    [draft, vehicle, vehicleFillUps]
  );
  const previewWidth = Math.min(width - GUTTER * 2, MAX_PREVIEW_WIDTH);
  const currencyOptions = useMemo(
    () =>
      currencyChoices(vehicle?.currency ?? NEW_VEHICLE_DRAFT.currency).map((code) => ({
        id: code,
        label: code,
      })),
    [vehicle?.currency]
  );

  const update =
    <K extends keyof VehicleDraft>(key: K) =>
    (value: VehicleDraft[K]) =>
      setDraft((prev) => ({ ...prev, [key]: value }));

  const suggestions = makeModelTyped
    ? modelSuggestions(draft.makeModel, draft.unitPreset)
    : [];
  const { volumeUnit } = unitPresetFor(draft.unitPreset);

  const persist = async (values: VehicleDraftValues) => {
    if (savingRef.current) return;
    savingRef.current = true;
    Keyboard.dismiss();
    setSaving(true);
    try {
      if (vehicle) await updateVehicle(vehicle.id, values);
      else await addVehicle(values);
      if (process.env.EXPO_OS === "ios") {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      closeVehicleSheet();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save this Vehicle.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleSave = () => {
    setSubmitted(true);
    setSaveError(null);
    const { values, errors } = validateVehicleDraft(draft, {
      submitted: true,
      currentYear,
    });
    if (!values) {
      // accessibilityLiveRegion is Android-only; announce for VoiceOver too.
      const firstError = errors.name ?? errors.year ?? errors.tankCapacity;
      if (firstError) AccessibilityInfo.announceForAccessibility(firstError);
      return;
    }
    if (!vehicle) {
      void persist(values);
      return;
    }

    const edited = keepUnchangedCapacity(vehicle, keepUnchangedFinish(vehicle, values));
    const impact = describeFillUpImpact(vehicle, edited, vehicleFillUps.length);
    if (!impact) {
      void persist(edited);
      return;
    }
    confirmDestructive({
      ...impact,
      actionLabel: EDIT_COPY.saveLabel,
      onConfirm: () => void persist(edited),
    });
  };

  return (
    <KeyboardAvoidingView
      // Android is edge-to-edge (no adjustResize), so it needs avoidance too. Not
      // "height": that keeps the height of a sheet's first layout, which is too
      // tall, and settles in two steps that leave the focused field hidden.
      behavior="padding"
      // It measures itself within the sheet, which on Android starts below the
      // status bar; without that offset the keyboard covers half the button.
      keyboardVerticalOffset={Platform.OS === "android" ? insets.top : 0}
      style={{ flex: 1, backgroundColor: obsidian.canvas }}
    >
      <ScrollView
        testID="add-vehicle-scroll"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{ paddingTop: 24, paddingBottom: 24, gap: 24 }}
      >
        <View style={{ paddingHorizontal: GUTTER }}>
          <SheetHeader
            title={copy.title}
            subtitle={copy.subtitle}
            closeTestID={copy.closeTestID}
            closeLabel={copy.closeLabel}
            onClose={closeVehicleSheet}
          />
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
              onChangeText={(text) => {
                setMakeModelTyped(true);
                update("makeModel")(text);
              }}
              placeholder="TVS Jupiter 125"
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
          {suggestions.length > 0 ? (
            <ModelSuggestions
              suggestions={suggestions}
              onPick={(suggestion) => {
                setDraft((prev) => selectModelProfile(prev, suggestion.profile));
                setMakeModelTyped(false);
              }}
            />
          ) : null}
          <ObsidianField
            testID="add-vehicle-tank-capacity"
            label={`Tank Capacity (${volumeUnit})`}
            value={draft.tankCapacity}
            onChangeText={update("tankCapacity")}
            placeholder={`Optional, e.g. ${capacityExample(volumeUnit)}`}
            error={validation.errors.tankCapacity}
            keyboardType="decimal-pad"
            autoCapitalize="none"
            returnKeyType="done"
          />
        </View>

        <PresetSection title="Units">
          <SelectorPills<UnitPresetId>
            accessibilityLabel="Units"
            testIDPrefix="unit-preset"
            options={UNIT_OPTIONS}
            selectedId={draft.unitPreset}
            onSelect={(id) => setDraft((prev) => changeUnitPreset(prev, id))}
          />
        </PresetSection>

        <PresetSection title="Fuel Gauge">
          <SelectorPills
            accessibilityLabel="Fuel Gauge"
            testIDPrefix="gauge-type"
            options={GAUGE_CHOICES}
            selectedId={draft.gaugeType}
            onSelect={update("gaugeType")}
          />
          {draft.gaugeType === "bars" ? (
            <>
              <Text
                style={[
                  typography.footnote,
                  { color: obsidian.ivoryMuted, paddingHorizontal: GUTTER },
                ]}
              >
                Bars on a full tank
              </Text>
              <SelectorPills
                accessibilityLabel="Bars on a full tank"
                testIDPrefix="bar-count"
                options={BAR_COUNT_OPTIONS}
                selectedId={draft.barCount === null ? "" : String(draft.barCount)}
                onSelect={(id) => update("barCount")(Number(id))}
              />
              {draft.barCount === null ? (
                <Text
                  testID="bar-count-hint"
                  style={[
                    typography.footnote,
                    { color: obsidian.ivorySubtle, paddingHorizontal: GUTTER },
                  ]}
                >
                  Pick how many bars to save the gauge.
                </Text>
              ) : null}
            </>
          ) : null}
        </PresetSection>

        <PresetSection title="Currency">
          <SelectorPills
            accessibilityLabel="Currency"
            testIDPrefix="currency"
            options={currencyOptions}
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
          label={copy.saveLabel}
          loading={saving}
          icon={<Check size={16} color={obsidian.ink} strokeWidth={2.6} />}
          onPress={handleSave}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

/** Popular models matching the typed make and model; picking one prefills its tank and gauge. */
function ModelSuggestions({
  suggestions,
  onPick,
}: {
  suggestions: ModelSuggestion[];
  onPick: (suggestion: ModelSuggestion) => void;
}) {
  return (
    <View
      testID="model-suggestions"
      style={{
        borderRadius: radius.md,
        borderCurve: "continuous",
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: obsidian.hairlineBright,
        backgroundColor: obsidian.surface,
        overflow: "hidden",
      }}
    >
      {suggestions.map((suggestion, index) => {
        return (
          <Pressable
            key={suggestion.id}
            testID={`model-suggestion-${suggestion.id}`}
            accessibilityRole="button"
            accessibilityLabel={suggestion.label}
            accessibilityHint="Prefills its tank capacity and fuel gauge"
            onPress={() => {
              if (process.env.EXPO_OS === "ios") void Haptics.selectionAsync();
              onPick(suggestion);
            }}
            style={({ pressed }) => ({
              minHeight: 48,
              paddingHorizontal: 14,
              paddingVertical: 8,
              justifyContent: "center",
              borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
              borderColor: obsidian.hairline,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text style={[typography.body, { color: obsidian.ivory }]}>{suggestion.label}</Text>
            <Text style={[typography.footnote, { color: obsidian.ivorySubtle }]}>
              {suggestion.detail}
            </Text>
          </Pressable>
        );
      })}
    </View>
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
