import {
  checkRateSheet,
  RATE_SHEET_FUELS,
  type RateSheet,
  type RateSheetFuel,
  type RateSheetRate,
} from "./rate-sheet.ts";

/**
 * The daily Rate Sheet update (ADR 0003): PPAC's "RSP of Petrol and Diesel in
 * Metro Cities" PDF, as `pdftotext -layout` text, turns the previous Rate Sheet
 * into the next one. Pure: the workflow does the downloading and writing.
 *
 * Only the top row (the posting date's) is read. The PDF holds every day since
 * 2017, and its older rows split across lines and swap columns, so anything
 * that doesn't look exactly like the expected top row fails closed.
 */

/** The four cities PPAC prices, in the PDF's column order. */
export const PPAC_METROS = ["Delhi", "Mumbai", "Chennai", "Kolkata"] as const;
export type PpacMetro = (typeof PPAC_METROS)[number];

/** Petrol and diesel prices (INR per litre) for one PPAC posting date. */
export interface PpacMetroRow {
  /** The posting date (YYYY-MM-DD). */
  postingDate: string;
  petrol: Record<PpacMetro, number>;
  diesel: Record<PpacMetro, number>;
}

export type PpacFailure =
  /** The text has no recognisable top row, or the row doesn't parse. */
  | "no-top-row"
  /** A metro price is outside ₹60–200/L. */
  | "out-of-range"
  /** A metro price moved more than ₹10/L from the previous sheet. */
  | "jump"
  /** The posting date is earlier than the last one seen. */
  | "earlier-posting-date"
  /** The new sheet failed `checkRateSheet`. */
  | "invalid-sheet";

export type PpacTopRowResult =
  | { ok: true; row: PpacMetroRow }
  | { ok: false; failure: "no-top-row"; reason: string };

interface UpdateFlags {
  /** PPAC posted new prices: metros, and the cities derived from Delhi, moved. */
  revised: boolean;
  /** Some Manual Rate (in the new sheet, or the previous one on failure) was set more than 60 days ago. */
  manualRateOverdue: boolean;
}

export type RateSheetUpdate =
  | ({ result: "revision"; sheet: RateSheet } & UpdateFlags)
  | ({ result: "no-price-change"; sheet: RateSheet } & UpdateFlags)
  | ({ result: "fail-closed"; failure: PpacFailure; reason: string } & UpdateFlags);

/** A metro price outside this band (INR per litre) means the PDF was misread. */
export const PPAC_PLAUSIBLE_PRICE = { min: 60, max: 200 } as const;
/** The largest move (INR per litre) one update accepts for any metro price. */
export const PPAC_MAX_JUMP = 10;
/** A Manual Rate set longer ago than this many days asks for a hand check. */
export const MANUAL_RATE_MAX_AGE_DAYS = 60;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const PPAC_DATE = /^(\d{1,2})-([A-Z][a-z]{2})-(\d{2})$/;
const PRICE = /^\d{1,3}\.\d{2}$/;
const DAY_MS = 86_400_000;

/** "10-Dec-26" → "2026-12-10", or null for anything else. */
function parsePpacDate(token: string): string | null {
  const match = PPAC_DATE.exec(token);
  if (!match) return null;
  const [, day, month, year] = match;
  const monthIndex = MONTHS.indexOf(month!);
  if (monthIndex < 0) return null;
  const iso = `20${year}-${String(monthIndex + 1).padStart(2, "0")}-${day!.padStart(2, "0")}`;
  const time = Date.parse(`${iso}T00:00:00Z`);
  // Rejects impossible days like 31-Jun-26, which Date rolls over.
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== iso) return null;
  return iso;
}

function noTopRow(reason: string): PpacTopRowResult {
  return { ok: false, failure: "no-top-row", reason };
}

function byMetro(values: number[]): Record<PpacMetro, number> {
  return Object.fromEntries(PPAC_METROS.map((city, i) => [city, values[i]!])) as Record<
    PpacMetro,
    number
  >;
}

/**
 * Reads the top row of PPAC's metro price table from `pdftotext -layout`
 * text. Only the first page is read: "Table Posted: <date>", the petrol and
 * diesel headings, the metro column headings, then the first line that holds a
 * price, which must be exactly `<posting date> 4 petrol prices [date] 4 diesel
 * prices`. Never throws.
 */
export function readPpacMetroTopRow(text: string): PpacTopRowResult {
  const firstPage = text.replace(/\r\n?/g, "\n").split("\f")[0] ?? "";
  const lines = firstPage.split("\n");

  const postedAt = lines.findIndex((line) => /Table Posted:/.test(line));
  if (postedAt < 0) return noTopRow('no "Table Posted" line on the first page');
  const postedToken = /Table Posted:\s*(\S+)/.exec(lines[postedAt]!)?.[1] ?? "";
  const postingDate = parsePpacDate(postedToken);
  if (!postingDate) return noTopRow(`"Table Posted: ${postedToken}" is not a DD-Mon-YY date`);

  const rowAt = lines.findIndex((line, i) => i > postedAt && /\d\.\d\d\b/.test(line));
  if (rowAt < 0) return noTopRow("no price row after the Table Posted line");

  const heading = lines.slice(postedAt, rowAt).join("\n");
  if (!/Retail Selling Price of Petrol.*Retail Selling Price of Diesel/.test(heading)) {
    return noTopRow("the petrol and diesel headings are missing or out of order");
  }
  const metroColumns = PPAC_METROS.join("\\s+");
  if (!new RegExp(`${metroColumns}\\s+${metroColumns}`).test(heading)) {
    return noTopRow("the metro column headings are missing or out of order");
  }

  const row = lines[rowAt]!;
  const tokens = row.trim().split(/\s+/);
  const rowDate = parsePpacDate(tokens[0] ?? "");
  if (rowDate !== postingDate) {
    return noTopRow(`the top row doesn't start with the posting date ${postedToken}: "${row.trim()}"`);
  }
  // The diesel half may repeat the date; any other date means the halves are
  // from different days, as in the older rows.
  const rest = tokens.slice(1);
  if (rest.length === 9) {
    const dieselDate = rest.splice(4, 1)[0]!;
    if (parsePpacDate(dieselDate) !== postingDate) {
      return noTopRow(`the top row's diesel date ${dieselDate} isn't the posting date ${postedToken}`);
    }
  }
  if (rest.length !== 8 || !rest.every((t) => PRICE.test(t))) {
    return noTopRow(`the top row doesn't hold 8 prices: "${row.trim()}"`);
  }
  const prices = rest.map(Number);
  return {
    ok: true,
    row: { postingDate, petrol: byMetro(prices.slice(0, 4)), diesel: byMetro(prices.slice(4)) },
  };
}

/** Adds rupee amounts in whole paise, so 101.1 + 2.61 is 103.71, not 103.71000000000001. */
function addRupees(a: number, b: number): number {
  return (Math.round(a * 100) + Math.round(b * 100)) / 100;
}

/** A Manual Rate that is due a hand check. */
export interface OverdueManualRate {
  city: string;
  fuel: RateSheetFuel;
  rate: RateSheetRate;
}

/** Every Manual Rate whose setOn is more than 60 whole days before now's (UTC) date, in sheet order. */
export function overdueManualRates(sheet: RateSheet, now: Date): OverdueManualRate[] {
  const today = Date.parse(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
  return sheet.cities.flatMap((c) =>
    RATE_SHEET_FUELS.flatMap((fuel) => {
      const rate = c[fuel];
      const overdue =
        rate.kind === "manual" &&
        (today - Date.parse(`${rate.setOn}T00:00:00Z`)) / DAY_MS > MANUAL_RATE_MAX_AGE_DAYS;
      return overdue ? [{ city: c.city, fuel, rate }] : [];
    })
  );
}

function isManualRateOverdue(sheet: RateSheet, now: Date): boolean {
  return overdueManualRates(sheet, now).length > 0;
}

/** A rate that took `value` and `kind`; its setOn moves only if one of them changed. */
function setRate(previous: RateSheetRate, value: number, kind: RateSheetRate["kind"], on: string) {
  const unchanged = previous.value === value && previous.kind === kind;
  return { value, kind, setOn: unchanged ? previous.setOn : on };
}

/**
 * Turns the previous Rate Sheet and PPAC's metro price text into the next
 * Rate Sheet. Fails closed (no sheet) when the top row is missing or doesn't
 * parse, a metro price is outside ₹60–200/L or moved more than ₹10/L, or the
 * posting date is earlier than the last one seen.
 *
 * - Same posting date, or no metro price changed: "no-price-change". Only
 *   `checkedAt` (and `lastPostingDate`, for a later posting) move.
 * - A metro price changed: "revision". The metros take PPAC's prices as
 *   Published Rates; every other city's petrol and diesel move by Delhi's
 *   change and become Derived Rates; CNG is never touched.
 *
 * `previous` is not modified.
 */
export function updateRateSheet(previous: RateSheet, ppacText: string, now: Date): RateSheetUpdate {
  const failClosed = (failure: PpacFailure, reason: string): RateSheetUpdate => ({
    result: "fail-closed",
    failure,
    reason,
    revised: false,
    manualRateOverdue: isManualRateOverdue(previous, now),
  });

  if (Number.isNaN(now.getTime())) throw new RangeError("updateRateSheet: now is not a valid time");

  const top = readPpacMetroTopRow(ppacText);
  if (!top.ok) return failClosed(top.failure, top.reason);
  const { row } = top;

  for (const fuel of ["petrol", "diesel"] as const) {
    for (const city of PPAC_METROS) {
      const value = row[fuel][city];
      if (value < PPAC_PLAUSIBLE_PRICE.min || value > PPAC_PLAUSIBLE_PRICE.max) {
        return failClosed("out-of-range", `${city} ${fuel} ₹${value} is outside ₹60–200/L`);
      }
      const before = previous.cities.find((c) => c.city === city)?.[fuel].value;
      if (before === undefined) {
        return failClosed("invalid-sheet", `the previous sheet has no ${city}`);
      }
      if (Math.abs(addRupees(value, -before)) > PPAC_MAX_JUMP) {
        return failClosed("jump", `${city} ${fuel} moved from ₹${before} to ₹${value}, more than ₹10/L`);
      }
    }
  }

  if (row.postingDate < previous.lastPostingDate) {
    return failClosed(
      "earlier-posting-date",
      `posting date ${row.postingDate} is earlier than the last one seen, ${previous.lastPostingDate}`
    );
  }

  const metroOf = (city: string) => PPAC_METROS.find((m) => m === city);
  const priceChanged = PPAC_METROS.some((city) => {
    const before = previous.cities.find((c) => c.city === city)!;
    return before.petrol.value !== row.petrol[city] || before.diesel.value !== row.diesel[city];
  });
  const revised = row.postingDate > previous.lastPostingDate && priceChanged;

  const base = { ...previous, checkedAt: now.toISOString() };
  let next: RateSheet;
  if (!revised) {
    next = {
      ...base,
      lastPostingDate: row.postingDate,
      cities: previous.cities.map((c) => ({ ...c })),
    };
  } else {
    const delhi = previous.cities.find((c) => c.city === "Delhi")!;
    const delhiChange = {
      petrol: addRupees(row.petrol.Delhi, -delhi.petrol.value),
      diesel: addRupees(row.diesel.Delhi, -delhi.diesel.value),
    };
    const on = row.postingDate;
    next = {
      ...base,
      lastPostingDate: row.postingDate,
      cities: previous.cities.map((c) => {
        const metro = metroOf(c.city);
        if (metro) {
          return {
            ...c,
            petrol: setRate(c.petrol, row.petrol[metro], "published", on),
            diesel: setRate(c.diesel, row.diesel[metro], "published", on),
          };
        }
        return {
          ...c,
          petrol: setRate(c.petrol, addRupees(c.petrol.value, delhiChange.petrol), "derived", on),
          diesel: setRate(c.diesel, addRupees(c.diesel.value, delhiChange.diesel), "derived", on),
        };
      }),
    };
  }

  const checked = checkRateSheet(next);
  if (!checked.ok) return failClosed("invalid-sheet", `the new sheet is invalid: ${checked.reason}`);

  const flags = { revised, manualRateOverdue: isManualRateOverdue(checked.sheet, now) };
  return revised
    ? { result: "revision", sheet: checked.sheet, ...flags }
    : { result: "no-price-change", sheet: checked.sheet, ...flags };
}
