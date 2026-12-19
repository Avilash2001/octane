import {
  FUEL_VARIANTS,
  MS_PER_DAY,
  getFuelVariantMeta,
  type FillUp,
  type FuelEstimate,
  type Gauge,
} from "@octane/core";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import React, { useEffect, useMemo, useReducer, useRef, useState } from "react";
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
import { FillUpDraftBar } from "@/components/log-fill-up/fill-up-draft-bar";
import { GaugeQuestion } from "@/components/log-fill-up/gauge-question";
import { LiveReadout } from "@/components/log-fill-up/live-readout";
import { PeakEndVerdict } from "@/components/log-fill-up/peak-end-verdict";
import { PumpInput } from "@/components/log-fill-up/pump-input";
import { ScanCamera, type ScanCapture } from "@/components/log-fill-up/scan-camera";
import { ScanSlots } from "@/components/log-fill-up/scan-slots";
import { SelectorPills } from "@/components/log-fill-up/selector-pills";
import { GaugeRow, TankFullToggle } from "@/components/log-fill-up/tank-controls";
import { NeoPopButton } from "@/components/neo-pop-button";
import { closeSheet, SheetHeader } from "@/components/sheet-header";
import { layoutToLearn } from "@/scan/dashboard-layout";
import { readGauge } from "@/scan/gauge";
import { readScan, type ScanContext, type ScanFrame } from "@/scan/scan-reader";
import { useOctaneStore } from "@/state/octane-store";
import { fuelVariantTone, obsidian, typography } from "@/theme";
import {
  FILL_UP_DRAFT_LIFETIME_MS,
  fillUpDraftExpiresAtMs,
  isFillUpDraftLive,
  type FillUpDraft,
} from "@/view-models/fill-up-draft";
import { comparableBenchmarkPrice } from "@/view-models/fuel-pricing";
import {
  buildLiveReadout,
  buildPeakEndVerdict,
  fillUpBefore,
  fillUpFormOf,
  fillUpFormReducer,
  firstFieldToCheck,
  gaugeRowMarks,
  newFillUpForm,
  nextEmptySlot,
  photoDaysAgo,
  prefillFullFill,
  scanPlacement,
  validateFillUpInputs,
  type FillUpField,
  type FillUpInputs,
  type ScanSlot,
} from "@/view-models/log-fill-up-view-model";

const FUEL_VARIANT_OPTIONS = FUEL_VARIANTS.map((meta) => ({
  id: meta.id,
  label: meta.shortLabel,
  dotColor: fuelVariantTone(meta.id),
}));

const closeFillUpSheet = () => closeSheet("/(tabs)");

const SCAN_GUIDES: Record<ScanSlot, string> = {
  dashboard: "Ignition on, before fuelling",
  pump: "Wait until the pump stops",
};

const LOG_COPY = {
  title: "Log Fill-Up",
  closeTestID: "close-log-fill-up",
  closeLabel: "Close Log Fill-Up",
  saveTestID: "seal-fill-up",
  saveLabel: "Seal Fill-Up",
};

const EDIT_COPY: typeof LOG_COPY = {
  title: "Edit Fill-Up",
  closeTestID: "close-edit-fill-up",
  closeLabel: "Close Edit Fill-Up",
  saveTestID: "save-fill-up",
  saveLabel: "Save Changes",
};

interface SealedFillUp {
  fillUp: FillUp;
  previousFillUp: FillUp | null;
  /** The Vehicle's estimate as it stood before this Fill-Up was saved. */
  before: FuelEstimate | null;
}

function formatLoggedDay(loggedAt: string): string {
  return new Date(loggedAt).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function LoadingSheet() {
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

/**
 * Log Fill-Up: pump-fast entry with a live readout and a Peak-End verdict
 * (spec #1). Given a `fillUpId` it edits that past Fill-Up instead, in place.
 * `scanOnOpen` (the Scan Fill-Up shortcut) opens it on the camera.
 */
export function LogFillUpSheet({
  fillUpId,
  scanOnOpen = false,
}: {
  fillUpId?: string;
  scanOnOpen?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { isHydrated, vehicles, fillUps } = useOctaneStore();

  if (!isHydrated) return <LoadingSheet />;
  if (fillUpId === undefined) return <FillUpForm scanOnOpen={scanOnOpen} />;

  const editing = fillUps.find((f) => f.id === fillUpId && !f.deletedAt);
  const vehicle = editing ? vehicles.find((v) => v.id === editing.vehicleId) : undefined;
  if (editing && vehicle) return <FillUpForm key={editing.id} editing={editing} />;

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
        title={EDIT_COPY.title}
        closeTestID={EDIT_COPY.closeTestID}
        closeLabel={EDIT_COPY.closeLabel}
        onClose={closeFillUpSheet}
      />
      <Text style={[typography.body, { color: obsidian.ivoryMuted }]}>
        This Fill-Up is no longer in your ledger.
      </Text>
    </View>
  );
}

function FillUpForm({
  editing,
  scanOnOpen = false,
}: {
  editing?: FillUp;
  scanOnOpen?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const {
    vehicles,
    fillUps,
    activeVehicle,
    allVehicleAnalytics,
    localQuotes,
    addFillUp,
    updateFillUp,
    updateVehicle,
    scanPort,
    fillUpDraft: storedDraft,
    saveFillUpDraft,
    endFillUpDraft,
    dashboardLayouts,
    saveDashboardLayout,
  } = useOctaneStore();
  // Edit Fill-Up never touches the Fill-Up Draft.
  const draft = editing ? null : storedDraft;

  // Opened for logging, a live Fill-Up Draft carries on where it left off.
  const [restored] = useState<FillUpDraft | null>(() =>
    draft && isFillUpDraftLive(draft, Date.now()) ? draft : null
  );
  const [form, dispatch] = useReducer(fillUpFormReducer, editing, (fillUp) =>
    fillUp ? fillUpFormOf(fillUp) : restored?.form ?? newFillUpForm()
  );
  const { inputs, fullFillAnswer, gaugeReading, daysAgo, stationName, notes } = form;
  const vehicle =
    vehicles.find((v) => v.id === form.vehicleId) ??
    activeVehicle ??
    vehicles[0] ??
    null;
  const fuelVariant =
    form.fuelVariantOverride ?? vehicle?.defaultFuelVariant ?? "petrol_normal";

  const [submitted, setSubmitted] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  // Anchors backfill day labels (stable across re-renders).
  const [openedAtMs] = useState(() => Date.now());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [sealed, setSealed] = useState<SealedFillUp | null>(null);

  // Synchronous in-flight guard: `saving` only disables the button after a re-render.
  const sealingRef = useRef(false);
  const fuelRef = useRef<TextInputInstance>(null);
  const costRef = useRef<TextInputInstance>(null);
  const odometerRef = useRef<TextInputInstance>(null);

  // Scan is for logging; Edit Fill-Up never offers it.
  const scanOffered = !editing && scanPort.available;
  const [camera, setCamera] = useState<ScanSlot | null>(null);
  const [cameraDenied, setCameraDenied] = useState(false);
  // Bumped by each Scan, so its "Check this" focus runs once on the new values.
  const [scanCount, setScanCount] = useState(0);
  // Set when a Dashboard Photo's odometer picked another Vehicle.
  const [switchedTo, setSwitchedTo] = useState<string | null>(null);
  // The Dashboard Photo's frames, to read its gauge once the rider names it.
  const dashboardFramesRef = useRef<{ photoUri: string; frames: readonly ScanFrame[] } | null>(
    null
  );
  const [gaugeSaving, setGaugeSaving] = useState(false);
  // Skipped, the gauge stays unset and this form asks no more.
  const [gaugeSkipped, setGaugeSkipped] = useState(false);

  // Photos live in the private cache only as long as the Fill-Up Draft
  // (ADR 0005); photos no draft holds go when the form closes.
  const deletePhotos = (photos: Partial<Record<ScanSlot, string>> = form.photos) => {
    for (const uri of Object.values(photos)) {
      if (uri) void scanPort.deletePhoto(uri);
    }
  };
  const photosRef = useRef(form.photos);
  const draftLiveRef = useRef(draft !== null);
  useEffect(() => {
    photosRef.current = form.photos;
    draftLiveRef.current = draft !== null;
  }, [form.photos, draft]);
  // Closing the sheet any way at all, swiped down included.
  useEffect(
    () => () => {
      if (!draftLiveRef.current) deletePhotos(photosRef.current);
    },
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );

  // A draft that expired before this open ends now, photos and all.
  useEffect(() => {
    if (draft && !restored) void endFillUpDraft();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Set while this form holds a draft; one that ends elsewhere (expiry, Erase
  // Data) clears the form with it.
  const holdsDraftRef = useRef(restored !== null);

  // Every change to a drafted form is kept, for the Vehicle it is for.
  const draftVehicleId = vehicle?.id ?? null;
  useEffect(() => {
    if (!draft || !holdsDraftRef.current || !draftVehicleId) return;
    void saveFillUpDraft({
      startedAtMs: draft.startedAtMs,
      form: { ...form, vehicleId: draftVehicleId },
    });
  }, [form]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (draft) {
      holdsDraftRef.current = true;
    } else if (holdsDraftRef.current) {
      holdsDraftRef.current = false;
      dispatch({ type: "formCleared" });
    }
  }, [draft]);

  /** Seal or Discard draft: this form ends its own draft, photos and all. */
  const endDraft = () => {
    holdsDraftRef.current = false;
    if (draft) void endFillUpDraft();
    else deletePhotos();
  };

  useEffect(() => {
    if (scanCount === 0) return;
    const refs: Record<FillUpField, React.RefObject<TextInputInstance | null>> = {
      fuel: fuelRef,
      cost: costRef,
      odometer: odometerRef,
    };
    const field = firstFieldToCheck(form);
    if (field) refs[field].current?.focus();
    // Only a new Scan moves focus, not the typing that follows it.
  }, [scanCount]); // eslint-disable-line react-hooks/exhaustive-deps

  const previousFillUp = useMemo(
    () =>
      editing
        ? fillUpBefore(editing, fillUps)
        : vehicle
          ? allVehicleAnalytics[vehicle.id]?.latestFillUp ?? null
          : null,
    [editing, fillUps, vehicle, allVehicleAnalytics]
  );
  const quote = localQuotes[fuelVariant];
  // What a Scan photo is read against, from the camera or the gallery alike.
  const scanContext: ScanContext | null = vehicle
    ? {
        benchmarkPrice: comparableBenchmarkPrice(vehicle, quote),
        lastOdometer: previousFillUp?.odometer ?? null,
        gauge: vehicle.gauge ?? null,
        layout: dashboardLayouts[vehicle.id] ?? null,
        vehicleId: vehicle.id,
        vehicles: vehicles.map((v) => ({
          id: v.id,
          lastOdometer: allVehicleAnalytics[v.id]?.latestFillUp?.odometer ?? null,
          distanceUnit: v.distanceUnit,
          gauge: v.gauge ?? null,
          layout: dashboardLayouts[v.id] ?? null,
        })),
      }
    : null;

  const readout = useMemo(
    () =>
      vehicle
        ? buildLiveReadout({ vehicle, ...inputs, previousFillUp, quote })
        : null,
    [vehicle, inputs, previousFillUp, quote]
  );
  // Backfilled receipts may predate the latest Fill-Up, so only guard "now".
  const validationOptions = {
    previousOdometer:
      !editing && daysAgo === 0 ? previousFillUp?.odometer ?? null : null,
  };
  const fullFillShown = fullFillAnswer ?? prefillFullFill(inputs);
  // Editing keeps an unknown Full Fill unknown until the rider sets it, so say it's a guess.
  const fullFillGuessed = editing !== undefined && fullFillAnswer === null;
  const copy = editing ? EDIT_COPY : LOG_COPY;
  const gaugeMarks = gaugeRowMarks(vehicle?.gauge);
  // A Dashboard Photo of a Vehicle with no gauge set asks for it in place of the picker.
  const gaugeQuestionPhoto = !editing && !gaugeSkipped ? form.photos.dashboard : undefined;
  const validation = validateFillUpInputs(inputs, { submitted, ...validationOptions });

  const setInput = (field: keyof FillUpInputs) => (text: string) =>
    dispatch({ type: "inputTyped", field, text });

  const openCamera = async (slot: ScanSlot) => {
    // The first slot tap is the only place Octane asks for the camera.
    let status = await scanPort.getPermissionStatus();
    if (status !== "granted") status = await scanPort.requestPermission();
    setCameraDenied(status !== "granted");
    if (status === "granted") setCamera(slot);
  };

  // The Scan Fill-Up shortcut opens on the camera, as if the rider tapped the
  // Dashboard slot, or a live Fill-Up Draft's next empty slot.
  useEffect(() => {
    const slot = nextEmptySlot(form.photos);
    if (!scanOnOpen || !scanOffered || !vehicle || !slot) return;
    // openCamera sets state only once the permission check has resolved.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void openCamera(slot);
  }, [scanOnOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  /** `takenAtMs` is a gallery photo's taken-at time; a camera photo has none. */
  const onCaptured = (
    tapped: ScanSlot,
    { photoUri, reading, frames }: ScanCapture,
    takenAtMs: number | null = null
  ) => {
    // The camera closes after each photo, so the rider can pocket the phone.
    setCamera(null);
    // A photo taken in the wrong slot is used for the one it shows.
    const { slot, fields, vehicleId, gauge, layout } = scanPlacement(tapped, reading);
    const replaced = form.photos[slot];
    if (replaced && replaced !== photoUri) void scanPort.deletePhoto(replaced);
    // The odometer fits one other Vehicle: switch first, by the Vehicle-select rules.
    const matched = vehicleId ? vehicles.find((v) => v.id === vehicleId) : undefined;
    const switchAction = matched
      ? ({ type: "vehicleSelected", vehicleId: matched.id } as const)
      : null;
    if (switchAction) dispatch(switchAction);
    if (slot === "dashboard") {
      setSwitchedTo(matched?.name ?? null);
      dashboardFramesRef.current = { photoUri, frames };
    }
    // A gallery photo's taken-at time sets the day: "Date from photo".
    const daysAgo = takenAtMs === null ? null : photoDaysAgo(takenAtMs, openedAtMs);
    // After the switch, so its reset doesn't clear the gauge read off the matched Vehicle.
    // A Dashboard Photo's layout belongs to the Vehicle it was read for.
    const layoutVehicleId = matched?.id ?? vehicle?.id;
    const action = {
      type: "scanRead",
      slot,
      photoUri,
      fields,
      gauge,
      ...(daysAgo === null ? {} : { daysAgo }),
      ...(layout && layoutVehicleId ? { layout: { vehicleId: layoutVehicleId, layout } } : {}),
    } as const;
    dispatch(action);
    setScanCount((count) => count + 1);
    // The first photo read starts the Fill-Up Draft; typing alone never does.
    // A draft runs from when its photo was taken, so an import older than its
    // lifetime starts none and simply fills the form.
    const nowMs = Date.now();
    const startedAtMs = Math.min(nowMs, takenAtMs ?? nowMs);
    if (!draft && vehicle && nowMs - startedAtMs < FILL_UP_DRAFT_LIFETIME_MS) {
      void saveFillUpDraft({
        startedAtMs,
        form: {
          ...fillUpFormReducer(
            switchAction ? fillUpFormReducer(form, switchAction) : form,
            action
          ),
          vehicleId: matched?.id ?? vehicle.id,
        },
      });
    }
  };

  /**
   * The inline gauge answer: saved to the Vehicle through the Vehicle update,
   * then the gauge is read from the same Dashboard Photo.
   */
  const answerGauge = async (gauge: Gauge) => {
    if (!vehicle || gaugeSaving) return;
    setGaugeSaving(true);
    try {
      await updateVehicle(
        vehicle.id,
        {
          name: vehicle.name,
          makeModel: vehicle.makeModel,
          year: vehicle.year,
          distanceUnit: vehicle.distanceUnit,
          volumeUnit: vehicle.volumeUnit,
          currency: vehicle.currency,
          defaultFuelVariant: vehicle.defaultFuelVariant,
          accentColor: vehicle.accentColor,
          gauge,
        },
        // It answers only the Capacity Nudge's gauge question.
        { gaugeOnly: true }
      );
      const captured = dashboardFramesRef.current;
      const photoUri = form.photos.dashboard;
      if (photoUri && captured?.photoUri === photoUri) {
        dispatch({
          type: "scanRead",
          slot: "dashboard",
          photoUri,
          fields: {},
          gauge: readGauge(captured.frames.map((frame) => frame.luma), gauge),
        });
      }
    } catch {
      // Not saved: the question stays, to answer again.
    } finally {
      setGaugeSaving(false);
    }
  };

  const mountedRef = useRef(true);
  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    []
  );

  /** Backfilling: a slot's photo picked from the gallery and read as a still. */
  const importPhoto = async (slot: ScanSlot) => {
    if (!scanContext) return;
    const picked = await scanPort.importPhoto().catch(() => null);
    if (!picked) return;
    if (!mountedRef.current) {
      // The sheet closed while the picker was open: nothing holds the copy.
      void scanPort.deletePhoto(picked.uri);
      return;
    }
    const reading = readScan(picked.frames, scanContext);
    onCaptured(slot, { photoUri: picked.uri, reading, frames: picked.frames }, picked.takenAtMs);
  };

  const closeForm = () => {
    // A Fill-Up Draft keeps its photos until it ends.
    if (!draft) deletePhotos();
    closeFillUpSheet();
  };

  const discardDraft = () => {
    endDraft();
    dispatch({ type: "formCleared" });
  };

  const handleSave = async () => {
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
      if (editing) {
        await updateFillUp(editing.id, {
          ...values,
          fuelVariant,
          stationName,
          notes,
          // An untouched unknown stays unknown: the guess is never written back.
          fullFill: fullFillAnswer,
          gaugeReading,
        });
        closeFillUpSheet();
        return;
      }
      const fillUp = await addFillUp({
        vehicleId: vehicle.id,
        ...values,
        fuelVariant,
        loggedAt: new Date(Date.now() - daysAgo * MS_PER_DAY).toISOString(),
        stationName,
        notes,
        fullFill: fullFillShown,
        gaugeReading,
      });
      // A Dashboard Photo sealed as it was read teaches its Vehicle's layout.
      const learned = layoutToLearn(form.layoutCandidate, {
        vehicleId: vehicle.id,
        odometer: inputs.odometer,
        gaugeReading,
      });
      if (learned) void saveDashboardLayout(vehicle.id, learned);
      // Sealed: the draft and its photos have done their job.
      endDraft();
      if (process.env.EXPO_OS === "ios") {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      // The closure still holds the analytics from before the save.
      setSealed({
        fillUp,
        previousFillUp,
        before: allVehicleAnalytics[vehicle.id]?.fuelEstimate ?? null,
      });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save this Fill-Up.");
    } finally {
      sealingRef.current = false;
      setSaving(false);
    }
  };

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
          onClose={closeFillUpSheet}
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
        verdict={buildPeakEndVerdict({
          vehicle,
          ...sealed,
          after: allVehicleAnalytics[vehicle.id]?.fuelEstimate ?? null,
        })}
        onDone={closeFillUpSheet}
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
          title={copy.title}
          closeTestID={copy.closeTestID}
          closeLabel={copy.closeLabel}
          onClose={closeForm}
        />
      </View>
      <LiveReadout readout={readout} caption={`${vehicle.name} • ${variantLabel}`} />

      <ScrollView
        testID="fill-up-scroll"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{
          paddingTop: 20,
          paddingBottom: 16,
          gap: 18,
        }}
      >
        {scanOffered ? (
          <ScanSlots
            photos={form.photos}
            cameraDenied={cameraDenied}
            onOpenCamera={(slot) => void openCamera(slot)}
            onImport={(slot) => void importPhoto(slot)}
            onOpenSettings={() => void scanPort.openSettings()}
          />
        ) : null}
        {draft ? (
          <FillUpDraftBar
            expiresAtMs={fillUpDraftExpiresAtMs(draft)}
            onDiscard={discardDraft}
          />
        ) : null}

        {!editing && vehicles.length > 1 ? (
          <SelectorPills
            accessibilityLabel="Vehicle"
            testIDPrefix="fill-up-vehicle"
            options={vehicles.map((v) => ({ id: v.id, label: v.name }))}
            selectedId={vehicle.id}
            onSelect={(vehicleId) => {
              setSwitchedTo(null);
              dispatch({ type: "vehicleSelected", vehicleId });
            }}
          />
        ) : null}
        {switchedTo ? (
          <Text
            testID="fill-up-vehicle-switched"
            accessibilityLiveRegion="polite"
            style={[typography.subhead, { color: obsidian.ivoryMuted, paddingHorizontal: 20 }]}
          >
            {`Switched to ${switchedTo}: odometer matches`}
          </Text>
        ) : null}

        <SelectorPills
          accessibilityLabel="Fuel Variant"
          testIDPrefix="fuel-variant-pill"
          options={FUEL_VARIANT_OPTIONS}
          selectedId={fuelVariant}
          onSelect={(fuelVariant) => dispatch({ type: "fuelVariantSelected", fuelVariant })}
        />

        <View style={{ paddingHorizontal: 20, gap: 12 }}>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <PumpInput
              testID="fill-up-input-fuel"
              inputRef={fuelRef}
              label="Fuel"
              unit={vehicle.volumeUnit}
              value={inputs.fuel}
              onChangeText={setInput("fuel")}
              placeholder="35.0"
              error={validation.errors.fuel}
              scanTag={form.scanTags.fuel}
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
              scanTag={form.scanTags.cost}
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
            scanTag={form.scanTags.odometer}
            returnKeyType="done"
          />
        </View>

        <View style={{ paddingHorizontal: 20, gap: 14 }}>
          <TankFullToggle
            value={fullFillShown}
            guessed={fullFillGuessed}
            onChange={(fullFill) => dispatch({ type: "fullFillAnswered", fullFill })}
          />
          {gaugeMarks ? (
            <GaugeRow
              marks={gaugeMarks}
              value={gaugeReading}
              onChange={(reading) => dispatch({ type: "gaugeReadingSet", gaugeReading: reading })}
              scanTag={form.scanTags.gauge}
              photoUri={form.photos.dashboard}
            />
          ) : gaugeQuestionPhoto ? (
            <GaugeQuestion
              photoUri={gaugeQuestionPhoto}
              saving={gaugeSaving}
              onAnswer={(gauge) => void answerGauge(gauge)}
              onSkip={() => setGaugeSkipped(true)}
            />
          ) : null}
        </View>

        <FillUpDetails
          expanded={detailsOpen}
          onToggle={() => setDetailsOpen((open) => !open)}
          time={
            editing
              ? { kind: "fixed", label: formatLoggedDay(editing.loggedAt) }
              : {
                  kind: "backfill",
                  daysAgo,
                  onDaysAgoChange: (days) => dispatch({ type: "daysAgoSet", daysAgo: days }),
                  referenceMs: openedAtMs,
                  fromPhoto: form.dateFromPhoto !== null,
                }
          }
          stationName={stationName}
          onStationNameChange={(text) => dispatch({ type: "stationNameTyped", text })}
          notes={notes}
          onNotesChange={(text) => dispatch({ type: "notesTyped", text })}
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
          testID={copy.saveTestID}
          label={copy.saveLabel}
          loading={saving}
          onPress={() => void handleSave()}
        />
      </View>

      {camera && scanContext ? (
        <ScanCamera
          port={scanPort}
          guide={SCAN_GUIDES[camera]}
          context={scanContext}
          onCaptured={(capture) => onCaptured(camera, capture)}
          onClose={() => setCamera(null)}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}
