/**
 * Pure Add Vehicle view-model: unit/currency presets, draft validation, the
 * curated metallic finish persisted onto the Vehicle, and the live preview
 * Vehicle Pass. No React Native imports, so it runs directly under `node --test`.
 */
import type { DistanceUnit, FuelVariantId, Vehicle, VolumeUnit } from "@octane/core";
import {
  METALLIC_FINISHES,
  type MetallicFinishId,
} from "../theme/metallic-finishes.ts";
import { buildVehiclePasses, type VehiclePassModel } from "./overview-view-model.ts";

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
  return (METALLIC_FINISHES.find((f) => f.id === id) ?? METALLIC_FINISHES[0]!).accent;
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

/** The draft rendered as a brand-new Vehicle Pass, for live finish feedback. */
export function buildPreviewPass(draft: VehicleDraft): VehiclePassModel {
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
  return buildVehiclePasses([vehicle], {}, PREVIEW_VEHICLE_ID)[0]!;
}
