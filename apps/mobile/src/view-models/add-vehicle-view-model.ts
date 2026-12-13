/**
 * Pure Add Vehicle view-model: unit/currency presets, draft validation, the
 * curated metallic finish persisted onto the Vehicle, the live preview Vehicle
 * Pass, and editing a saved Vehicle in the same form. No React Native imports,
 * so it runs directly under `node --test`.
 */
import {
  computeVehicleAnalytics,
  convertFillUpUnits,
  type DistanceUnit,
  type FillUp,
  type FuelVariantId,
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
}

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
}

export interface VehicleDraftValidation {
  errors: { name?: string; year?: string };
  values: VehicleDraftValues | null;
}

function unitPresetFor(id: UnitPresetId): UnitPreset {
  return UNIT_PRESETS.find((p) => p.id === id) ?? UNIT_PRESETS[0]!;
}

function finishAccentFor(id: MetallicFinishId): string {
  return getMetallicFinish(id).accent;
}

function parseYear(raw: string): number | undefined {
  return /^\d{4}$/.test(raw.trim()) ? Number(raw.trim()) : undefined;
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

  const errors: VehicleDraftValidation["errors"] = {};
  if (options.submitted && nameError) errors.name = nameError;
  if (options.submitted && yearError) errors.year = yearError;

  if (nameError || yearError) return { errors, values: null };

  const units = unitPresetFor(draft.unitPreset);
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
    },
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
  return buildVehiclePasses([vehicle], analytics, PREVIEW_VEHICLE_ID)[0]!;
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
  };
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
  const unitsChanged =
    values.distanceUnit !== vehicle.distanceUnit || values.volumeUnit !== vehicle.volumeUnit;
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
