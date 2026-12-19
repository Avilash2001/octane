/**
 * Pure Log Fill-Up view-model: parses the at-the-pump inputs, builds the pinned
 * live telemetry readout, and the Peak-End confirmation verdict shown after a
 * Fill-Up is sealed. No React Native imports, so it runs under `node --test`.
 */
import {
  economyRangeLabel,
  formatCurrency,
  formatEconomyUnit,
  gaugeMarkCount,
  guessFullFill,
  type FillUp,
  type FuelEstimate,
  type FuelVariantId,
  type FullFill,
  type Gauge,
  type GaugeReading,
  type LocalFuelPriceQuote,
  type Vehicle,
} from "@octane/core";
import type { DashboardLayout, DashboardLayoutCandidate } from "../scan/dashboard-layout.ts";
import {
  SCAN_PHOTO_KINDS,
  type ScanContext,
  type ScanFieldReading,
  type ScanGaugeReading,
  type ScanPhotoKind,
  type ScanReading,
} from "../scan/scan-reader.ts";
import { conflictOn, conflictVerdictSentence } from "./conflict-hint.ts";
import {
  benchmarkPriceFor,
  comparableBenchmarkPrice,
  formatUnitPrice,
  pumpUnitPrice,
} from "./fuel-pricing.ts";
import { formatOdometer } from "./overview-view-model.ts";

const PLACEHOLDER = "--";

export interface LiveReadoutInput {
  vehicle: Vehicle;
  /** Raw text of the three thumb-zone inputs. */
  fuel: string;
  cost: string;
  odometer: string;
  /** The Vehicle's latest Fill-Up before this one, if any. */
  previousFillUp: FillUp | null;
  /** Local quote for the selected Fuel Variant, if one has been resolved. */
  quote: LocalFuelPriceQuote | undefined;
}

export type BenchmarkTone = "savings" | "premium" | "par" | "neutral";

export interface LiveReadout {
  pumpUnitPrice: { value: string; unit: string };
  /** Local Benchmark Price and the Pump Unit Price's delta against it. */
  benchmark: {
    priceLabel: string;
    deltaLabel: string | null;
    tone: BenchmarkTone;
  } | null;
  /** Distance driven since the previous Fill-Up. */
  interval: { value: string; note: string | null };
}

export type FillUpField = "fuel" | "cost" | "odometer";
export type FillUpInputs = Record<FillUpField, string>;

export interface FillUpValidation {
  /** Inline error per field; absent when the field is fine (or not yet due). */
  errors: Partial<Record<FillUpField, string>>;
  /** Parsed values, only when every input is valid. */
  values: { fuelAmount: number; totalCost: number; odometer: number } | null;
}

const FIELD_NAMES: Record<FillUpField, string> = {
  fuel: "Fuel",
  cost: "Cost",
  odometer: "Odometer",
};

/** Plain decimal (optionally signed), with "." or "," as the separator. */
const DECIMAL_PATTERN = /^-?(\d+([.,]\d*)?|[.,]\d+)$/;

type ParsedAmount =
  | { kind: "empty" }
  | { kind: "invalid" }
  | { kind: "number"; value: number };

function parseAmount(raw: string): ParsedAmount {
  const text = raw.trim();
  if (text === "") return { kind: "empty" };
  if (!DECIMAL_PATTERN.test(text)) return { kind: "invalid" };
  return { kind: "number", value: Number(text.replace(",", ".")) };
}

function parsePositive(raw: string): number | null {
  const parsed = parseAmount(raw);
  return parsed.kind === "number" && parsed.value > 0 ? parsed.value : null;
}

/**
 * Guards the three thumb-zone inputs. Empty inputs only count as errors once
 * the driver has tried to seal, so typing never flashes "Required".
 */
export function validateFillUpInputs(
  inputs: FillUpInputs,
  {
    submitted,
    previousOdometer = null,
  }: {
    submitted: boolean;
    /** Odometer of the previous Fill-Up when logging now; readings must exceed it. */
    previousOdometer?: number | null;
  }
): FillUpValidation {
  const errors: FillUpValidation["errors"] = {};
  const parsed = {} as Record<FillUpField, number>;

  for (const field of Object.keys(FIELD_NAMES) as FillUpField[]) {
    const result = parseAmount(inputs[field]);
    if (result.kind === "empty") {
      if (submitted) errors[field] = "Required";
    } else if (result.kind === "invalid") {
      errors[field] = "Numbers only";
    } else if (result.value <= 0) {
      errors[field] = `${FIELD_NAMES[field]} must be more than 0`;
    } else if (
      field === "odometer" &&
      previousOdometer !== null &&
      result.value <= previousOdometer
    ) {
      errors[field] = "Must be above the last odometer";
    } else {
      parsed[field] = result.value;
    }
  }

  const complete = (Object.keys(FIELD_NAMES) as FillUpField[]).every(
    (field) => parsed[field] !== undefined
  );
  return {
    errors,
    values: complete
      ? { fuelAmount: parsed.fuel, totalCost: parsed.cost, odometer: parsed.odometer }
      : null,
  };
}

/**
 * How a Scan left a field: "scanned" (it passed the checks), "check" (a best
 * guess that failed them) or "unread" (left for the rider to type). Gone once
 * the rider edits the field.
 */
export type ScanTag = "scanned" | "check" | "unread";

/** What a Scan can tag: the three inputs, and the Gauge Reading picker. */
export type ScanTagged = FillUpField | "gauge";

const SCAN_TAG_OF: Record<ScanFieldReading["status"], ScanTag> = {
  read: "scanned",
  unsure: "check",
  "not-found": "unread",
};

/**
 * Everything the rider has set on the Log Fill-Up form, as one serialisable
 * value. Changed only through `fillUpFormReducer`, so whatever sets several
 * fields at once (or saves and restores the form whole) has one place to go.
 */
export interface FillUpForm {
  /** The Vehicle picked on the form; null follows the active Vehicle. */
  vehicleId: string | null;
  /** A Fuel Variant pill tap; null follows the Vehicle's preferred grade. */
  fuelVariantOverride: FuelVariantId | null;
  /** Raw text of the three thumb-zone inputs. */
  inputs: FillUpInputs;
  gaugeReading: GaugeReading | null;
  /** The rider's own Tank full answer; null shows (and when logging, saves) the guess. */
  fullFillAnswer: FullFill | null;
  /** How many days before today a backfilled Fill-Up was logged. */
  daysAgo: number;
  stationName: string;
  notes: string;
  /** How a Scan left each field it touched, the Gauge Reading included. */
  scanTags: Partial<Record<ScanTagged, ScanTag>>;
  /** Each slot's photo, a file in the app's private cache. */
  photos: Partial<Record<ScanPhotoKind, string>>;
  /**
   * The gallery photo whose taken-at time set `daysAgo` ("Date from photo"),
   * or null once the rider sets the day (or no photo had a date).
   */
  dateFromPhoto: ScanPhotoKind | null;
  /**
   * The Dashboard Layout the Dashboard Photo read, with the values it read:
   * Seal saves it only if those are sealed unchanged.
   */
  layoutCandidate: DashboardLayoutCandidate | null;
  /**
   * The rider skipped "What gauge does this Vehicle have?": this form asks no
   * more, a reopened Fill-Up Draft included, until another Vehicle is picked.
   */
  gaugeQuestionSkipped: boolean;
}

export type FillUpFormAction =
  | { type: "inputTyped"; field: FillUpField; text: string }
  | { type: "vehicleSelected"; vehicleId: string }
  | { type: "fuelVariantSelected"; fuelVariant: FuelVariantId }
  | { type: "gaugeReadingSet"; gaugeReading: GaugeReading | null }
  | { type: "fullFillAnswered"; fullFill: FullFill }
  | { type: "daysAgoSet"; daysAgo: number }
  | { type: "stationNameTyped"; text: string }
  | { type: "notesTyped"; text: string }
  /** "What gauge does this Vehicle have?" was skipped. */
  | { type: "gaugeQuestionSkipped" }
  /** Back to a blank form: the Fill-Up Draft it held has ended. */
  | { type: "formCleared" }
  /** A Scan photo was taken in `slot` and read into the fields it found. */
  | {
      type: "scanRead";
      slot: ScanPhotoKind;
      photoUri: string;
      fields: Partial<Record<FillUpField, ScanFieldReading>>;
      /** The Gauge Reading a Dashboard Photo suggests, when the Vehicle has a gauge. */
      gauge?: ScanGaugeReading;
      /** A gallery photo's day, from its taken-at time (see `photoDaysAgo`). */
      daysAgo?: number;
      /** The Vehicle the photo was read for: the form is for it from now on. */
      vehicleId?: string;
      /**
       * The odometer matched `vehicleId`, not the Vehicle the form was on: the
       * form switches to it first, by the Vehicle-select rules.
       */
      switchesVehicle?: boolean;
      /** A Dashboard Photo's layout candidate, for `vehicleId`. */
      layout?: DashboardLayout;
    };

/** What a Scan has left on a form: nothing, on a new form or an Edit Fill-Up. */
function blankScan(): Pick<
  FillUpForm,
  "scanTags" | "photos" | "dateFromPhoto" | "layoutCandidate" | "gaugeQuestionSkipped"
> {
  return {
    scanTags: {},
    photos: {},
    dateFromPhoto: null,
    layoutCandidate: null,
    gaugeQuestionSkipped: false,
  };
}

/** A blank Log Fill-Up form. */
export function newFillUpForm(): FillUpForm {
  return {
    vehicleId: null,
    fuelVariantOverride: null,
    inputs: { fuel: "", cost: "", odometer: "" },
    gaugeReading: null,
    fullFillAnswer: null,
    daysAgo: 0,
    stationName: "",
    notes: "",
    ...blankScan(),
  };
}

/** The Edit Fill-Up form for a past Fill-Up, as it was logged. */
export function fillUpFormOf(fillUp: FillUp): FillUpForm {
  return {
    vehicleId: fillUp.vehicleId,
    fuelVariantOverride: fillUp.fuelVariant,
    inputs: inputsOfFillUp(fillUp),
    gaugeReading: fillUp.gaugeReading ?? null,
    fullFillAnswer: fillUp.fullFill ?? null,
    daysAgo: 0,
    stationName: fillUp.stationName ?? "",
    notes: fillUp.notes ?? "",
    ...blankScan(),
  };
}

export function fillUpFormReducer(form: FillUpForm, action: FillUpFormAction): FillUpForm {
  switch (action.type) {
    case "inputTyped": {
      // An edited field is the rider's own: its Scan tag would no longer be true.
      const { [action.field]: _edited, ...scanTags } = form.scanTags;
      return { ...form, inputs: { ...form.inputs, [action.field]: action.text }, scanTags };
    }
    case "vehicleSelected": {
      // The grade follows the new Vehicle, and marks belong to the last one's
      // gauge. The rider picking another Vehicle says the Dashboard Photo
      // wasn't this one's: its layout teaches nothing. Its gauge question is
      // a new one.
      const { gauge: _gauge, ...scanTags } = form.scanTags;
      return {
        ...form,
        vehicleId: action.vehicleId,
        fuelVariantOverride: null,
        gaugeReading: null,
        scanTags,
        layoutCandidate: null,
        gaugeQuestionSkipped: false,
      };
    }
    case "fuelVariantSelected":
      return { ...form, fuelVariantOverride: action.fuelVariant };
    case "gaugeReadingSet": {
      // A tapped reading is the rider's own, like an edited field.
      const { gauge: _gauge, ...scanTags } = form.scanTags;
      return { ...form, gaugeReading: action.gaugeReading, scanTags };
    }
    case "fullFillAnswered":
      return { ...form, fullFillAnswer: action.fullFill };
    case "daysAgoSet":
      return { ...form, daysAgo: action.daysAgo, dateFromPhoto: null };
    case "stationNameTyped":
      return { ...form, stationName: action.text };
    case "notesTyped":
      return { ...form, notes: action.text };
    case "gaugeQuestionSkipped":
      return { ...form, gaugeQuestionSkipped: true };
    case "formCleared":
      return newFillUpForm();
    case "scanRead": {
      const { vehicleId, switchesVehicle } = action;
      if (vehicleId === undefined) return applyScan(form, action);
      // The odometer fits another Vehicle: switch first, so its reset
      // doesn't clear the gauge read off the matched Vehicle.
      const forVehicle = switchesVehicle
        ? fillUpFormReducer(form, { type: "vehicleSelected", vehicleId })
        : { ...form, vehicleId };
      return applyScan(forVehicle, action);
    }
  }
}

function applyScan(
  form: FillUpForm,
  {
    slot,
    photoUri,
    fields,
    gauge,
    daysAgo,
    vehicleId,
    layout,
  }: Extract<FillUpFormAction, { type: "scanRead" }>
): FillUpForm {
  const inputs = { ...form.inputs };
  const scanTags = { ...form.scanTags };
  let { gaugeReading } = form;
  if (gauge?.status === "not-found") {
    if (gaugeReading === null) scanTags.gauge = "unread";
  } else if (gauge) {
    gaugeReading = gauge.value;
    scanTags.gauge = SCAN_TAG_OF[gauge.status];
  }
  for (const field of Object.keys(fields) as FillUpField[]) {
    const reading = fields[field];
    if (!reading) continue;
    if (reading.status === "not-found") {
      // Nothing read: a value the rider typed stays theirs, untagged.
      if (inputs[field].trim() === "") scanTags[field] = "unread";
      continue;
    }
    inputs[field] = reading.value;
    scanTags[field] = SCAN_TAG_OF[reading.status];
  }
  const photos = { ...form.photos, [slot]: photoUri };
  const layoutCandidate: DashboardLayoutCandidate | null =
    layout && vehicleId
      ? {
          vehicleId,
          layout,
          odometer:
            fields.odometer && fields.odometer.status !== "not-found"
              ? fields.odometer.value
              : null,
          gaugeReading: gauge && gauge.status !== "not-found" ? gauge.value : null,
        }
      : form.layoutCandidate;
  const scanned = { ...form, inputs, gaugeReading, scanTags, photos, layoutCandidate };
  // The Pump Photo's time wins: that is when the rider paid.
  if (daysAgo !== undefined && (slot === "pump" || form.dateFromPhoto !== "pump")) {
    return { ...scanned, daysAgo, dateFromPhoto: slot };
  }
  return scanned;
}

/** How far back a receipt can be backfilled, in days. */
export const MAX_DAYS_AGO = 60;

/**
 * The Fill-Up day for a photo taken at `takenAtMs`: local calendar days
 * before `nowMs` (a photo stamped later than now is today). Null when it is
 * older than a backfill can go, so the day is left for the rider.
 */
export function photoDaysAgo(takenAtMs: number, nowMs: number): number | null {
  const startOfDay = (ms: number) => {
    const day = new Date(ms);
    return new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  };
  // Rounded, so a daylight-saving change in between still counts whole days.
  const days = Math.round((startOfDay(nowMs) - startOfDay(takenAtMs)) / 86_400_000);
  if (!Number.isFinite(days)) return null;
  if (days > MAX_DAYS_AGO) return null;
  return Math.max(0, days);
}

/** The first field a Scan marked "Check this", in form order: it takes focus. */
export function firstFieldToCheck(form: Pick<FillUpForm, "scanTags">): FillUpField | null {
  return (Object.keys(FIELD_NAMES) as FillUpField[]).find(
    (field) => form.scanTags[field] === "check"
  ) ?? null;
}

/**
 * The form action for a Scan photo read in the `tapped` slot, for the
 * Vehicle the form is on. A dashboard is the Dashboard Photo and fills the
 * Odometer (and the Gauge Reading, when the Vehicle has a gauge), a pump
 * display is the Pump Photo and fills Fuel and Cost, whichever slot it was
 * taken in. A photo the Scan Reader can't tell stays in its slot. The
 * pump's price per unit only checked the amounts, so no field takes it. A
 * Dashboard Photo whose odometer matched another Vehicle switches the form
 * to it. A gallery photo's taken-at time (`takenAtMs`) sets the day.
 */
export function scanReadOf(
  tapped: ScanPhotoKind,
  { photoUri, reading }: {
    photoUri: string;
    reading: Pick<ScanReading, "kind" | "fields" | "matchedVehicleId" | "gauge" | "layout">;
  },
  { vehicleId, takenAtMs, openedAtMs }: {
    /** The Vehicle the form is on. */
    vehicleId: string;
    /** A gallery photo's taken-at time; null for a camera photo. */
    takenAtMs: number | null;
    /** When the form opened, which the day is counted back from. */
    openedAtMs: number;
  }
): Extract<FillUpFormAction, { type: "scanRead" }> {
  const daysAgo = takenAtMs === null ? null : photoDaysAgo(takenAtMs, openedAtMs);
  const common = { type: "scanRead", photoUri, ...(daysAgo === null ? {} : { daysAgo }) } as const;
  if ((reading.kind ?? tapped) === "pump") {
    return {
      ...common,
      slot: "pump",
      fields: { fuel: reading.fields.fuel, cost: reading.fields.cost },
      vehicleId,
    };
  }
  const matched = reading.matchedVehicleId ?? null;
  return {
    ...common,
    slot: "dashboard",
    fields: { odometer: reading.fields.odometer },
    vehicleId: matched ?? vehicleId,
    ...(matched && matched !== vehicleId ? { switchesVehicle: true } : {}),
    ...(reading.gauge ? { gauge: reading.gauge } : {}),
    ...(reading.layout ? { layout: reading.layout } : {}),
  };
}

/** The Vehicle's highest Fill-Up, in Interval order, logged no later than `atMs`. */
function lastFillUpBy(
  fillUps: readonly FillUp[],
  vehicleId: string,
  atMs: number
): FillUp | null {
  let last: FillUp | null = null;
  for (const f of fillUps) {
    if (f.vehicleId !== vehicleId || f.deletedAt || Date.parse(f.loggedAt) > atMs) continue;
    if (!last || isBefore(last, f)) last = f;
  }
  return last;
}

/**
 * What a Scan photo taken at `atMs` is read against, from the camera or the
 * gallery alike. Each odometer is checked against the last one logged before
 * the photo was taken, so a backfilled photo isn't held to a later Fill-Up.
 */
export function scanContextFor({
  vehicle,
  vehicles,
  fillUps,
  benchmarkPrice,
  dashboardLayouts,
  atMs,
}: {
  /** The Vehicle the form is on. */
  vehicle: Vehicle;
  /** Every Vehicle in the Garage. */
  vehicles: readonly Vehicle[];
  fillUps: readonly FillUp[];
  /** The selected Fuel Variant's Local Benchmark Price, comparable with the pump's. */
  benchmarkPrice: number | null;
  dashboardLayouts: Readonly<Record<string, DashboardLayout>>;
  atMs: number;
}): ScanContext {
  const lastOdometer = (vehicleId: string) =>
    lastFillUpBy(fillUps, vehicleId, atMs)?.odometer ?? null;
  return {
    benchmarkPrice,
    lastOdometer: lastOdometer(vehicle.id),
    gauge: vehicle.gauge ?? null,
    layout: dashboardLayouts[vehicle.id] ?? null,
    vehicleId: vehicle.id,
    vehicles: vehicles.map((v) => ({
      id: v.id,
      lastOdometer: lastOdometer(v.id),
      distanceUnit: v.distanceUnit,
      gauge: v.gauge ?? null,
      layout: dashboardLayouts[v.id] ?? null,
    })),
  };
}

/** Whether a Scan put this value in the form, and the rider hasn't changed it since. */
function stillAsScanned(form: Pick<FillUpForm, "scanTags">, field: ScanTagged): boolean {
  const tag = form.scanTags[field];
  return tag === "scanned" || tag === "check";
}

function gaugeLabel(reading: GaugeReading, gauge: Gauge | null | undefined): string {
  if (reading === "reserve") return "Reserve";
  if (reading === 0) return "Empty";
  return (
    gaugeRowMarks(gauge)?.find((mark) => mark.reading === reading)?.accessibilityLabel ??
    String(reading)
  );
}

/**
 * The values each photo slot shows beside its thumbnail: what the Scan read
 * off that photo and the rider hasn't changed since, or "Nothing read".
 */
export function scanSlotValues(
  form: Pick<FillUpForm, "photos" | "scanTags" | "inputs" | "gaugeReading">,
  vehicle: Vehicle
): Partial<Record<ScanPhotoKind, string>> {
  const values: Record<ScanPhotoKind, () => string[]> = {
    dashboard: () => {
      const odometer = parsePositive(form.inputs.odometer);
      return [
        ...(stillAsScanned(form, "odometer")
          ? [odometer === null ? form.inputs.odometer : formatOdometer(odometer, vehicle)]
          : []),
        ...(stillAsScanned(form, "gauge") && form.gaugeReading !== null
          ? [gaugeLabel(form.gaugeReading, vehicle.gauge)]
          : []),
      ];
    },
    pump: () => {
      const cost = parsePositive(form.inputs.cost);
      return [
        ...(stillAsScanned(form, "fuel") ? [`${form.inputs.fuel} ${vehicle.volumeUnit}`] : []),
        ...(stillAsScanned(form, "cost")
          ? [cost === null ? form.inputs.cost : formatCurrency(cost, vehicle.currency)]
          : []),
      ];
    },
  };
  const shown: Partial<Record<ScanPhotoKind, string>> = {};
  for (const slot of SCAN_PHOTO_KINDS) {
    if (!form.photos[slot]) continue;
    const read = values[slot]();
    shown[slot] = read.length > 0 ? read.join(" · ") : "Nothing read";
  }
  return shown;
}

/** The first Scan slot without a photo, in the order they are taken; null when both have one. */
export function nextEmptySlot(photos: Partial<Record<ScanPhotoKind, string>>): ScanPhotoKind | null {
  return SCAN_PHOTO_KINDS.find((slot) => !photos[slot]) ?? null;
}

/** A past Fill-Up's amounts as the form's input text, for editing. */
export function inputsOfFillUp(fillUp: FillUp): FillUpInputs {
  return {
    fuel: String(fillUp.fuelAmount),
    cost: String(fillUp.totalCost),
    odometer: String(fillUp.odometer),
  };
}

/** Interval order: by odometer, then by when each was logged. */
function isBefore(a: FillUp, b: FillUp): boolean {
  return a.odometer !== b.odometer ? a.odometer < b.odometer : a.loggedAt < b.loggedAt;
}

/**
 * The Fill-Up just before this one for its Vehicle, in Interval order: what an
 * edited Fill-Up's Interval readout measures from. Null for the first one.
 */
export function fillUpBefore(fillUp: FillUp, fillUps: readonly FillUp[]): FillUp | null {
  let previous: FillUp | null = null;
  for (const f of fillUps) {
    if (f.vehicleId !== fillUp.vehicleId || f.id === fillUp.id || f.deletedAt) continue;
    if (isBefore(f, fillUp) && (!previous || isBefore(previous, f))) previous = f;
  }
  return previous;
}

/**
 * What the Tank full toggle shows before the rider touches it: the shared Full
 * Fill guess from the typed amounts. Until both amounts are valid it shows
 * partial, so a lone round cost never flashes "full" while typing.
 */
export function prefillFullFill(inputs: Pick<FillUpInputs, "fuel" | "cost">): FullFill {
  const fuelAmount = parsePositive(inputs.fuel);
  const totalCost = parsePositive(inputs.cost);
  if (fuelAmount === null || totalCost === null) return "partial";
  return guessFullFill({ fuelAmount, totalCost });
}

export interface GaugeRowMark {
  /** The Gauge Reading this mark records: marks showing before fuelling. */
  reading: number;
  accessibilityLabel: string;
}

/**
 * The gauge row's tappable marks, one per bar (eighths for a needle), lowest
 * first. Null when the Vehicle has no gauge set: the row is hidden. Reserve is
 * a separate chip.
 */
export function gaugeRowMarks(gauge: Gauge | null | undefined): GaugeRowMark[] | null {
  if (!gauge) return null;
  const count = gaugeMarkCount(gauge);
  return Array.from({ length: count }, (_, i) => ({
    reading: i + 1,
    accessibilityLabel:
      gauge.type === "bars" ? `${i + 1} of ${count} bars` : `${i + 1}/${count} tank`,
  }));
}

/** Signed % difference of the Pump Unit Price vs the benchmark, rounded to 0.1. */
function benchmarkDeltaPct(unitPrice: number, benchmarkPrice: number): number {
  return Math.round(((unitPrice - benchmarkPrice) / benchmarkPrice) * 1000) / 10;
}

function describeDelta(deltaPct: number): { deltaLabel: string; tone: BenchmarkTone } {
  if (deltaPct === 0) return { deltaLabel: "At benchmark", tone: "par" };
  return deltaPct < 0
    ? { deltaLabel: `${Math.abs(deltaPct).toFixed(1)}% below`, tone: "savings" }
    : { deltaLabel: `${deltaPct.toFixed(1)}% above`, tone: "premium" };
}

function describeInterval(
  vehicle: Vehicle,
  odometer: number | null,
  previousFillUp: FillUp | null
): LiveReadout["interval"] {
  if (!previousFillUp) return { value: PLACEHOLDER, note: "Baseline Fill-Up" };
  if (odometer !== null && odometer > previousFillUp.odometer) {
    return {
      value: `+${formatOdometer(odometer - previousFillUp.odometer, vehicle)}`,
      note: null,
    };
  }
  return {
    value: PLACEHOLDER,
    note: `Last odometer ${formatOdometer(previousFillUp.odometer, vehicle)}`,
  };
}

export function buildLiveReadout(input: LiveReadoutInput): LiveReadout {
  const { vehicle } = input;
  const fuel = parsePositive(input.fuel);
  const cost = parsePositive(input.cost);
  const unitPrice =
    fuel !== null && cost !== null ? pumpUnitPrice(cost, fuel) : null;

  let benchmark: LiveReadout["benchmark"] = null;
  const { quote } = input;
  const displayPrice = quote ? benchmarkPriceFor(vehicle.volumeUnit, quote) : 0;
  if (quote && displayPrice > 0) {
    const priceLabel = formatUnitPrice(displayPrice, quote.currency, vehicle.volumeUnit);
    const comparable = comparableBenchmarkPrice(vehicle, quote);
    benchmark =
      unitPrice !== null && comparable !== null
        ? { priceLabel, ...describeDelta(benchmarkDeltaPct(unitPrice, comparable)) }
        : { priceLabel, deltaLabel: null, tone: "neutral" };
  }

  return {
    benchmark,
    interval: describeInterval(vehicle, parsePositive(input.odometer), input.previousFillUp),
    pumpUnitPrice: {
      value:
        unitPrice !== null ? formatCurrency(unitPrice, vehicle.currency) : PLACEHOLDER,
      unit: `/${vehicle.volumeUnit}`,
    },
  };
}

/** How a Fill-Up moved the Economy Range. */
export type RangeMovement =
  | "first"
  | "narrowed"
  | "widened"
  | "moved"
  | "unchanged"
  | "lost"
  | "none";

export interface PeakEndVerdict {
  /** e.g. "40.0 L • ₹3,800.00 • ₹95.00/L" */
  summary: string;
  /** The Economy Range after this Fill-Up, and how this fill moved it. */
  range: {
    movement: RangeMovement;
    /** "30–50" (wide), "47" (narrow) or "--" (no range). */
    value: string;
    unit: string;
    /** "± 0.2" when narrow. */
    spread: string | null;
    /** e.g. "Narrowed to 47 km/L ± 0.2". */
    headline: string;
    /** What it was before, and whether the tank is now known to be full. */
    caption: string;
  };
  benchmark: {
    tone: Exclude<BenchmarkTone, "neutral">;
    headline: string;
    caption: string;
  } | null;
}

/**
 * The Peak-End confirmation verdict for a freshly sealed Fill-Up: how it
 * moved the Economy Range (never a per-fill economy), and the money saved
 * (or premium paid) against the Local Benchmark Price captured at the pump.
 * `before` and `after` are the Vehicle's estimates without and with the
 * Fill-Up; null when not known.
 */
export function buildPeakEndVerdict({
  vehicle,
  fillUp,
  previousFillUp,
  before,
  after,
}: {
  vehicle: Vehicle;
  fillUp: FillUp;
  previousFillUp: FillUp | null;
  before: FuelEstimate | null;
  after: FuelEstimate | null;
}): PeakEndVerdict {
  const unitPrice = pumpUnitPrice(fillUp.totalCost, fillUp.fuelAmount);
  const summary = [
    `${fillUp.fuelAmount.toFixed(1)} ${vehicle.volumeUnit}`,
    formatCurrency(fillUp.totalCost, vehicle.currency),
    unitPrice !== null
      ? formatUnitPrice(unitPrice, vehicle.currency, vehicle.volumeUnit)
      : PLACEHOLDER,
  ].join(" • ");

  return {
    summary,
    range: describeRangeMove(vehicle, fillUp, previousFillUp, before, after),
    benchmark: describeBenchmarkVerdict(vehicle, fillUp, unitPrice),
  };
}

const MOVE_VERBS = { narrowed: "Narrowed", widened: "Widened", moved: "Moved" } as const;

function describeRangeMove(
  vehicle: Vehicle,
  fillUp: FillUp,
  previousFillUp: FillUp | null,
  before: FuelEstimate | null,
  after: FuelEstimate | null
): PeakEndVerdict["range"] {
  const unit = formatEconomyUnit(vehicle.distanceUnit, vehicle.volumeUnit);
  /** "30–50 km/L" or "47 km/L ± 0.2". */
  const phrase = (estimate: FuelEstimate) => {
    const label = economyRangeLabel(estimate, null);
    return label.spread ? `${label.value} ${unit} ${label.spread}` : `${label.value} ${unit}`;
  };
  // A Conflict on this Fill-Up means something logged is wrong, so its Full
  // Fill can't be trusted either; the caption says which cause is likely.
  const conflict = conflictOn(after, fillUp.id);
  const fullFillKnown = after
    ? after.fullFills.some((f) => f.fillUpId === fillUp.id && f.used)
    : fillUp.fullFill === "full";
  const withFullFill = (...sentences: string[]) =>
    [
      ...sentences,
      ...(conflict
        ? [conflictVerdictSentence(conflict)]
        : fullFillKnown
          ? ["The tank is now known to be full."]
          : []),
    ].join(" ");

  // Core leaves the range null exactly at stage none.
  const was = before?.economyRange ?? null;
  const now = after?.economyRange ?? null;
  if (!now || !after) {
    const lost = was !== null && before !== null;
    return {
      movement: lost ? "lost" : "none",
      value: PLACEHOLDER,
      unit,
      spread: null,
      headline: lost ? "No Economy Range for now" : "No Economy Range yet",
      // A history that no longer fits says nothing sure about this fill.
      caption: lost
        ? `Was ${phrase(before)} before this Fill-Up.`
        : withFullFill(
            previousFillUp
              ? "Still learning from your Fill-Ups."
              : "Baseline set. The Economy Range starts learning from your next Fill-Up."
          ),
    };
  }

  const label = economyRangeLabel(after, null);
  const shown = { value: label.value, unit, spread: label.spread };
  const nowPhrase = phrase(after);
  if (!was || !before) {
    return {
      movement: "first",
      ...shown,
      headline: `First Economy Range: ${nowPhrase}`,
      caption: withFullFill("It narrows as Full Fills and Gauge Readings add up."),
    };
  }
  const wasPhrase = phrase(before);
  if (wasPhrase === nowPhrase) {
    return {
      movement: "unchanged",
      ...shown,
      headline: `No change: still ${nowPhrase}`,
      caption: withFullFill("This Fill-Up fits the range as it was."),
    };
  }
  const nowWidth = now.high - now.low;
  const wasWidth = was.high - was.low;
  const movement: keyof typeof MOVE_VERBS =
    nowWidth < wasWidth ? "narrowed" : nowWidth > wasWidth ? "widened" : "moved";
  return {
    movement,
    ...shown,
    headline: `${MOVE_VERBS[movement]} to ${nowPhrase}`,
    caption: withFullFill(`Was ${wasPhrase} before this Fill-Up.`),
  };
}

function describeBenchmarkVerdict(
  vehicle: Vehicle,
  fillUp: FillUp,
  unitPrice: number | null
): PeakEndVerdict["benchmark"] {
  const benchmarkPrice = fillUp.localBenchmarkPrice;
  if (unitPrice === null || !benchmarkPrice || benchmarkPrice <= 0) return null;

  const deltaPct = benchmarkDeltaPct(unitPrice, benchmarkPrice);
  if (deltaPct === 0) {
    return {
      tone: "par",
      headline: "Right on the money",
      caption: "At the Local Benchmark Price",
    };
  }
  const amount = formatCurrency(
    Math.abs(benchmarkPrice - unitPrice) * fillUp.fuelAmount,
    vehicle.currency
  );
  const { deltaLabel, tone } = describeDelta(deltaPct);
  return tone === "savings"
    ? { tone, headline: `${amount} saved`, caption: `${deltaLabel} the Local Benchmark Price` }
    : { tone: "premium", headline: `${amount} premium`, caption: `${deltaLabel} the Local Benchmark Price` };
}
