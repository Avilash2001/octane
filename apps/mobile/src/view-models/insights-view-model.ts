/**
 * Pure Insights view-model: chart readouts, cadence/burn-rate summary, Fuel
 * Variant breakdown and Benchmark Selector rows. No React Native imports, so
 * it runs directly under `node --test`.
 */
import {
  FUEL_VARIANTS,
  formatCurrency,
  formatEconomyUnit,
  formatElapsed,
  getFuelVariantMeta,
  matchBenchmarkCity,
  type FuelVariantId,
  type IntervalMetric,
  type LocalFuelPriceQuote,
  type MonthlySpendPoint,
  type RateSheet,
  type Vehicle,
  type VehicleAnalytics,
  type VolumeUnit,
} from "@octane/core";
import { benchmarkPriceFor, formatUnitPrice } from "./fuel-pricing.ts";
import { fuelVariantTone } from "../theme/fuel-variant-tones.ts";
import { formatOdometer } from "./overview-view-model.ts";

const PLACEHOLDER = "--";
const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/** One scrubbable data point and the floating telemetry readout it shows. */
export interface ChartReadout {
  id: string;
  value: number;
  /** Oversized readout figure, e.g. "14.9" or "₹4,000". */
  valueLabel: string;
  /** Unit after the figure, e.g. "km/L"; empty when the figure carries it. */
  unitLabel: string;
  /** Mono caption, e.g. "20 Jan" or "Jan 2026". */
  dateLabel: string;
  /** Secondary detail, e.g. "+520 km · 10d". */
  detailLabel: string;
  accessibilityLabel: string;
}

export interface ChartSeries {
  readouts: ChartReadout[];
  /** Short axis label per point, e.g. "20 Jan" or "Jan". */
  axisLabels: string[];
}

export interface SummaryCellModel {
  key: "cadence" | "dailyBurn" | "sinceLastFillUp";
  label: string;
  value: string;
  caption: string;
}

export interface FuelVariantRowModel {
  variant: FuelVariantId;
  label: string;
  color: string;
  fillCountLabel: string;
  volumeLabel: string;
  avgPumpUnitPriceLabel: string;
  economyLabel: string | null;
  /** Share of this Vehicle's total fuel volume, 0–1, for the hairline meter. */
  volumeShare: number;
}

export interface PumpVsBenchmarkModel {
  tone: "saving" | "premium";
  headline: string;
  detail: string;
  fillsLabel: string;
}

export interface BenchmarkQuoteRowModel {
  variant: FuelVariantId;
  label: string;
  gradeTag: string;
  color: string;
  priceLabel: string;
  sourceLabel: string;
}

export interface BenchmarkCityOptionModel {
  city: string;
  state: string;
  isActive: boolean;
}

function pluralizeFillUps(count: number): string {
  return count === 1 ? "1 Fill-Up" : `${count} Fill-Ups`;
}

/** Local calendar "20 Jan" for an ISO timestamp. */
function formatDayMonth(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`;
}

/** "Jan" for a YYYY-MM month key, or null when it doesn't parse. */
function monthName(monthKey: string): string | null {
  return MONTH_NAMES[Number(monthKey.slice(5, 7)) - 1] ?? null;
}

/** "Jan 2026" for a YYYY-MM month key. */
function formatMonthYear(monthKey: string): string {
  const name = monthName(monthKey);
  return name ? `${name} ${monthKey.slice(0, 4)}` : monthKey;
}

/**
 * Fuel economy per Interval, oldest first. Intervals without a measurable
 * economy (e.g. a zero-distance correction) are left out of the curve.
 */
export function buildEconomySeries(
  vehicle: Vehicle,
  intervals: readonly IntervalMetric[]
): ChartSeries {
  const unit = formatEconomyUnit(vehicle.distanceUnit, vehicle.volumeUnit);
  const readouts = intervals
    .filter(
      (iv): iv is IntervalMetric & { fuelEconomy: number } =>
        typeof iv.fuelEconomy === "number" && Number.isFinite(iv.fuelEconomy)
    )
    .map((iv) => {
      const valueLabel = iv.fuelEconomy.toFixed(1);
      const dateLabel = formatDayMonth(iv.loggedAt);
      const distance = `+${formatOdometer(iv.distanceDelta, vehicle)}`;
      const elapsed = formatElapsed(iv.elapsedMs);
      return {
        id: iv.fillUpId,
        value: iv.fuelEconomy,
        valueLabel,
        unitLabel: unit,
        dateLabel,
        detailLabel: `${distance} · ${elapsed}`,
        accessibilityLabel: `Interval ending ${dateLabel}: ${valueLabel} ${unit} over ${distance.slice(1)} in ${elapsed}`,
      };
    });
  return { readouts, axisLabels: readouts.map((r) => r.dateLabel) };
}

/** Monthly spend for the most recent `maxMonths` months, oldest first. */
export function buildSpendSeries(
  vehicle: Vehicle,
  months: readonly MonthlySpendPoint[],
  maxMonths = 6
): ChartSeries {
  const recent = [...months]
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .slice(-maxMonths);
  const readouts = recent.map((m) => {
    const valueLabel = formatCurrency(m.totalSpent, vehicle.currency, 0);
    const dateLabel = formatMonthYear(m.monthKey);
    const detailLabel = `${pluralizeFillUps(m.fillCount)} · ${m.totalFuel.toFixed(1)} ${vehicle.volumeUnit}`;
    return {
      id: m.monthKey,
      value: m.totalSpent,
      valueLabel,
      unitLabel: "",
      dateLabel,
      detailLabel,
      accessibilityLabel: `${dateLabel}: ${valueLabel} spent across ${detailLabel}`,
    };
  });
  return {
    readouts,
    axisLabels: recent.map((m) => monthName(m.monthKey) ?? m.label),
  };
}

/** Cadence and burn-rate figures for the hairline summary row. */
export function buildCadenceSummary(
  vehicle: Vehicle,
  analytics: VehicleAnalytics
): SummaryCellModel[] {
  const cadence = analytics.averageDaysBetweenFills;
  const burn = analytics.averageCostPerDay;
  const since = analytics.timeSinceLastFillMs;
  return [
    {
      key: "cadence",
      label: "Fill-Up Cadence",
      value: cadence !== null ? `${cadence.toFixed(1)}d` : PLACEHOLDER,
      caption: cadence !== null ? "avg between Fill-Ups" : "needs 2 Fill-Ups",
    },
    {
      key: "dailyBurn",
      label: "Daily Fuel Burn",
      value: burn !== null ? formatCurrency(burn, vehicle.currency, 0) : PLACEHOLDER,
      caption: "spend per day",
    },
    {
      key: "sinceLastFillUp",
      label: "Since Last Fill-Up",
      value: since !== null ? formatElapsed(since) : PLACEHOLDER,
      caption:
        analytics.latestFillUp !== null
          ? `on ${formatDayMonth(analytics.latestFillUp.loggedAt)}`
          : "no Fill-Ups yet",
    },
  ];
}

/** Fill count, total volume and average Pump Unit Price per Fuel Variant. */
export function buildFuelVariantBreakdown(
  vehicle: Vehicle,
  analytics: VehicleAnalytics
): FuelVariantRowModel[] {
  const economyUnit = formatEconomyUnit(vehicle.distanceUnit, vehicle.volumeUnit);
  const totalVolume = analytics.variantBreakdown.reduce((s, v) => s + v.totalFuel, 0);
  return analytics.variantBreakdown.map((summary) => {
    const meta = getFuelVariantMeta(summary.variant);
    return {
      variant: summary.variant,
      label: meta.shortLabel,
      color: fuelVariantTone(summary.variant),
      fillCountLabel: pluralizeFillUps(summary.fillCount),
      volumeLabel: `${summary.totalFuel.toFixed(1)} ${vehicle.volumeUnit}`,
      avgPumpUnitPriceLabel:
        summary.totalFuel > 0
          ? formatUnitPrice(summary.avgPricePerUnit, vehicle.currency, vehicle.volumeUnit)
          : PLACEHOLDER,
      economyLabel:
        summary.avgEconomy !== null
          ? `${summary.avgEconomy.toFixed(1)} ${economyUnit}`
          : null,
      volumeShare: totalVolume > 0 ? summary.totalFuel / totalVolume : 0,
    };
  });
}

/**
 * Lifetime Pump Unit Price against the Local Benchmark Price stored with each
 * Fill-Up, or null when no Fill-Up was benchmarked.
 */
export function buildPumpVsBenchmark(
  vehicle: Vehicle,
  analytics: VehicleAnalytics
): PumpVsBenchmarkModel | null {
  const insight = analytics.localPriceInsight;
  if (!insight || insight.fillsWithBenchmark === 0) return null;
  const saving = insight.netSavings >= 0;
  const amount = formatCurrency(Math.abs(insight.netSavings), vehicle.currency);
  return {
    tone: saving ? "saving" : "premium",
    headline: saving ? `Saved ${amount}` : `${amount} premium`,
    detail: `Avg Pump Unit Price ${formatUnitPrice(insight.avgUserPricePerUnit, vehicle.currency, vehicle.volumeUnit)} vs Local Benchmark Price ${formatUnitPrice(insight.avgLocalPricePerUnit, vehicle.currency, vehicle.volumeUnit)}`,
    fillsLabel: `${pluralizeFillUps(insight.fillsWithBenchmark)} benchmarked`,
  };
}

const SOURCE_LABELS: Record<LocalFuelPriceQuote["source"], string> = {
  "community-cache": "Local Fill-Ups",
  "rate-sheet": "Regional estimate",
  "regional-index": "Regional estimate",
};

/**
 * Local Benchmark Price per Fuel Variant, priced in the given volume unit (the
 * active Vehicle's), never the quote's display unit, which follows whichever
 * Vehicle last refreshed prices.
 */
export function buildBenchmarkQuoteRows(
  volumeUnit: VolumeUnit,
  quotes: Readonly<Partial<Record<FuelVariantId, LocalFuelPriceQuote>>>
): BenchmarkQuoteRowModel[] {
  return FUEL_VARIANTS.flatMap((meta) => {
    const quote = quotes[meta.id];
    if (!quote) return [];
    return [
      {
        variant: meta.id,
        label: meta.shortLabel,
        gradeTag: meta.gradeTag,
        color: fuelVariantTone(meta.id),
        priceLabel: formatUnitPrice(
          benchmarkPriceFor(volumeUnit, quote),
          quote.currency,
          volumeUnit
        ),
        sourceLabel: SOURCE_LABELS[quote.source],
      },
    ];
  });
}

/**
 * The Rate Sheet's Benchmark Cities, marking the one whose prices core uses to
 * price the current region label.
 */
export function buildBenchmarkCityOptions(
  rateSheet: RateSheet,
  regionLabel: string
): BenchmarkCityOptionModel[] {
  const active = matchBenchmarkCity(rateSheet, regionLabel)?.city ?? null;
  return rateSheet.cities.map((c) => ({
    city: c.city,
    state: c.state,
    isActive: c.city === active,
  }));
}
