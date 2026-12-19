import bundledRateSheetJson from "./rate-sheet-v1.json" with { type: "json" };

/**
 * The Rate Sheet: normal petrol, normal diesel and CNG prices for every
 * Benchmark City, published to GitHub Pages by a daily workflow (ADR 0003).
 * The JSON is the contract between that workflow and the app; a breaking
 * change ships under a new schema version and file name.
 */
export const RATE_SHEET_SCHEMA_VERSION = 1;

/** Where a Rate Sheet price came from (see GLOSSARY.md). */
export type RateKind = "published" | "derived" | "manual";

export const RATE_KINDS: readonly RateKind[] = ["published", "derived", "manual"];

export interface RateSheetRate {
  /** INR per litre for petrol and diesel, INR per kg for CNG. */
  value: number;
  kind: RateKind;
  /** The day this price was last set (YYYY-MM-DD). */
  setOn: string;
}

export interface RateSheetCity {
  city: string;
  state: string;
  petrol: RateSheetRate;
  diesel: RateSheetRate;
  cng: RateSheetRate;
}

export interface RateSheet {
  schemaVersion: typeof RATE_SHEET_SCHEMA_VERSION;
  /** When the sheet was last checked against PPAC (ISO date-time). */
  checkedAt: string;
  /** The last PPAC posting date seen (YYYY-MM-DD). */
  lastPostingDate: string;
  /** Source credit, shown in the app. */
  source: string;
  /** One entry per Benchmark City, in display order. */
  cities: RateSheetCity[];
}

export type RateSheetCheckResult =
  | { ok: true; sheet: RateSheet }
  | { ok: false; reason: string };

/** The fuels each Benchmark City prices, in the sheet's field names. */
export const RATE_SHEET_FUELS = ["petrol", "diesel", "cng"] as const;
export type RateSheetFuel = (typeof RATE_SHEET_FUELS)[number];

/** Any price outside this band (INR per litre or kg) is a broken sheet. */
const PLAUSIBLE_PRICE = { min: 30, max: 300 } as const;

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDateOnly(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_ONLY.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  // Rejects impossible days like 2026-02-30, which Date rolls over.
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

function isDateTime(value: unknown): value is string {
  return typeof value === "string" && !DATE_ONLY.test(value) && !Number.isNaN(Date.parse(value));
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

class RateSheetRejection extends Error {}

function reject(reason: string): never {
  throw new RateSheetRejection(reason);
}

function checkRate(input: unknown, where: string): RateSheetRate {
  if (!isRecord(input)) reject(`${where} is missing`);
  const { value, kind, setOn } = input;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    reject(`${where}.value is missing or not a number`);
  }
  if (value <= 0) reject(`${where}.value must be positive`);
  if (value < PLAUSIBLE_PRICE.min || value > PLAUSIBLE_PRICE.max) {
    reject(`${where}.value ${value} is implausible`);
  }
  if (typeof kind !== "string") reject(`${where}.kind is missing`);
  if (!(RATE_KINDS as readonly string[]).includes(kind)) {
    reject(`${where}.kind "${kind}" is unknown`);
  }
  if (!isDateOnly(setOn)) reject(`${where}.setOn is missing or not a YYYY-MM-DD date`);
  return { value, kind: kind as RateKind, setOn };
}

function checkCity(input: unknown, index: number): RateSheetCity {
  const where = `cities[${index}]`;
  if (!isRecord(input)) reject(`${where} is not an object`);
  if (!isNonEmptyString(input.city)) reject(`${where}.city is missing`);
  if (!isNonEmptyString(input.state)) reject(`${where}.state is missing`);
  const label = `${input.city}`;
  return {
    city: input.city,
    state: input.state,
    petrol: checkRate(input.petrol, `${label}.petrol`),
    diesel: checkRate(input.diesel, `${label}.diesel`),
    cng: checkRate(input.cng, `${label}.cng`),
  };
}

function checkSheet(input: unknown, requiredCities: readonly string[]): RateSheet {
  if (!isRecord(input)) reject("not a JSON object");
  if (input.schemaVersion !== RATE_SHEET_SCHEMA_VERSION) {
    reject(`unknown schema version ${JSON.stringify(input.schemaVersion)}`);
  }
  if (!isDateTime(input.checkedAt)) reject("checkedAt is missing or not a date-time");
  if (!isDateOnly(input.lastPostingDate)) {
    reject("lastPostingDate is missing or not a YYYY-MM-DD date");
  }
  if (!isNonEmptyString(input.source)) reject("source is missing");
  if (!Array.isArray(input.cities) || input.cities.length === 0) {
    reject("cities are missing");
  }
  const cities = input.cities.map(checkCity);
  const names = new Set<string>();
  for (const { city } of cities) {
    if (names.has(city)) reject(`${city} is listed twice`);
    names.add(city);
  }
  const missing = requiredCities.filter((city) => !names.has(city));
  if (missing.length > 0) reject(`missing cities: ${missing.join(", ")}`);
  return {
    schemaVersion: RATE_SHEET_SCHEMA_VERSION,
    checkedAt: input.checkedAt,
    lastPostingDate: input.lastPostingDate,
    source: input.source,
    cities,
  };
}

/**
 * Every Benchmark City the app ships with. A Rate Sheet must price all of
 * them, so a download can never drop a city a user has picked.
 */
const BUNDLED_CITY_NAMES: readonly string[] = (
  (bundledRateSheetJson as { cities?: { city?: unknown }[] }).cities ?? []
).flatMap((c) => (typeof c.city === "string" ? [c.city] : []));

/**
 * Turns untrusted JSON (a download, a stored copy) into a valid Rate Sheet, or
 * says why it was rejected. Never throws.
 */
export function checkRateSheet(input: unknown): RateSheetCheckResult {
  try {
    return { ok: true, sheet: checkSheet(input, BUNDLED_CITY_NAMES) };
  } catch (error) {
    if (error instanceof RateSheetRejection) return { ok: false, reason: error.message };
    throw error;
  }
}

function loadBundledRateSheet(): RateSheet {
  const result = checkRateSheet(bundledRateSheetJson);
  if (!result.ok) throw new Error(`The Bundled Rate Sheet is invalid: ${result.reason}`);
  return result.sheet;
}

/** The Rate Sheet built into this release, used until a newer one is downloaded. */
export const BUNDLED_RATE_SHEET: RateSheet = loadBundledRateSheet();

/**
 * The Rate Sheet to price from: the stored (downloaded) one or the bundled
 * one, whichever was checked later. The bundled one wins a tie and when
 * nothing is stored.
 */
export function chooseRateSheet(stored: RateSheet | null, bundled: RateSheet): RateSheet {
  if (!stored) return bundled;
  return Date.parse(stored.checkedAt) > Date.parse(bundled.checkedAt) ? stored : bundled;
}

/**
 * The Benchmark City whose prices price a region label: a city named in the
 * label wins over a state match, so "Pune, Maharashtra" resolves to Pune, not
 * Mumbai; a state-only label falls back to that state's first listed city.
 */
export function matchBenchmarkCity(
  sheet: RateSheet,
  regionLabel?: string | null
): RateSheetCity | null {
  if (!regionLabel) return null;
  const lower = regionLabel.toLowerCase();
  const byName = (name: string) => sheet.cities.find((c) => c.city === name) ?? null;
  if (lower.includes("bangalore")) return byName("Bengaluru");
  if (lower.includes("delhi")) return byName("Delhi");
  if (lower.includes("gurgaon") || lower.includes("gurugram")) return byName("Gurugram");
  return (
    sheet.cities.find((c) => lower.includes(c.city.toLowerCase())) ??
    sheet.cities.find((c) => lower.includes(c.state.toLowerCase())) ??
    null
  );
}

/**
 * "India (Avg)": the mean of the Benchmark Cities for one fuel, worked out
 * here rather than stored, so it can't drift from them. Dated to the newest
 * price it averages.
 */
export function indiaAverageRate(
  sheet: RateSheet,
  fuel: RateSheetFuel
): { value: number; setOn: string } {
  const rates = sheet.cities.map((c) => c[fuel]);
  const total = rates.reduce((sum, r) => sum + r.value, 0);
  const setOn = rates.reduce((latest, r) => (r.setOn > latest ? r.setOn : latest), "");
  return { value: Number((total / rates.length).toFixed(2)), setOn };
}
