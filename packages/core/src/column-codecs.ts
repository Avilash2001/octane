import type { Gauge, GaugeReading, GaugeType } from "./types.ts";

/*
 * How the fuel-estimate facts are stored in table columns, shared by the
 * phone's SQLite and the cloud so both hold the same values.
 */

/** A Gauge Reading as a text column: the marks showing as digits ("3"), or "reserve". */
export function gaugeReadingToColumn(
  reading: GaugeReading | null | undefined
): string | null {
  if (reading === null || reading === undefined) return null;
  return String(reading);
}

/** The Gauge Reading a text column holds; null for none or anything unreadable. */
export function gaugeReadingFromColumn(
  text: string | null | undefined
): GaugeReading | null {
  if (text === "reserve") return "reserve";
  if (typeof text === "string" && /^\d+$/.test(text)) return Number(text);
  return null;
}

/** A Vehicle's gauge as its `gauge_type` and `gauge_bar_count` columns. */
export interface GaugeColumns {
  gauge_type: GaugeType | null;
  gauge_bar_count: number | null;
}

export function gaugeToColumns(gauge: Gauge | null | undefined): GaugeColumns {
  if (!gauge) return { gauge_type: null, gauge_bar_count: null };
  if (gauge.type === "needle") return { gauge_type: "needle", gauge_bar_count: null };
  return { gauge_type: "bars", gauge_bar_count: gauge.barCount };
}

/** The gauge the columns hold; null for none, or a bar gauge with no bar count. */
export function gaugeFromColumns(columns: {
  gauge_type?: string | null;
  gauge_bar_count?: number | null;
}): Gauge | null {
  if (columns.gauge_type === "needle") return { type: "needle" };
  const barCount = columns.gauge_bar_count;
  if (columns.gauge_type === "bars" && typeof barCount === "number" && barCount > 0) {
    return { type: "bars", barCount };
  }
  return null;
}
