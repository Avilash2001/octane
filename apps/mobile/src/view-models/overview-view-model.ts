/**
 * Pure Overview (Vault Deck) view-model: turns Vehicles, Fill-Ups and analytics
 * into display-ready Vehicle Passes, the telemetry strip and the Fill-Up ledger.
 * No React Native imports, so it runs directly under `node --test`.
 */
import {
  claimedEconomyFor,
  economyRangeLabel,
  formatCurrency,
  formatEconomyUnit,
  formatElapsed,
  getFuelVariantMeta,
  MS_PER_DAY,
  type DistanceSpan,
  type FillUp,
  type FuelEstimate,
  type LevelSpan,
  type LocalFuelPriceQuote,
  type Vehicle,
  type VehicleAnalytics,
} from "@octane/core";
import {
  resolveMetallicFinish,
  type MetallicFinish,
} from "../theme/metallic-finishes.ts";
import { fuelVariantTone } from "../theme/fuel-variant-tones.ts";
import { conflictHint, conflictOn } from "./conflict-hint.ts";
import { benchmarkPriceFor, formatUnitPrice, pumpUnitPrice } from "./fuel-pricing.ts";

const PLACEHOLDER = "--";

export interface VehiclePassModel {
  vehicleId: string;
  name: string;
  subtitle: string | null;
  finish: MetallicFinish;
  fuelVariantLabel: string;
  /**
   * The Economy Range headline: "42" (narrow), "30–50" (wide), "~50" (the
   * Model Profile's claimed figure) or "--" (nothing honest to show yet).
   */
  economyValue: string;
  economyUnit: string;
  /** "± 3" after the unit when the range is narrow: "42 km/L ± 3". */
  economySpread: string | null;
  /** "learning · 3 fills" while wide; "claimed for this model" for a claimed figure. */
  economyNote: string | null;
  /** Greyed out: no Economy Range yet (stage none). */
  economyMuted: boolean;
  /** Elapsed time since the latest Fill-Up, e.g. "3d ago". */
  elapsedLabel: string | null;
  /** Latest odometer reading, e.g. "18,520 km". */
  odometerLabel: string | null;
  fillUpCountLabel: string;
  isActive: boolean;
}

export interface TelemetryCellModel {
  key: "totalSpent" | "localBenchmarkPrice" | "costPerDistance";
  label: string;
  value: string;
  tone: "ivory" | "emerald" | "accent";
}

export interface FillUpLedgerRowModel {
  id: string;
  fuelVariantLabel: string;
  fuelVariantColor: string;
  volumeLabel: string;
  pumpUnitPriceLabel: string;
  odometerLabel: string;
  totalCostLabel: string;
  /**
   * Fuel Economy of the Interval that ends at this Fill-Up, shown only when
   * both its Fill-Ups are Full Fills (the only time it is exact).
   */
  intervalEconomyLabel: string | null;
  /** Otherwise the distance since the previous Fill-Up, e.g. "+520 km". */
  intervalDistanceLabel: string | null;
  /** The Interval as a screen reader says it, e.g. "520 km since the last Fill-Up". */
  intervalAccessibilityLabel: string;
  /**
   * What likely went wrong when the Economy Range can't fit this Fill-Up (a
   * Conflict), e.g. "The odometer looks too high"; null when nothing does.
   */
  conflictHint: string | null;
  /** Local calendar day, YYYY-MM-DD. */
  dateLabel: string;
  /** Date stamp parts, e.g. "11" and "Dec". */
  dayOfMonthLabel: string;
  monthLabel: string;
}

/** A whole number grouped per the Vehicle's locale: "1,23,450" for a rupee Vehicle. */
function groupDigits(value: number, vehicle: Vehicle): string {
  const locale = vehicle.currency.toUpperCase() === "INR" ? "en-IN" : "en-US";
  return Math.round(value).toLocaleString(locale);
}

/** Full odometer reading (never abbreviated), grouped per the Vehicle's locale. */
export function formatOdometer(odometer: number, vehicle: Vehicle): string {
  return `${groupDigits(odometer, vehicle)} ${vehicle.distanceUnit}`;
}

/** A count with its noun, e.g. "1 Vehicle", "3 Fill-Ups". */
export function pluralize(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** Fill-Ups across these Vehicles, the way the Garage counts them. */
export function countFillUps(
  vehicles: readonly Vehicle[],
  analyticsByVehicleId: Readonly<Record<string, VehicleAnalytics | undefined>>
): number {
  return vehicles.reduce(
    (sum, v) => sum + (analyticsByVehicleId[v.id]?.fillUpCount ?? 0),
    0
  );
}

/** A Vehicle's Model Profile claimed Fuel Economy, in its economy unit, if any. */
export type ClaimedEconomyLookup = (vehicle: Vehicle) => number | null;

/**
 * The claimed Fuel Economy of the Vehicle's Model Profile (stored in km/L),
 * re-expressed in the Vehicle's own distance-per-volume unit; null without one.
 */
export const claimedEconomyFromModelProfile: ClaimedEconomyLookup = claimedEconomyFor;

type EconomyHeadline = Pick<
  VehiclePassModel,
  "economyValue" | "economySpread" | "economyNote" | "economyMuted"
>;

/** The three stages of the Economy Range, as the Vehicle Pass shows them. */
export function economyHeadline(
  estimate: FuelEstimate | undefined,
  claimedEconomy: number | null
): EconomyHeadline {
  const label = economyRangeLabel(estimate, claimedEconomy);
  return {
    economyValue: label.value,
    economySpread: label.spread,
    economyNote: label.note,
    economyMuted: label.muted,
  };
}

function pluralizeFillUps(count: number): string {
  if (count === 0) return "No Fill-Ups yet";
  return count === 1 ? "1 Fill-Up" : `${count} Fill-Ups`;
}

/** "3d ago", but plain "Just now" rather than "Just now ago". */
function elapsedLabel(elapsedMs: number): string {
  const elapsed = formatElapsed(elapsedMs);
  return elapsed === "Just now" ? elapsed : `${elapsed} ago`;
}

export function buildVehiclePasses(
  vehicles: readonly Vehicle[],
  analyticsByVehicleId: Readonly<Record<string, VehicleAnalytics | undefined>>,
  activeVehicleId: string | null,
  claimedEconomyFor: ClaimedEconomyLookup = () => null
): VehiclePassModel[] {
  return vehicles.map((vehicle) => {
    const stats = analyticsByVehicleId[vehicle.id];
    const elapsedMs = stats?.timeSinceLastFillMs ?? null;
    const latest = stats?.latestFillUp ?? null;

    return {
      vehicleId: vehicle.id,
      name: vehicle.name,
      subtitle: vehicle.makeModel ?? (vehicle.year ? String(vehicle.year) : null),
      finish: resolveMetallicFinish(vehicle.accentColor),
      fuelVariantLabel: getFuelVariantMeta(vehicle.defaultFuelVariant).shortLabel,
      ...economyHeadline(stats?.fuelEstimate, claimedEconomyFor(vehicle)),
      economyUnit: formatEconomyUnit(vehicle.distanceUnit, vehicle.volumeUnit),
      elapsedLabel: elapsedMs !== null ? elapsedLabel(elapsedMs) : null,
      odometerLabel: latest ? formatOdometer(latest.odometer, vehicle) : null,
      fillUpCountLabel: pluralizeFillUps(stats?.fillUpCount ?? 0),
      isActive: vehicle.id === activeVehicleId,
    };
  });
}

const MONTH_ABBREVIATIONS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

/** Day-of-month and short month of an ISO timestamp, in local time. */
function dateStampParts(iso: string): { day: string; month: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { day: "--", month: "" };
  return { day: String(d.getDate()), month: MONTH_ABBREVIATIONS[d.getMonth()]! };
}

/** Ledger totals drop ".00" when the receipt is a whole amount. */
function formatLedgerTotal(amount: number, currency: string): string {
  return formatCurrency(amount, currency, Number.isInteger(amount) ? 0 : 2);
}

/** Local calendar day (YYYY-MM-DD) of an ISO timestamp. */
function formatLocalDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function buildTelemetryStrip(
  vehicle: Vehicle,
  analytics: VehicleAnalytics,
  localQuote: LocalFuelPriceQuote | undefined
): TelemetryCellModel[] {
  return [
    {
      key: "totalSpent",
      label: "Total Spent",
      value: formatCurrency(analytics.totalSpent, vehicle.currency, 0),
      tone: "ivory",
    },
    {
      key: "localBenchmarkPrice",
      label: "Local Benchmark Price",
      value: localQuote
        ? formatUnitPrice(
            benchmarkPriceFor(vehicle.volumeUnit, localQuote),
            localQuote.currency,
            vehicle.volumeUnit
          )
        : PLACEHOLDER,
      tone: "ivory",
    },
    {
      key: "costPerDistance",
      label: `Cost / ${vehicle.distanceUnit}`,
      value: costPerDistanceLabel(vehicle, analytics),
      tone: "accent",
    },
  ];
}

/**
 * Cost per distance at the Economy Range's stage: one figure when narrow, a
 * span over the range when wide, nothing at stage none.
 */
function costPerDistanceLabel(vehicle: Vehicle, analytics: VehicleAnalytics): string {
  const { stage } = analytics.fuelEstimate;
  const middle = analytics.averageCostPerDistance;
  const span = analytics.costPerDistanceSpan;
  if (stage === "narrow" && middle !== null) {
    return formatCurrency(middle, vehicle.currency, 2);
  }
  if (stage === "wide" && span) {
    return `${formatCurrency(span.low, vehicle.currency, 2)}–${formatCurrency(span.high, vehicle.currency, 2)}`;
  }
  return PLACEHOLDER;
}

/**
 * Fuel Left on the overview, always worded from the last Fill-Up and never as
 * the level now: Octane only learns the odometer when a fill is logged.
 */
export interface FuelLeftModel {
  title: string;
  /** "3.6–4.4 L, good for about 150–200 km, until 12,490–12,540 on the odometer, around Tue–Thu" */
  summary: string;
  /** "Reserve at about 12,450–12,510 on the odometer", once there is a Gauge Curve. */
  reserveLabel: string | null;
  accessibilityLabel: string;
}

/** Room for float error when rounding a bound outwards, in steps. */
const ROUNDING_SLACK = 1e-6;

/**
 * A span rounded outwards to `step` (so it never claims more than the
 * estimate), one figure when both ends meet: "3.6–4.4", "5.1".
 */
function roundedSpan(span: LevelSpan | DistanceSpan, step: number, format: (value: number) => string): string {
  const low = Math.floor(span.low / step + ROUNDING_SLACK) * step;
  const high = Math.ceil(span.high / step - ROUNDING_SLACK) * step;
  return low === high ? format(high) : `${format(low)}–${format(high)}`;
}

/** Distances read "about": tens past 100, fives past 20, else whole units. */
function distanceStep(high: number): number {
  if (high >= 100) return 10;
  if (high >= 20) return 5;
  return 1;
}

const WEEKDAY_ABBREVIATIONS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** Local calendar days from `now`'s day to `date`'s. */
function calendarDaysBetween(now: Date, date: Date): number {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((day(date) - day(now)) / MS_PER_DAY);
}

/**
 * "Tue–Thu" when the window falls from tomorrow to six days out, else dates
 * (so today's weekday never reads as next week's): "3–5 Jan", "30 Dec–2 Jan";
 * one day reads "Wed" or "3 Jan".
 */
function dateWindowLabel(earliestIso: string, latestIso: string, now: Date): string {
  const earliest = new Date(earliestIso);
  const latest = new Date(latestIso);
  const sameDay = calendarDaysBetween(earliest, latest) === 0;
  const inComingWeek = [earliest, latest].every((d) => {
    const days = calendarDaysBetween(now, d);
    return days >= 1 && days < 7;
  });
  if (inComingWeek) {
    const weekday = (d: Date) => WEEKDAY_ABBREVIATIONS[d.getDay()]!;
    return sameDay ? weekday(earliest) : `${weekday(earliest)}–${weekday(latest)}`;
  }
  const month = (d: Date) => MONTH_ABBREVIATIONS[d.getMonth()]!;
  if (sameDay) return `${earliest.getDate()} ${month(earliest)}`;
  return earliest.getMonth() === latest.getMonth() && earliest.getFullYear() === latest.getFullYear()
    ? `${earliest.getDate()}–${latest.getDate()} ${month(latest)}`
    : `${earliest.getDate()} ${month(earliest)}–${latest.getDate()} ${month(latest)}`;
}

/** The overview's Fuel Left, in the Vehicle's units; null when the estimate has none. */
export function buildFuelLeft(
  vehicle: Vehicle,
  analytics: VehicleAnalytics | null,
  now: Date = new Date()
): FuelLeftModel | null {
  const fuelLeft = analytics?.fuelEstimate.fuelLeft ?? null;
  if (!fuelLeft) return null;
  const odometer = (span: DistanceSpan) => roundedSpan(span, 10, (v) => groupDigits(v, vehicle));

  const parts = [
    `${roundedSpan(fuelLeft.volume, 0.1, (v) => v.toFixed(1))} ${vehicle.volumeUnit}`,
    `good for about ${roundedSpan(fuelLeft.distance, distanceStep(fuelLeft.distance.high), (v) => groupDigits(v, vehicle))} ${vehicle.distanceUnit}`,
    `until ${odometer(fuelLeft.emptyAtOdometer)} on the odometer`,
  ];
  if (fuelLeft.emptyBetween) {
    parts.push(`around ${dateWindowLabel(fuelLeft.emptyBetween.earliest, fuelLeft.emptyBetween.latest, now)}`);
  }
  const summary = parts.join(", ");
  const reserveLabel = fuelLeft.reserveAtOdometer
    ? `Reserve at about ${odometer(fuelLeft.reserveAtOdometer)} on the odometer`
    : null;
  const title = "After your last fill";
  return {
    title,
    summary,
    reserveLabel,
    accessibilityLabel: `${title}: ${summary}${reserveLabel ? `. ${reserveLabel}` : ""}`,
  };
}

export function buildFillUpLedger(
  vehicle: Vehicle,
  fillUps: readonly FillUp[],
  analytics: VehicleAnalytics | null
): FillUpLedgerRowModel[] {
  const intervalByFillUpId = new Map(
    (analytics?.intervals ?? []).map((iv) => [iv.fillUpId, iv])
  );
  const economyUnit = formatEconomyUnit(vehicle.distanceUnit, vehicle.volumeUnit);

  return fillUps
    .filter((f) => f.vehicleId === vehicle.id && !f.deletedAt)
    .sort((a, b) => Date.parse(b.loggedAt) - Date.parse(a.loggedAt))
    .map((f) => {
      const variant = getFuelVariantMeta(f.fuelVariant);
      const interval = intervalByFillUpId.get(f.id);
      const economy = interval?.fuelEconomy ?? null;
      const distance = interval ? formatOdometer(interval.distanceDelta, vehicle) : "";
      const unitPrice = pumpUnitPrice(f.totalCost, f.fuelAmount);
      const stamp = dateStampParts(f.loggedAt);
      const conflict = conflictOn(analytics?.fuelEstimate, f.id);
      return {
        id: f.id,
        fuelVariantLabel: variant.shortLabel,
        fuelVariantColor: fuelVariantTone(f.fuelVariant),
        volumeLabel: `${f.fuelAmount.toFixed(1)} ${vehicle.volumeUnit}`,
        pumpUnitPriceLabel:
          unitPrice !== null
            ? formatUnitPrice(unitPrice, vehicle.currency, vehicle.volumeUnit)
            : PLACEHOLDER,
        odometerLabel: formatOdometer(f.odometer, vehicle),
        totalCostLabel: formatLedgerTotal(f.totalCost, vehicle.currency),
        intervalEconomyLabel:
          economy !== null ? `${economy.toFixed(1)} ${economyUnit}` : null,
        intervalDistanceLabel:
          interval && economy === null ? `+${distance}` : null,
        intervalAccessibilityLabel:
          economy !== null
            ? `Interval economy ${economy.toFixed(1)} ${economyUnit}`
            : interval
              ? `${distance} since the last Fill-Up`
              : "first Fill-Up",
        conflictHint: conflict ? conflictHint(conflict) : null,
        dateLabel: formatLocalDate(f.loggedAt),
        dayOfMonthLabel: stamp.day,
        monthLabel: stamp.month,
      };
    });
}

/**
 * Maps a horizontal carousel offset to the nearest Vehicle Pass index, clamped
 * to the passes (the trailing Add Vehicle stub never becomes active).
 */
export function resolvePassIndex(
  offsetX: number,
  snapInterval: number,
  passCount: number
): number {
  if (passCount <= 0 || snapInterval <= 0) return -1;
  const raw = Math.round(offsetX / snapInterval);
  return Math.min(Math.max(raw, 0), passCount - 1);
}
