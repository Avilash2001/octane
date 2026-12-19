/**
 * Pure Add Vehicle view-model: unit/currency presets, draft validation, the
 * curated metallic finish persisted onto the Vehicle, the live preview Vehicle
 * Pass, editing a saved Vehicle in the same form, the Model Profile prefill of
 * Tank Capacity and gauge, and the one-time nudge to add them to a Vehicle
 * saved before Octane asked. No React Native imports,
 * so it runs directly under `node --test`.
 */
import {
  computeVehicleAnalytics,
  convertFillUpUnits,
  convertVolume,
  modelProfileLabel,
  searchModelProfiles,
  unitsDiffer,
  type DistanceUnit,
  type FillUp,
  type FuelVariantId,
  type Gauge,
  type GaugeType,
  type ModelProfile,
  type Vehicle,
  type VehicleUnits,
  type VolumeUnit,
} from "@octane/core";
import {
  getMetallicFinish,
  resolveMetallicFinish,
  type MetallicFinishId,
} from "../theme/metallic-finishes.ts";
import {
  buildVehiclePasses,
  claimedEconomyFromModelProfile,
  pluralize,
  type VehiclePassModel,
} from "./overview-view-model.ts";

export type UnitPresetId = "metric" | "imperial";

export interface UnitPreset {
  id: UnitPresetId;
  label: string;
  distanceUnit: DistanceUnit;
  volumeUnit: VolumeUnit;
}

export const UNIT_PRESETS: readonly UnitPreset[] = [
  { id: "metric", label: "Metric • km & L", distanceUnit: "km", volumeUnit: "L" },
  { id: "imperial", label: "Imperial • mi & gal", distanceUnit: "mi", volumeUnit: "gal" },
];

export const CURRENCY_PRESETS = ["INR", "USD", "AED", "SGD", "EUR", "GBP"] as const;

export const PREVIEW_VEHICLE_ID = "preview";
const PLACEHOLDER_NAME = "Your Vehicle";
const MIN_MODEL_YEAR = 1900;

export interface VehicleDraft {
  name: string;
  makeModel: string;
  /** Raw text from the year input. */
  year: string;
  unitPreset: UnitPresetId;
  currency: string;
  defaultFuelVariant: FuelVariantId;
  finishId: MetallicFinishId;
  /** Raw text from the Tank Capacity input, in the unit preset's volume unit. */
  tankCapacity: string;
  /** "none" while the gauge isn't set. */
  gaugeType: GaugeChoice;
  /** Bars on a full tank; only meaningful for a bar gauge. */
  barCount: number | null;
}

export type GaugeChoice = GaugeType | "none";

export const GAUGE_CHOICES: readonly { id: GaugeChoice; label: string }[] = [
  { id: "none", label: "Not set" },
  { id: "bars", label: "Bars" },
  { id: "needle", label: "Needle" },
];

/** Bar counts offered for a bar gauge. */
export const BAR_COUNT_CHOICES: readonly number[] = [3, 4, 5, 6, 7, 8, 9, 10];

// Larger than any road Vehicle's tank, to catch a slipped decimal point.
const MAX_TANK_LITRES = 300;

/** Validated values, shaped for the store's `addVehicle`. */
export interface VehicleDraftValues {
  name: string;
  makeModel?: string;
  year?: number;
  distanceUnit: DistanceUnit;
  volumeUnit: VolumeUnit;
  currency: string;
  defaultFuelVariant: FuelVariantId;
  /** The chosen finish's accent hex; `resolveMetallicFinish` maps it back. */
  accentColor: string;
  /** In `volumeUnit`; null when left blank. */
  tankCapacity: number | null;
  gauge: Gauge | null;
}

export interface VehicleDraftValidation {
  errors: { name?: string; year?: string; tankCapacity?: string };
  values: VehicleDraftValues | null;
}

export function unitPresetFor(id: UnitPresetId): UnitPreset {
  return UNIT_PRESETS.find((p) => p.id === id) ?? UNIT_PRESETS[0]!;
}

function finishAccentFor(id: MetallicFinishId): string {
  return getMetallicFinish(id).accent;
}

function parseYear(raw: string): number | undefined {
  return /^\d{4}$/.test(raw.trim()) ? Number(raw.trim()) : undefined;
}

/** A typed amount (comma or point decimals); null when blank, NaN when unreadable. */
function parseCapacity(raw: string): number | null {
  const text = raw.trim().replace(",", ".");
  if (text === "") return null;
  return /^\d*\.?\d+$|^\d+\.$/.test(text) ? Number(text) : Number.NaN;
}

/**
 * A capacity as field text: litres to 2 decimals, gallons to 3, so switching
 * units back and forth returns the figure the rider typed.
 */
export function formatTankCapacity(amount: number, unit: VolumeUnit): string {
  const decimals = unit === "gal" ? 3 : 2;
  return String(Number(amount.toFixed(decimals)));
}

/** An example capacity in this unit, for the field's placeholder and error. */
export function capacityExample(unit: VolumeUnit): string {
  return unit === "gal" ? "12.5" : "5.1";
}

/** A Model Profile's Tank Capacity as field text in this unit. */
function profileCapacityText(profile: ModelProfile, unit: VolumeUnit): string {
  return formatTankCapacity(convertVolume(profile.tankCapacityLitres, "L", unit), unit);
}

/** A gauge as the draft's gauge fields; the reverse of `gaugeFromDraft`. */
function gaugeDraftFields(
  gauge: Gauge | null | undefined
): Pick<VehicleDraft, "gaugeType" | "barCount"> {
  if (!gauge) return { gaugeType: "none", barCount: null };
  return gauge.type === "bars"
    ? { gaugeType: "bars", barCount: gauge.barCount }
    : { gaugeType: "needle", barCount: null };
}

/** The draft's gauge; a bar gauge without its bar count isn't one yet. */
function gaugeFromDraft(draft: VehicleDraft): Gauge | null {
  if (draft.gaugeType === "needle") return { type: "needle" };
  if (draft.gaugeType === "bars" && draft.barCount !== null) {
    return { type: "bars", barCount: draft.barCount };
  }
  return null;
}

/**
 * Validates the draft. Errors appear only once the driver has tried to save,
 * so a blank form never opens shouting.
 */
export function validateVehicleDraft(
  draft: VehicleDraft,
  options: { submitted: boolean; currentYear: number }
): VehicleDraftValidation {
  const name = draft.name.trim();
  const yearText = draft.year.trim();
  const year = parseYear(yearText);

  const nameError = name ? undefined : "Give this Vehicle a name, e.g. Daily Creta.";
  const yearValid =
    yearText === "" ||
    (year !== undefined && year >= MIN_MODEL_YEAR && year <= options.currentYear + 1);
  const yearError = yearValid
    ? undefined
    : `Enter a model year between ${MIN_MODEL_YEAR} and ${options.currentYear + 1}.`;

  const units = unitPresetFor(draft.unitPreset);
  const tankCapacity = parseCapacity(draft.tankCapacity);
  const maxCapacity = convertVolume(MAX_TANK_LITRES, "L", units.volumeUnit);
  const capacityError =
    tankCapacity === null || (tankCapacity > 0 && tankCapacity <= maxCapacity)
      ? undefined
      : `Enter the tank size in ${units.volumeUnit}, e.g. ${capacityExample(units.volumeUnit)}, or leave it blank.`;

  const errors: VehicleDraftValidation["errors"] = {};
  if (options.submitted && nameError) errors.name = nameError;
  if (options.submitted && yearError) errors.year = yearError;
  if (options.submitted && capacityError) errors.tankCapacity = capacityError;

  if (nameError || yearError || capacityError) {
    return { errors, values: null };
  }

  return {
    errors,
    values: {
      name,
      makeModel: draft.makeModel.trim() || undefined,
      year,
      distanceUnit: units.distanceUnit,
      volumeUnit: units.volumeUnit,
      currency: draft.currency,
      defaultFuelVariant: draft.defaultFuelVariant,
      accentColor: finishAccentFor(draft.finishId),
      tankCapacity,
      gauge: gaugeFromDraft(draft),
    },
  };
}

export interface ModelSuggestion {
  id: string;
  /** Make and model, as it fills the field. */
  label: string;
  /** What picking it prefills, in the draft's volume unit, e.g. "5.1 L tank · 5 bars". */
  detail: string;
  profile: ModelProfile;
}

/**
 * Model Profiles matching the typed make and model, for the autocomplete. A
 * name typed out in full is still offered: only picking it prefills.
 */
export function modelSuggestions(
  makeModel: string,
  unitPreset: UnitPresetId
): ModelSuggestion[] {
  const { volumeUnit } = unitPresetFor(unitPreset);
  return searchModelProfiles(makeModel).map((profile) => {
    const capacity = profileCapacityText(profile, volumeUnit);
    const gauge =
      profile.gauge.type === "bars" ? `${profile.gauge.barCount} bars` : "needle gauge";
    return {
      id: profile.id,
      label: modelProfileLabel(profile),
      detail: `${capacity} ${volumeUnit} tank · ${gauge}`,
      profile,
    };
  });
}

/**
 * Picking a Model Profile: its make and model fill the field, and its Tank
 * Capacity (in the draft's volume unit) and gauge are prefilled, still
 * editable. Its claimed Fuel Economy stays reference data and isn't saved.
 */
export function selectModelProfile(draft: VehicleDraft, profile: ModelProfile): VehicleDraft {
  const { volumeUnit } = unitPresetFor(draft.unitPreset);
  return {
    ...draft,
    makeModel: modelProfileLabel(profile),
    tankCapacity: profileCapacityText(profile, volumeUnit),
    ...gaugeDraftFields(profile.gauge),
  };
}

/** Switches the unit preset, converting a typed capacity so it means the same tank. */
export function changeUnitPreset(draft: VehicleDraft, unitPreset: UnitPresetId): VehicleDraft {
  const from = unitPresetFor(draft.unitPreset).volumeUnit;
  const to = unitPresetFor(unitPreset).volumeUnit;
  const capacity = parseCapacity(draft.tankCapacity);
  const convertible = capacity !== null && Number.isFinite(capacity) && from !== to;
  return {
    ...draft,
    unitPreset,
    tankCapacity: convertible
      ? formatTankCapacity(convertVolume(capacity, from, to), to)
      : draft.tankCapacity,
  };
}

/** A saved Vehicle's Fill-Ups and the units they are recorded in. */
export interface PreviewHistory {
  units: VehicleUnits;
  fillUps: readonly FillUp[];
}

/**
 * The draft rendered as a Vehicle Pass, for live finish feedback: brand-new
 * when adding, or with an edited Vehicle's stats re-expressed in the draft's
 * units, the way saving would convert its Fill-Ups.
 */
/** The draft's Tank Capacity when it reads as one; none while blank or mistyped. */
function previewCapacity(raw: string): number | undefined {
  const capacity = parseCapacity(raw);
  return capacity !== null && Number.isFinite(capacity) && capacity > 0 ? capacity : undefined;
}

export function buildPreviewPass(
  draft: VehicleDraft,
  history?: PreviewHistory
): VehiclePassModel {
  const units = unitPresetFor(draft.unitPreset);
  const vehicle: Vehicle = {
    id: PREVIEW_VEHICLE_ID,
    name: draft.name.trim() || PLACEHOLDER_NAME,
    makeModel: draft.makeModel.trim() || undefined,
    year: parseYear(draft.year),
    distanceUnit: units.distanceUnit,
    volumeUnit: units.volumeUnit,
    currency: draft.currency,
    defaultFuelVariant: draft.defaultFuelVariant,
    accentColor: finishAccentFor(draft.finishId),
    // As typed, so the preview's Economy Range follows the capacity and gauge.
    tankCapacity: previewCapacity(draft.tankCapacity),
    gauge: gaugeFromDraft(draft),
    createdAt: "",
    updatedAt: "",
  };
  const analytics = history?.fillUps.length
    ? {
        [PREVIEW_VEHICLE_ID]: computeVehicleAnalytics(
          vehicle,
          history.fillUps.map((f) => ({
            ...convertFillUpUnits(f, history.units, units),
            vehicleId: PREVIEW_VEHICLE_ID,
          }))
        ),
      }
    : {};
  return buildVehiclePasses(
    [vehicle],
    analytics,
    PREVIEW_VEHICLE_ID,
    claimedEconomyFromModelProfile
  )[0]!;
}

/** A saved Vehicle's details as a draft, so the Add Vehicle form can edit them. */
export function draftFromVehicle(vehicle: Vehicle): VehicleDraft {
  return {
    name: vehicle.name,
    makeModel: vehicle.makeModel ?? "",
    year: vehicle.year !== undefined && vehicle.year !== null ? String(vehicle.year) : "",
    unitPreset: vehicle.distanceUnit === "mi" ? "imperial" : "metric",
    currency: vehicle.currency,
    defaultFuelVariant: vehicle.defaultFuelVariant,
    finishId: resolveMetallicFinish(vehicle.accentColor).id,
    tankCapacity:
      typeof vehicle.tankCapacity === "number"
        ? formatTankCapacity(vehicle.tankCapacity, vehicle.volumeUnit)
        : "",
    ...gaugeDraftFields(vehicle.gauge),
  };
}

/**
 * The Vehicle to nudge for its Tank Capacity and gauge, or null: one without
 * a capacity whose nudge hasn't been answered or dismissed (`retiredIds`),
 * the active Vehicle first. Vehicles added through the form are retired when
 * saved, so only those from before Octane asked are nudged.
 */
export function capacityNudgeVehicle(
  vehicles: readonly Vehicle[],
  retiredIds: readonly string[],
  activeVehicleId: string | null
): Vehicle | null {
  const retired = new Set(retiredIds);
  const eligible = vehicles.filter(
    (v) => !v.deletedAt && typeof v.tankCapacity !== "number" && !retired.has(v.id)
  );
  return eligible.find((v) => v.id === activeVehicleId) ?? eligible[0] ?? null;
}

/**
 * Keeps the Vehicle's stored accent while its finish is unchanged, so saving
 * other details never rewrites a legacy accent hex.
 */
export function keepUnchangedFinish(
  vehicle: Vehicle,
  values: VehicleDraftValues
): VehicleDraftValues {
  const sameFinish =
    resolveMetallicFinish(values.accentColor).id ===
    resolveMetallicFinish(vehicle.accentColor).id;
  return sameFinish ? { ...values, accentColor: vehicle.accentColor } : values;
}

/**
 * Keeps the Vehicle's exact Tank Capacity (converted to the new units) while
 * the field still shows it, so saving never rounds it to the field's decimals.
 */
export function keepUnchangedCapacity(
  vehicle: Vehicle,
  values: VehicleDraftValues
): VehicleDraftValues {
  if (typeof vehicle.tankCapacity !== "number" || values.tankCapacity === null) return values;
  const exact = convertVolume(vehicle.tankCapacity, vehicle.volumeUnit, values.volumeUnit);
  const shown = Number(formatTankCapacity(exact, values.volumeUnit));
  return values.tankCapacity === shown ? { ...values, tankCapacity: exact } : values;
}

/** The currency presets, plus a Vehicle's own currency when it is not one of them. */
export function currencyChoices(currency: string): string[] {
  const presets: string[] = [...CURRENCY_PRESETS];
  return presets.includes(currency) ? presets : [...presets, currency];
}

export interface FillUpImpact {
  title: string;
  message: string;
}

/**
 * What saving these details does to the Vehicle's past Fill-Ups, for the
 * confirmation before saving; null when they are untouched. A unit change
 * converts them so their stats stay true; a currency change only relabels
 * their costs, as Octane has no exchange rates.
 */
export function describeFillUpImpact(
  vehicle: Vehicle,
  values: VehicleDraftValues,
  fillUpCount: number
): FillUpImpact | null {
  if (fillUpCount === 0) return null;
  const unitsChanged = unitsDiffer(values, vehicle);
  const currencyChanged = values.currency !== vehicle.currency;
  if (!unitsChanged && !currencyChanged) return null;

  const fillUps = pluralize(fillUpCount, "Fill-Up");
  const sentences: string[] = [];
  if (unitsChanged) {
    sentences.push(
      `${fillUpCount === 1 ? "Its Fill-Up" : `Its ${fillUps}`} will be converted to ${values.distanceUnit} and ${values.volumeUnit}, so fuel economy and costs per distance stay true.`
    );
  }
  if (currencyChanged) {
    sentences.push(
      `Past costs keep their amounts and will show in ${values.currency}: Octane doesn't convert between currencies.`
    );
  }
  return { title: `Update ${fillUps}?`, message: sentences.join(" ") };
}
