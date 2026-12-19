/**
 * Pure Insights view-model: chart readouts, cadence/burn-rate summary, Fuel
 * Variant breakdown and Benchmark Selector rows. No React Native imports, so
 * it runs directly under `node --test`.
 */
import {
  computeEconomyRangeHistory,
  economyRangeLabel,
  economyShiftLabel,
  FUEL_VARIANTS,
  formatCurrency,
  formatEconomyUnit,
  formatElapsed,
  getFuelVariantMeta,
  matchBenchmarkCity,
  NO_ECONOMY_LABEL,
  pricesFromRateSheet,
  RIDING_VARIATION_CAP,
  RIDING_VARIATION_FLOOR,
  type FillUp,
  type FuelVariantId,
  type LocalFuelPriceQuote,
  type MonthlySpendPoint,
  type RateSheet,
  type Vehicle,
  type VehicleAnalytics,
  type VolumeUnit,
} from "@octane/core";
import { benchmarkPriceFor, formatUnitPrice } from "./fuel-pricing.ts";
import { fuelVariantTone } from "../theme/fuel-variant-tones.ts";
import {
  claimedEconomyFromModelProfile,
  economyHeadline,
  type ClaimedEconomyLookup,
} from "./overview-view-model.ts";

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

/** One step of the Economy Range band: the range's low and high economy. */
export interface EconomyBandSpan {
  low: number;
  high: number;
}

/** The Economy Range band: one readout and one span (null: no range) per Fill-Up. */
export interface EconomyBandSeries extends ChartSeries {
  bands: (EconomyBandSpan | null)[];
}

export interface SummaryCellModel {
  key: "cadence" | "dailyBurn" | "sinceLastFillUp";
  label: string;
  value: string;
  caption: string;
}

/** The Economy Range headline above the Fuel Economy chart, as the overview words it. */
export interface EconomyRangeReadoutModel {
  /** "42" (narrow), "30–50" (wide), "~50" (claimed) or "—" (nothing yet). */
  value: string;
  unit: string;
  /** "± 3" when narrow. */
  spread: string | null;
  /** "learning · 3 fills" while wide; "claimed for this model" for a claim. */
  note: string | null;
  /** Greyed out: no Economy Range yet. */
  muted: boolean;
  accessibilityLabel: string;
}

/**
 * Drift, or a quiet note when economy rose: the current Economy Range set
 * against the window before it. Absent while economy holds steady.
 */
export interface DriftNoteModel {
  tone: "warning" | "positive";
  /** "Drift" or "Economy Up". */
  title: string;
  /** "Down ~12%" or "Up ~8%". */
  headline: string;
  /** "Economy down ~12% since October: tyre pressure, chain or air filter worth a look". */
  text: string;
}

export interface FuelVariantRowModel {
  variant: FuelVariantId;
  label: string;
  color: string;
  fillCountLabel: string;
  volumeLabel: string;
  avgPumpUnitPriceLabel: string;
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
  /** Where the price came from, e.g. "PPAC", "Estimated" or "Checked by hand". */
  sourceLabel: string;
  /** The source as a screen reader should say it. */
  sourceAccessibilityLabel: string;
}

/**
 * The "Prices checked" line under the benchmark: the Rate Sheet's checked date
 * and source credit, or a warning once the sheet is over a week old.
 */
export interface PricesCheckedModel {
  tone: "fresh" | "stale";
  text: string;
  accessibilityLabel: string;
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
 * The Vehicle's Economy Range at its stage: the same figure the Vehicle Pass
 * shows, so the app never shows two economies.
 */
export function buildEconomyRangeReadout(
  vehicle: Vehicle,
  analytics: VehicleAnalytics,
  claimedEconomyFor: ClaimedEconomyLookup = claimedEconomyFromModelProfile
): EconomyRangeReadoutModel {
  const unit = formatEconomyUnit(vehicle.distanceUnit, vehicle.volumeUnit);
  const headline = economyHeadline(analytics.fuelEstimate, claimedEconomyFor(vehicle));
  if (headline.economyValue === NO_ECONOMY_LABEL) {
    return {
      value: "—",
      unit,
      spread: null,
      note: null,
      muted: true,
      accessibilityLabel: "No Economy Range yet",
    };
  }
  const spoken = [
    `Economy Range ${headline.economyValue.replace("–", " to ")} ${unit}`,
    headline.economySpread,
  ]
    .filter(Boolean)
    .join(" ");
  return {
    value: headline.economyValue,
    unit,
    spread: headline.economySpread,
    note: headline.economyNote,
    muted: headline.economyMuted,
    accessibilityLabel: headline.economyNote ? `${spoken}, ${headline.economyNote}` : spoken,
  };
}

/** The Drift card where the Efficiency trend used to be, or a rise's quiet note; null when steady. */
export function buildDriftNote(analytics: VehicleAnalytics): DriftNoteModel | null {
  const label = economyShiftLabel(analytics.fuelEstimate);
  if (!label) return null;
  return { tone: label.tone, title: label.title, headline: label.headline, text: label.sentence };
}

/** How many of the latest Fill-Ups the Economy Range band steps through. */
export const ECONOMY_BAND_MAX_STEPS = 24;

/**
 * The Economy Range after each of the Vehicle's latest Fill-Ups, oldest
 * first: one band step per Fill-Up, each the engine's answer for the history
 * up to that fill, so the band visibly narrows as Anchors arrive. Stage none
 * draws no band: steps before the first range are left out, and a later step
 * without one is a gap (a null band).
 */
export function buildEconomyBandSeries(
  vehicle: Vehicle,
  fillUps: readonly FillUp[],
  maxSteps = ECONOMY_BAND_MAX_STEPS
): EconomyBandSeries {
  const unit = formatEconomyUnit(vehicle.distanceUnit, vehicle.volumeUnit);
  const history = computeEconomyRangeHistory(vehicle, fillUps, { maxSteps });
  const firstBand = history.findIndex((step) => step.estimate.economyRange !== null);
  const steps = firstBand < 0 ? [] : history.slice(firstBand);

  const readouts = steps.map(({ fillUpId, loggedAt, estimate }): ChartReadout => {
    const dateLabel = formatDayMonth(loggedAt);
    const range = estimate.economyRange;
    if (!range) {
      return {
        id: fillUpId,
        value: Number.NaN,
        valueLabel: NO_ECONOMY_LABEL,
        unitLabel: unit,
        dateLabel,
        detailLabel: "No Economy Range",
        accessibilityLabel: `After the Fill-Up on ${dateLabel}: no Economy Range`,
      };
    }
    const label = economyRangeLabel(estimate, null);
    const usedFullFill = estimate.fullFills.some((f) => f.fillUpId === fillUpId && f.used);
    const reading = label.spread ?? label.note ?? "";
    const spokenRange = label.spread
      ? `${label.value} ${unit} ${label.spread}`
      : `${label.value.replace("–", " to ")} ${unit}, ${label.note}`;
    return {
      id: fillUpId,
      value: range.middle,
      valueLabel: label.value,
      unitLabel: unit,
      dateLabel,
      detailLabel: usedFullFill ? `${reading} · Full Fill` : reading,
      accessibilityLabel: `After the Fill-Up on ${dateLabel}${usedFullFill ? ", a Full Fill" : ""}: Economy Range ${spokenRange}`,
    };
  });
  return {
    readouts,
    axisLabels: readouts.map((r) => r.dateLabel),
    bands: steps.map(({ estimate: { economyRange: range } }) =>
      range ? { low: range.low, high: range.high } : null
    ),
  };
}

/** One line of the Gauge Curve: a mark, or Reserve, and the fuel it stands for. */
export interface GaugeCurveRowModel {
  /** "mark-5" for the fifth mark, or "reserve". */
  key: `mark-${number}` | "reserve";
  /** "Top bar", "Middle bar", "Bar 4", "Eighth 3", or "Reserve leaves". */
  label: string;
  /** "≈ 0.7 L". */
  volumeLabel: string;
}

/**
 * The Gauge Curve in plain words: the fuel each mark stands for, top mark
 * first as the gauge drains, and the fuel left when Reserve comes on.
 */
export interface GaugeCurveModel {
  /** "Fuel each bar stands for, learned from your Gauge Readings". */
  caption: string;
  rows: GaugeCurveRowModel[];
  /** Null until a Reserve reading has been logged: until then it is only the prior guess. */
  reserve: GaugeCurveRowModel | null;
  accessibilityLabel: string;
}

/** "Your riding varies about ±12%": how far one Interval strays from the typical economy. */
export interface RidingVariationModel {
  text: string;
  caption: string;
  accessibilityLabel: string;
}

/** "Top bar", "Middle bar", "Bar 2"; on a needle gauge, "Top eighth", "Eighth 3". */
function markLabel(mark: number, markCount: number, noun: "bar" | "eighth"): string {
  if (mark === markCount) return `Top ${noun}`;
  if (mark === 1) return `Bottom ${noun}`;
  if (markCount % 2 === 1 && mark === (markCount + 1) / 2) return `Middle ${noun}`;
  return `${noun[0]!.toUpperCase()}${noun.slice(1)} ${mark}`;
}

/**
 * The Gauge Curve learned from the Vehicle's Gauge Readings, in its volume
 * unit; null until readings that fit the history have taught one. Each
 * figure is the middle of what the history allows, so it is shown as "≈".
 * Reserve is shown only once the Vehicle has a Reserve reading among
 * `fillUps`: without one its threshold is just the prior (within a bar of
 * empty), not something learned.
 */
export function buildGaugeCurve(
  vehicle: Vehicle,
  analytics: VehicleAnalytics,
  fillUps: readonly FillUp[]
): GaugeCurveModel | null {
  const curve = analytics.fuelEstimate.gaugeCurve;
  if (!curve) return null;
  const noun = vehicle.gauge?.type === "needle" ? "eighth" : "bar";
  const volume = (v: number) => `${v.toFixed(1)} ${vehicle.volumeUnit}`;
  const marks = curve.fuelPerMark
    .map((fuel, index) => ({
      key: `mark-${index + 1}` as const,
      label: markLabel(index + 1, curve.markCount, noun),
      fuel,
    }))
    .reverse();
  const readReserve = fillUps.some(
    (f) => f.vehicleId === vehicle.id && !f.deletedAt && f.gaugeReading === "reserve"
  );
  const reserveFuel = readReserve ? (curve.reserveBelow.low + curve.reserveBelow.high) / 2 : null;
  const spoken = marks.map((m) => `${m.label.toLowerCase()} about ${volume(m.fuel)}`).join(", ");
  return {
    caption: `Fuel each ${noun} stands for, learned from your Gauge Readings`,
    rows: marks.map(({ key, label, fuel }) => ({ key, label, volumeLabel: `≈ ${volume(fuel)}` })),
    reserve:
      reserveFuel === null
        ? null
        : { key: "reserve", label: "Reserve leaves", volumeLabel: `≈ ${volume(reserveFuel)}` },
    accessibilityLabel:
      reserveFuel === null
        ? `Gauge Curve: ${spoken}.`
        : `Gauge Curve: ${spoken}. Reserve leaves about ${volume(reserveFuel)}.`,
  };
}

/**
 * Riding Variation once there is an Economy Range: the smallest spread that
 * makes the history fit. At the 5% floor the history only shows it is that
 * small or smaller; at the 30% cap, that it is that large or larger (the
 * rest is a Conflict).
 */
export function buildRidingVariation(analytics: VehicleAnalytics): RidingVariationModel | null {
  const { stage, ridingVariation } = analytics.fuelEstimate;
  if (stage === "none" || ridingVariation === null) return null;
  const percent = Math.round(ridingVariation * 100);
  // Core returns the floor and the cap exactly when the history sits at them.
  const bound =
    ridingVariation <= RIDING_VARIATION_FLOOR
      ? " or less"
      : ridingVariation >= RIDING_VARIATION_CAP
        ? " or more"
        : null;
  return {
    text: bound ? `Your riding varies ±${percent}%${bound}` : `Your riding varies about ±${percent}%`,
    caption: "How far one Interval's economy strays from your typical one: city against highway",
    accessibilityLabel: bound
      ? `Riding Variation: your riding varies plus or minus ${percent} percent${bound}`
      : `Riding Variation: your riding varies about plus or minus ${percent} percent`,
  };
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

interface SourceLabel {
  label: string;
  accessibilityLabel: string;
}

/** Rate Sheet quotes are labelled by the kind of rate they price from. */
const RATE_KIND_LABELS: Record<LocalFuelPriceQuote["rateKind"], SourceLabel> = {
  published: { label: "PPAC", accessibilityLabel: "published by PPAC" },
  derived: { label: "Estimated", accessibilityLabel: "estimated" },
  estimated: { label: "Estimated", accessibilityLabel: "estimated" },
  manual: { label: "Checked by hand", accessibilityLabel: "checked by hand" },
};

/** Outside India the static baselines and own-Fill-Up averages keep their names. */
const NON_RATE_SHEET_LABELS: Record<
  Exclude<LocalFuelPriceQuote["source"], "rate-sheet">,
  SourceLabel
> = {
  "community-cache": { label: "Local Fill-Ups", accessibilityLabel: "from your recent Fill-Ups" },
  "regional-index": { label: "Regional estimate", accessibilityLabel: "regional estimate" },
};

function sourceLabelFor(quote: LocalFuelPriceQuote): SourceLabel {
  return quote.source === "rate-sheet"
    ? RATE_KIND_LABELS[quote.rateKind]
    : NON_RATE_SHEET_LABELS[quote.source];
}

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
    const source = sourceLabelFor(quote);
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
        sourceLabel: source.label,
        sourceAccessibilityLabel: source.accessibilityLabel,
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

/** A Rate Sheet checked more than this long ago carries a warning. */
export const RATE_SHEET_STALE_AFTER_MS = 7 * 86_400_000;

/** India Standard Time, UTC+5:30: the Rate Sheet's prices are Indian pump prices. */
const IST_OFFSET_MS = 330 * 60_000;

/** "11 Dec", or "11 Dec 2025" outside `now`'s year, as the day falls in India. */
function formatIndianDay(iso: string, now: Date): string {
  const d = new Date(Date.parse(iso) + IST_OFFSET_MS);
  const today = new Date(now.getTime() + IST_OFFSET_MS);
  const day = `${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]}`;
  return d.getUTCFullYear() === today.getUTCFullYear() ? day : `${day} ${d.getUTCFullYear()}`;
}

/** "PPAC" from a credit like "PPAC (Petroleum Planning & Analysis Cell, ...)". */
function shortSource(source: string): string {
  return source.split(" (")[0]!.trim() || source;
}

/**
 * When the Rate Sheet in use was last checked, credited to its source. Only
 * where benchmarks price from the Rate Sheet: the static baselines outside
 * India get no PPAC credit, so they get no line. A sheet checked more than
 * 7 days before `now` turns the line into a warning; it still prices the
 * benchmark.
 */
export function buildPricesCheckedLine(
  rateSheet: RateSheet,
  countryCode: string | null | undefined,
  now: Date
): PricesCheckedModel | null {
  if (!pricesFromRateSheet(countryCode)) return null;
  const date = formatIndianDay(rateSheet.checkedAt, now);
  const source = shortSource(rateSheet.source);
  const stale = now.getTime() - Date.parse(rateSheet.checkedAt) > RATE_SHEET_STALE_AFTER_MS;
  return stale
    ? {
        tone: "stale",
        text: `Prices last checked ${date}, may be out of date · Source: ${source}`,
        accessibilityLabel: `Warning: fuel prices last checked ${date}, may be out of date. Source: ${rateSheet.source}`,
      }
    : {
        tone: "fresh",
        text: `Prices checked ${date} · Source: ${source}`,
        accessibilityLabel: `Fuel prices checked ${date}. Source: ${rateSheet.source}`,
      };
}
