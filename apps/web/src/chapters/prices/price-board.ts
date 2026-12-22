/**
 * What the prices section says for a Rate Sheet, in the app's own words. The
 * build renders it into the page and the browser renders it again from the
 * published sheet (refresh-prices.ts), so the two always read alike.
 */
import { indiaAverageRate, type QuoteRateKind, type RateSheet, type RateSheetFuel } from "@octane/core";

/** The fuels a Rate Sheet prices, as the table's columns. */
export const PRICED_FUELS = [
  { fuel: "petrol", label: "Petrol", unit: "per litre", tone: "var(--variant-petrol)" },
  { fuel: "diesel", label: "Diesel", unit: "per litre", tone: "var(--variant-diesel)" },
  { fuel: "cng", label: "CNG", unit: "per kg", tone: "var(--variant-cng)" },
] as const satisfies readonly { fuel: RateSheetFuel; label: string; unit: string; tone: string }[];

/** How the app labels each kind of rate (RATE_KIND_LABELS in its insights-view-model.ts). */
export const RATE_KIND_LABELS: Record<QuoteRateKind, string> = {
  published: "PPAC",
  derived: "Estimated",
  estimated: "Estimated",
  manual: "Checked by hand",
};

/** The app's fallback for anyone outside the Benchmark Cities. */
export const INDIA_AVERAGE = "India (Avg)";

export interface BoardPrice {
  /** Names the price on the page, e.g. "Delhi petrol". */
  id: string;
  fuel: RateSheetFuel;
  /** "₹102.12" */
  price: string;
  /** Where the price came from; RATE_KIND_LABELS has the words for it. */
  kind: QuoteRateKind;
}

export interface BoardRow {
  /** A Benchmark City, or "India (Avg)". */
  place: string;
  prices: BoardPrice[];
}

export interface PriceBoard {
  /** The Benchmark Cities in the sheet's order, then India (Avg). */
  rows: BoardRow[];
  /** When the sheet was last checked and its source; stale once that is over a week ago. */
  checked: { tone: "fresh" | "stale"; text: string };
}

/** One row, from the rate a place has for each fuel. */
function rowFor(place: string, rateOf: (fuel: RateSheetFuel) => { value: number; kind: QuoteRateKind }): BoardRow {
  return {
    place,
    prices: PRICED_FUELS.map(({ fuel }) => {
      const { value, kind } = rateOf(fuel);
      return { id: `${place} ${fuel}`, fuel, price: `\u20b9${value.toFixed(2)}`, kind };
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
  // "PPAC" from a credit like "PPAC (Petroleum Planning & Analysis Cell, ...)"
  const source = sheet.source.split(" (")[0];
  return now.getTime() - Date.parse(sheet.checkedAt) > STALE_AFTER_MS
    ? { tone: "stale", text: `Prices last checked ${day}, may be out of date \u00b7 Source: ${source}` }
    : { tone: "fresh", text: `Prices checked ${day} \u00b7 Source: ${source}` };
}

export function priceBoard(sheet: RateSheet, now: Date): PriceBoard {
  return {
    rows: [
      ...sheet.cities.map((city) => rowFor(city.city, (fuel) => city[fuel])),
      rowFor(INDIA_AVERAGE, (fuel) => ({ value: indiaAverageRate(sheet, fuel).value, kind: "estimated" })),
    ],
    checked: checkedLine(sheet, now),
  };
}
