/**
 * What the prices section says for a Rate Sheet, in the app's own words. The
 * build renders it into the page and the browser renders it again from the
 * published sheet (refresh-prices.ts), so the two always read alike. Every
 * price is the one the app would use: core works it out.
 */
import {
  resolveLocalFuelPriceQuote,
  type FuelVariantId,
  type QuoteRateKind,
  type RateSheet,
} from "@octane/core";

/** The Fuel Variants a Rate Sheet prices directly, as the table's columns. */
export const PRICED_FUELS = [
  { variant: "petrol_normal", label: "Petrol", unit: "per litre", tone: "var(--variant-petrol)" },
  { variant: "diesel_normal", label: "Diesel", unit: "per litre", tone: "var(--variant-diesel)" },
  { variant: "cng", label: "CNG", unit: "per kg", tone: "var(--variant-cng)" },
] as const satisfies readonly { variant: FuelVariantId; label: string; unit: string; tone: string }[];

/** How the app labels each kind of rate (RATE_KIND_LABELS in its insights-view-model.ts). */
const RATE_KIND_LABELS: Record<QuoteRateKind, string> = {
  published: "PPAC",
  derived: "Estimated",
  estimated: "Estimated",
  manual: "Checked by hand",
};

/** The app's fallback for anyone outside the Benchmark Cities. */
export const INDIA_AVERAGE = "India (Avg)";

export interface BoardPrice {
  /** Names the price on the page, e.g. "Delhi petrol_normal". */
  id: string;
  /** "₹102.12" */
  price: string;
  /** "PPAC", "Estimated" or "Checked by hand". */
  label: string;
}

export interface BoardRow {
  /** A Benchmark City, or "India (Avg)". */
  place: string;
  prices: BoardPrice[];
}

export interface PriceBoard {
  /** The Benchmark Cities in the sheet's order, then India (Avg). */
  rows: BoardRow[];
  /** When the sheet was last checked; stale once that is over a week ago. */
  checked: { tone: "fresh" | "stale"; text: string };
}

function rowFor(sheet: RateSheet, place: string, regionLabel: string | null): BoardRow {
  return {
    place,
    prices: PRICED_FUELS.map(({ variant }) => {
      const quote = resolveLocalFuelPriceQuote({ variant, rateSheet: sheet, regionLabel, volumeUnit: "L" });
      return {
        id: `${place} ${variant}`,
        price: `\u20b9${quote.pricePerLiter.toFixed(2)}`,
        label: RATE_KIND_LABELS[quote.rateKind],
      };
    }),
  };
}

const INDIAN_DAY = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
});

/**
 * "19 Dec 2026", as the day falls in India. The app leaves the year out while
 * it is the current one; a built page can outlive its year, so it says it.
 */
function indianDay(iso: string): string {
  const parts = INDIAN_DAY.formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("day")} ${part("month")} ${part("year")}`;
}

/** The app warns about a sheet checked longer ago than this (RATE_SHEET_STALE_AFTER_MS). */
const STALE_AFTER_MS = 7 * 86_400_000;

function checkedLine(sheet: RateSheet, now: Date): PriceBoard["checked"] {
  const day = indianDay(sheet.checkedAt);
  return now.getTime() - Date.parse(sheet.checkedAt) > STALE_AFTER_MS
    ? { tone: "stale", text: `Prices last checked ${day}, may be out of date` }
    : { tone: "fresh", text: `Prices checked ${day}` };
}

export function priceBoard(sheet: RateSheet, now: Date): PriceBoard {
  return {
    rows: [...sheet.cities.map(({ city }) => rowFor(sheet, city, city)), rowFor(sheet, INDIA_AVERAGE, null)],
    checked: checkedLine(sheet, now),
  };
}
