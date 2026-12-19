import type { GaugeReading } from "./types.ts";

/**
 * A Gauge Reading as stored in a text column (SQLite and the cloud): the
 * marks showing as digits ("3"), or "reserve".
 */
export function gaugeReadingToText(
  reading: GaugeReading | null | undefined
): string | null {
  if (reading === null || reading === undefined) return null;
  return String(reading);
}

/** The Gauge Reading a text column holds; null for none or anything unreadable. */
export function gaugeReadingFromText(
  text: string | null | undefined
): GaugeReading | null {
  if (text === "reserve") return "reserve";
  if (typeof text === "string" && /^\d+$/.test(text)) return Number(text);
  return null;
}
