import {
  FUEL_VARIANTS,
  MS_PER_DAY,
  getFuelVariantMeta,
  type FillUp,
  type FuelVariantId,
} from "@octane/core";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import React, { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type TextInputInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FillUpDetails } from "@/components/log-fill-up/fill-up-details";
import { LiveReadout } from "@/components/log-fill-up/live-readout";
import { PeakEndVerdict } from "@/components/log-fill-up/peak-end-verdict";
import { PumpInput } from "@/components/log-fill-up/pump-input";
import { SelectorPills } from "@/components/log-fill-up/selector-pills";
import { NeoPopButton } from "@/components/neo-pop-button";
import { closeSheet, SheetHeader } from "@/components/sheet-header";
import { useOctaneStore } from "@/state/octane-store";
import { fuelVariantTone, obsidian, typography } from "@/theme";
import {
  buildLiveReadout,
  buildPeakEndVerdict,
  validateFillUpInputs,
  type FillUpInputs,
} from "@/view-models/log-fill-up-view-model";

const FUEL_VARIANT_OPTIONS = FUEL_VARIANTS.map((meta) => ({
  id: meta.id,
  label: meta.shortLabel,
  dotColor: fuelVariantTone(meta.id),
}));

const EMPTY_INPUTS: FillUpInputs = { fuel: "", cost: "", odometer: "" };

const closeLogFillUp = () => closeSheet("/(tabs)");

interface SealedFillUp {
  fillUp: FillUp;
  previousFillUp: FillUp | null;
}

/** Log Fill-Up: pump-fast entry with a live readout and a Peak-End verdict (spec #1). */
export default function AddFillUpScreen() {
  const insets = useSafeAreaInsets();
  const {
    isHydrated,
    vehicles,
    activeVehicle,
    allVehicleAnalytics,
    localQuotes,
    addFillUp,
  } = useOctaneStore();

  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const vehicle =
    vehicles.find((v) => v.id === selectedVehicleId) ??
    activeVehicle ??
    vehicles[0] ??
    null;

  // Null follows the Vehicle's preferred grade; a pill tap overrides it.
  const [variantOverride, setVariantOverride] = useState<FuelVariantId | null>(null);
  const fuelVariant = variantOverride ?? vehicle?.defaultFuelVariant ?? "petrol_normal";

  const [inputs, setInputs] = useState<FillUpInputs>(EMPTY_INPUTS);
  const [submitted, setSubmitted] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [daysAgo, setDaysAgo] = useState(0);
  // Anchors backfill day labels (stable across re-renders).
  const [openedAtMs] = useState(() => Date.now());
  const [stationName, setStationName] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [sealed, setSealed] = useState<SealedFillUp | null>(null);

  // Synchronous in-flight guard: `saving` only disables the button after a re-render.
  const sealingRef = useRef(false);
  const costRef = useRef<TextInputInstance>(null);
  const odometerRef = useRef<TextInputInstance>(null);

  const previousFillUp = vehicle
    ? allVehicleAnalytics[vehicle.id]?.latestFillUp ?? null
    : null;
  const quote = localQuotes[fuelVariant];

  const readout = useMemo(
    () =>
      vehicle
        ? buildLiveReadout({ vehicle, ...inputs, previousFillUp, quote })
        : null,
    [vehicle, inputs, previousFillUp, quote]
  );
  // Backfilled receipts may predate the latest Fill-Up, so only guard "now".
  const validationOptions = {
    previousOdometer: daysAgo === 0 ? previousFillUp?.odometer ?? null : null,
  };
  const validation = validateFillUpInputs(inputs, { submitted, ...validationOptions });

  const setInput = (field: keyof FillUpInputs) => (text: string) =>
    setInputs((prev) => ({ ...prev, [field]: text }));

  const handleSelectVehicle = (vehicleId: string) => {
    setSelectedVehicleId(vehicleId);
    setVariantOverride(null);
  };

  const handleSeal = async () => {
    setSubmitted(true);
    setSaveError(null);
    const { values } = validateFillUpInputs(inputs, {
      submitted: true,
      ...validationOptions,
    });
    if (!vehicle || !values || sealingRef.current) return;

    sealingRef.current = true;
    Keyboard.dismiss();
    setSaving(true);
    try {
      const fillUp = await addFillUp({
        vehicleId: vehicle.id,
        ...values,
        fuelVariant,
        loggedAt: new Date(Date.now() - daysAgo * MS_PER_DAY).toISOString(),
        stationName,
        notes,
      });
      if (process.env.EXPO_OS === "ios") {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      setSealed({ fillUp, previousFillUp });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save this Fill-Up.");
    } finally {
      sealingRef.current = false;
      setSaving(false);
    }
  };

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

  if (!vehicle || !readout) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: obsidian.canvas,
          paddingHorizontal: 20,
          paddingTop: 24,
          paddingBottom: Math.max(insets.bottom, 16),
          gap: 16,
        }}
      >
        <SheetHeader
          title="Add a Vehicle first"
          closeTestID="close-log-fill-up"
          closeLabel="Close Log Fill-Up"
          onClose={closeLogFillUp}
        />
        <Text style={[typography.body, { color: obsidian.ivoryMuted, flex: 1 }]}>
          Octane tracks each Fill-Up against a Vehicle so Interval distance and
          economy stay accurate.
        </Text>
        <NeoPopButton
          label="Add Vehicle"
          icon={<Plus size={18} color={obsidian.ink} />}
          onPress={() => router.replace("/add-vehicle")}
        />
      </View>
    );
  }

  if (sealed) {
    return (
      <PeakEndVerdict
        vehicleName={vehicle.name}
        verdict={buildPeakEndVerdict({ vehicle, ...sealed })}
        onDone={closeLogFillUp}
      />
    );
  }

  const variantLabel = getFuelVariantMeta(fuelVariant).shortLabel;

  return (
    <KeyboardAvoidingView
      // Android is edge-to-edge (no adjustResize), so it needs avoidance too.
      behavior={process.env.EXPO_OS === "ios" ? "padding" : "height"}
      style={{ flex: 1, backgroundColor: obsidian.canvas }}
    >
      <View
        style={{
          paddingHorizontal: 20,
          paddingTop: 24,
          paddingBottom: 4,
          backgroundColor: obsidian.canvasElevated,
        }}
      >
        <SheetHeader
          title="Log Fill-Up"
          closeTestID="close-log-fill-up"
          closeLabel="Close Log Fill-Up"
          onClose={closeLogFillUp}
        />
      </View>
      <LiveReadout readout={readout} caption={`${vehicle.name} • ${variantLabel}`} />

      <ScrollView
        testID="fill-up-scroll"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "flex-end",
          paddingTop: 16,
          paddingBottom: 16,
          gap: 18,
        }}
      >
        {vehicles.length > 1 ? (
          <SelectorPills
            accessibilityLabel="Vehicle"
            testIDPrefix="fill-up-vehicle"
            options={vehicles.map((v) => ({ id: v.id, label: v.name }))}
            selectedId={vehicle.id}
            onSelect={handleSelectVehicle}
          />
        ) : null}

        <SelectorPills
          accessibilityLabel="Fuel Variant"
          testIDPrefix="fuel-variant-pill"
          options={FUEL_VARIANT_OPTIONS}
          selectedId={fuelVariant}
          onSelect={setVariantOverride}
        />

        <View style={{ paddingHorizontal: 20, gap: 12 }}>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <PumpInput
              testID="fill-up-input-fuel"
              label="Fuel"
              unit={vehicle.volumeUnit}
              value={inputs.fuel}
              onChangeText={setInput("fuel")}
              placeholder="35.0"
              error={validation.errors.fuel}
              autoFocus
              onSubmitEditing={() => costRef.current?.focus()}
            />
            <PumpInput
              testID="fill-up-input-cost"
              inputRef={costRef}
              label="Cost"
              unit={vehicle.currency}
              value={inputs.cost}
              onChangeText={setInput("cost")}
              placeholder="3500"
              error={validation.errors.cost}
              onSubmitEditing={() => odometerRef.current?.focus()}
            />
          </View>
          <PumpInput
            testID="fill-up-input-odometer"
            inputRef={odometerRef}
            label="Odometer"
            unit={vehicle.distanceUnit}
            value={inputs.odometer}
            onChangeText={setInput("odometer")}
            placeholder={
              previousFillUp ? String(Math.round(previousFillUp.odometer)) : "25800"
            }
            error={validation.errors.odometer}
            returnKeyType="done"
          />
        </View>

        <FillUpDetails
          expanded={detailsOpen}
          onToggle={() => setDetailsOpen((open) => !open)}
          daysAgo={daysAgo}
          onDaysAgoChange={setDaysAgo}
          referenceMs={openedAtMs}
          stationName={stationName}
          onStationNameChange={setStationName}
          notes={notes}
          onNotesChange={setNotes}
        />
      </ScrollView>

      <View
        testID="fill-up-footer"
        style={{
          paddingHorizontal: 20,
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
            testID="fill-up-save-error"
            style={[typography.subhead, { color: obsidian.crimson }]}
          >
            {saveError}
          </Text>
        ) : null}
        <NeoPopButton
          testID="seal-fill-up"
          label="Seal Fill-Up"
          loading={saving}
          onPress={() => void handleSeal()}
        />
      </View>
    </KeyboardAvoidingView>
  );
}
