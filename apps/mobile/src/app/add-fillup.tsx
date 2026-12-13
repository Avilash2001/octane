import {
  FUEL_VARIANTS,
  formatCompactNumber,
  formatCurrency,
  formatElapsed,
  type FuelVariantId,
} from "@octane/core";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Check, Clock, MapPin, Plus } from "lucide-react-native";
import React, { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  OctaneButton,
  OctaneCard,
  VehiclePillStrip,
} from "@/components/ui-primitives";
import { useOctaneStore } from "@/state/octane-store";
import { radius, spacing, typography, useOctaneColors } from "@/theme";

export default function AddFillUpScreen() {
  const colors = useOctaneColors();
  const {
    vehicles,
    activeVehicle,
    allVehicleAnalytics,
    location,
    localQuotes,
    addFillUp,
    refreshLocalPrices,
  } = useOctaneStore();

  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(
    activeVehicle?.id ?? vehicles[0]?.id ?? ""
  );

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) ?? vehicles[0] ?? null,
    [vehicles, selectedVehicleId]
  );

  const [fuelAmountStr, setFuelAmountStr] = useState("");
  const [totalCostStr, setTotalCostStr] = useState("");
  const [odometerStr, setOdometerStr] = useState("");
  const [fuelVariant, setFuelVariant] = useState<FuelVariantId>(
    selectedVehicle?.defaultFuelVariant ?? "petrol_normal"
  );
  const [stationName, setStationName] = useState("");
  const [notes, setNotes] = useState("");
  const [customTimestampIso, setCustomTimestampIso] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Timestamp auto-captured when the sheet opens (stable across re-renders).
  const [openedAtMs] = useState(() => Date.now());

  const handleSelectVehicle = (vehicleId: string) => {
    setSelectedVehicleId(vehicleId);
    const next = vehicles.find((v) => v.id === vehicleId);
    if (next) setFuelVariant(next.defaultFuelVariant);
  };

  const latestFill = selectedVehicle
    ? allVehicleAnalytics[selectedVehicle.id]?.latestFillUp ?? null
    : null;

  const fuelAmount = Number.parseFloat(fuelAmountStr);
  const totalCost = Number.parseFloat(totalCostStr);
  const odometer = Number.parseFloat(odometerStr);

  const liveUnitPrice =
    Number.isFinite(fuelAmount) &&
    fuelAmount > 0 &&
    Number.isFinite(totalCost) &&
    totalCost >= 0
      ? totalCost / fuelAmount
      : null;

  const distanceDelta =
    latestFill && Number.isFinite(odometer) && odometer > latestFill.odometer
      ? odometer - latestFill.odometer
      : null;

  const elapsedMs = latestFill
    ? Math.max(
        0,
        (customTimestampIso ? Date.parse(customTimestampIso) : openedAtMs) -
          Date.parse(latestFill.loggedAt)
      )
    : null;

  const activeQuote = localQuotes[fuelVariant];
  const localDiffPct =
    liveUnitPrice !== null &&
    activeQuote &&
    activeQuote.pricePerDisplayUnit > 0
      ? ((liveUnitPrice - activeQuote.pricePerDisplayUnit) /
          activeQuote.pricePerDisplayUnit) *
        100
      : null;

  const handleSave = async () => {
    setErrorMsg(null);
    if (!selectedVehicle) {
      setErrorMsg("Select or add a vehicle first.");
      return;
    }
    if (!Number.isFinite(fuelAmount) || fuelAmount <= 0) {
      setErrorMsg("Enter a valid fuel amount greater than 0.");
      return;
    }
    if (!Number.isFinite(totalCost) || totalCost < 0) {
      setErrorMsg("Enter the total cost paid at the pump.");
      return;
    }
    if (!Number.isFinite(odometer) || odometer <= 0) {
      setErrorMsg("Enter your current odometer reading.");
      return;
    }

    setSaving(true);
    try {
      await addFillUp({
        vehicleId: selectedVehicle.id,
        fuelAmount,
        totalCost,
        odometer,
        fuelVariant,
        loggedAt: customTimestampIso ?? new Date().toISOString(),
        stationName,
        notes,
      });
      if (process.env.EXPO_OS === "ios") {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      router.back();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not save refueling entry."
      );
      setSaving(false);
    }
  };

  if (vehicles.length === 0) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.canvas,
          padding: spacing.xl,
          justifyContent: "center",
          gap: spacing.lg,
        }}
      >
        <Text style={[typography.title, { color: colors.textPrimary }]}>
          Add a Vehicle First
        </Text>
        <Text style={[typography.body, { color: colors.textSecondary }]}>
          Select which car or motorcycle you are refueling so Octane can track
          odometer intervals accurately.
        </Text>
        <OctaneButton
          title="Add Vehicle"
          icon={<Plus size={18} color={colors.accentContrast} />}
          onPress={() => router.replace("/add-vehicle")}
        />
      </View>
    );
  }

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
        {/* 1. Vehicle Selection */}
        <View style={{ gap: spacing.xs }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            VEHICLE REFUELING
          </Text>
          <VehiclePillStrip
            vehicles={vehicles}
            activeVehicleId={selectedVehicle?.id ?? null}
            onSelect={handleSelectVehicle}
            onAddVehicle={() => router.push("/add-vehicle")}
          />
        </View>

        {/* 2. The 3 Core Inputs */}
        <OctaneCard elevated style={{ gap: spacing.md }}>
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                Fuel Added ({selectedVehicle?.volumeUnit ?? "L"})
              </Text>
              <TextInput
                value={fuelAmountStr}
                onChangeText={setFuelAmountStr}
                placeholder="35.0"
                placeholderTextColor={colors.textMuted}
                keyboardType="decimal-pad"
                autoFocus
                style={{
                  minHeight: 50,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceMuted,
                  color: colors.textPrimary,
                  paddingHorizontal: spacing.md,
                  ...typography.metricSmall,
                }}
              />
            </View>

            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                Cost ({selectedVehicle?.currency ?? "INR"})
              </Text>
              <TextInput
                value={totalCostStr}
                onChangeText={setTotalCostStr}
                placeholder="3598"
                placeholderTextColor={colors.textMuted}
                keyboardType="decimal-pad"
                style={{
                  minHeight: 50,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.borderStrong,
                  backgroundColor: colors.surfaceMuted,
                  color: colors.textPrimary,
                  paddingHorizontal: spacing.md,
                  ...typography.metricSmall,
                }}
              />
            </View>
          </View>

          <View style={{ gap: spacing.xs }}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                Odometer Reading ({selectedVehicle?.distanceUnit ?? "km"})
              </Text>
              {latestFill ? (
                <Text
                  style={[
                    typography.caption,
                    { color: colors.textMuted, fontVariant: ["tabular-nums"] },
                  ]}
                >
                  Last: {formatCompactNumber(latestFill.odometer, 0)}{" "}
                  {selectedVehicle?.distanceUnit}
                </Text>
              ) : null}
            </View>
            <TextInput
              value={odometerStr}
              onChangeText={setOdometerStr}
              placeholder={
                latestFill ? String(Math.round(latestFill.odometer + 450)) : "25800"
              }
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              style={{
                minHeight: 50,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.borderStrong,
                backgroundColor: colors.surfaceMuted,
                color: colors.textPrimary,
                paddingHorizontal: spacing.md,
                ...typography.metricSmall,
              }}
            />
          </View>

          {/* Live Calculated Telemetry Preview */}
          {(liveUnitPrice !== null || distanceDelta !== null) ? (
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: spacing.sm,
                paddingTop: spacing.xs,
              }}
            >
              {liveUnitPrice !== null && selectedVehicle ? (
                <View
                  style={{
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.xs,
                    borderRadius: radius.full,
                    backgroundColor: colors.accentSoft,
                  }}
                >
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.accent, fontVariant: ["tabular-nums"] },
                    ]}
                  >
                    Pump:{" "}
                    {formatCurrency(liveUnitPrice, selectedVehicle.currency)}/
                    {selectedVehicle.volumeUnit}
                  </Text>
                </View>
              ) : null}

              {distanceDelta !== null && selectedVehicle ? (
                <View
                  style={{
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.xs,
                    borderRadius: radius.full,
                    backgroundColor: colors.emeraldSoft,
                  }}
                >
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.emerald, fontVariant: ["tabular-nums"] },
                    ]}
                  >
                    +{formatCompactNumber(distanceDelta, 0)}{" "}
                    {selectedVehicle.distanceUnit} trip
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </OctaneCard>

        {/* 3. Fuel Variant & Local Market Comparison */}
        <View style={{ gap: spacing.sm }}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              FUEL TYPE / VARIANT
            </Text>
            <Pressable
              onPress={() => void refreshLocalPrices(true)}
              style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
            >
              <MapPin size={13} color={colors.emerald} />
              <Text style={[typography.caption, { color: colors.emerald }]}>
                {location.regionLabel}
              </Text>
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.sm }}
          >
            {FUEL_VARIANTS.map((meta) => {
              const selected = meta.id === fuelVariant;
              return (
                <Pressable
                  key={meta.id}
                  onPress={() => {
                    if (process.env.EXPO_OS === "ios") {
                      void Haptics.selectionAsync();
                    }
                    setFuelVariant(meta.id);
                  }}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm,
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
                        fontWeight: selected ? "700" : "500",
                      },
                    ]}
                  >
                    {meta.shortLabel}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {activeQuote && selectedVehicle ? (
            <OctaneCard style={{ paddingVertical: spacing.md, gap: 4 }}>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                  Local {FUEL_VARIANTS.find((v) => v.id === fuelVariant)?.shortLabel} avg
                </Text>
                <Text
                  selectable
                  style={[
                    typography.headline,
                    {
                      color: colors.emerald,
                      fontVariant: ["tabular-nums"],
                    },
                  ]}
                >
                  {formatCurrency(
                    activeQuote.pricePerDisplayUnit,
                    activeQuote.currency
                  )}
                  /{selectedVehicle.volumeUnit}
                </Text>
              </View>
              {localDiffPct !== null ? (
                <Text
                  style={[
                    typography.caption,
                    {
                      color:
                        localDiffPct <= 0 ? colors.emerald : colors.accent,
                    },
                  ]}
                >
                  {localDiffPct <= 0
                    ? `You're paying ${Math.abs(localDiffPct).toFixed(1)}% below local benchmark`
                    : `You're paying ${localDiffPct.toFixed(1)}% above local benchmark`}
                </Text>
              ) : null}
            </OctaneCard>
          ) : null}
        </View>

        {/* 4. Automatic Timestamp & Elapsed Time */}
        <OctaneCard style={{ gap: spacing.sm }}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <Clock size={16} color={colors.accent} />
              <Text style={[typography.subhead, { color: colors.textPrimary }]}>
                Timestamp Auto-Captured
              </Text>
            </View>
            <Text style={[typography.caption, { color: colors.emerald }]}>
              {elapsedMs !== null
                ? `+${formatElapsed(elapsedMs)} elapsed`
                : "Initial baseline"}
            </Text>
          </View>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {new Date(customTimestampIso ?? openedAtMs).toLocaleString()}
          </Text>

          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Pressable
              onPress={() => setCustomTimestampIso(null)}
              style={{
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.xs,
                borderRadius: radius.sm,
                backgroundColor:
                  customTimestampIso === null
                    ? colors.accentSoft
                    : colors.surfaceMuted,
              }}
            >
              <Text
                style={[
                  typography.caption,
                  {
                    color:
                      customTimestampIso === null
                        ? colors.accent
                        : colors.textSecondary,
                  },
                ]}
              >
                Now
              </Text>
            </Pressable>
            <Pressable
              onPress={() =>
                setCustomTimestampIso(
                  new Date(Date.now() - 86_400_000).toISOString()
                )
              }
              style={{
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.xs,
                borderRadius: radius.sm,
                backgroundColor:
                  customTimestampIso !== null
                    ? colors.accentSoft
                    : colors.surfaceMuted,
              }}
            >
              <Text
                style={[
                  typography.caption,
                  {
                    color:
                      customTimestampIso !== null
                        ? colors.accent
                        : colors.textSecondary,
                  },
                ]}
              >
                Yesterday
              </Text>
            </Pressable>
          </View>
        </OctaneCard>

        {/* Optional Station / Notes */}
        <View style={{ gap: spacing.sm }}>
          <TextInput
            value={stationName}
            onChangeText={setStationName}
            placeholder="Pump name (optional, e.g. IndianOil / Shell / BPCL)"
            placeholderTextColor={colors.textMuted}
            style={{
              minHeight: 46,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
              color: colors.textPrimary,
              paddingHorizontal: spacing.md,
              ...typography.body,
            }}
          />
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Trip or driving notes (optional)"
            placeholderTextColor={colors.textMuted}
            style={{
              minHeight: 46,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
              color: colors.textPrimary,
              paddingHorizontal: spacing.md,
              ...typography.body,
            }}
          />
        </View>

        {errorMsg ? (
          <Text selectable style={[typography.subhead, { color: colors.danger }]}>
            {errorMsg}
          </Text>
        ) : null}

        <OctaneButton
          title="Save Refueling"
          loading={saving}
          icon={<Check size={18} color={colors.accentContrast} strokeWidth={2.5} />}
          onPress={() => void handleSave()}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
