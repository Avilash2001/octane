export type FuelVariantId =
  | "petrol_normal"
  | "petrol_xp95"
  | "petrol_xp100"
  | "diesel_normal"
  | "diesel_premium"
  | "cng"
  | "e20"
  // Legacy / international aliases kept for backward compatibility
  | "regular_87"
  | "midgrade_89"
  | "premium_91"
  | "premium_93"
  | "ron_95"
  | "ron_98"
  | "diesel"
  | "e10"
  | "e85";

export type VolumeUnit = "L" | "gal";
export type DistanceUnit = "km" | "mi";

/**
 * Whether a Fill-Up left the tank full. A Fill-Up stores null (or nothing)
 * when it isn't known, as for one logged before Octane asked.
 */
export type FullFill = "full" | "partial";

/**
 * A Gauge Reading: how many marks the fuel gauge showed just before fuelling
 * (0 up to the Vehicle's mark count), or "reserve" below its last mark. It is
 * the same value however it was captured.
 */
export type GaugeReading = number | "reserve";

/** A bar gauge counts its bars; a needle gauge is read in eighths. */
export type GaugeType = "bars" | "needle";

export interface FuelVariantMeta {
  id: FuelVariantId;
  label: string;
  shortLabel: string;
  gradeTag: string;
  pumpExamples: string;
  category: "petrol" | "diesel" | "ethanol" | "gas";
  /** Relative price multiplier vs standard fuel baseline when live city rate isn't separate. */
  relativePriceFactor: number;
  accentColor: string;
}

export interface Vehicle {
  id: string;
  name: string;
  makeModel?: string;
  year?: number;
  licensePlate?: string;
  distanceUnit: DistanceUnit;
  volumeUnit: VolumeUnit;
  currency: string;
  defaultFuelVariant: FuelVariantId;
  tankCapacity?: number;
  /** The fuel gauge's kind; null (or nothing) when it isn't set. */
  gaugeType?: GaugeType | null;
  /** How many bars a `bars` gauge has; null for a needle or no gauge. */
  gaugeBarCount?: number | null;
  accentColor: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  /**
   * Local Change Marker: when this device last added, edited or deleted the
   * record, by its own clock. Device-only, never synced: a record only pulled
   * from the cloud has none, or keeps this device's earlier one. An Erase Point
   * keeps only records whose marker is later than the device's last sync
   * (ADR 0002). `updatedAt` stays the last-write-wins time (ADR 0001).
   */
  localChangedAt?: string | null;
}

export interface FillUp {
  id: string;
  vehicleId: string;
  fuelAmount: number;
  totalCost: number;
  odometer: number;
  fuelVariant: FuelVariantId;
  /** Automatic timestamp captured at addition (or user-adjusted ISO timestamp). */
  loggedAt: string;
  stationName?: string;
  locationLabel?: string;
  countryCode?: string;
  latitude?: number;
  longitude?: number;
  /** Market unit price (in vehicle's volume unit & currency) captured at fill-up time. */
  localBenchmarkPrice?: number;
  notes?: string;
  /** Whether this fill left the tank full; null (or nothing) when unknown. */
  fullFill?: FullFill | null;
  /** The Gauge Reading just before fuelling; null (or nothing) when none. */
  gaugeReading?: GaugeReading | null;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  /**
   * Local Change Marker: when this device last added, edited or deleted the
   * record, by its own clock. Device-only, never synced: a record only pulled
   * from the cloud has none, or keeps this device's earlier one. An Erase Point
   * keeps only records whose marker is later than the device's last sync
   * (ADR 0002). `updatedAt` stays the last-write-wins time (ADR 0001).
   */
  localChangedAt?: string | null;
}

export interface IntervalMetric {
  fillUpId: string;
  previousFillUpId: string;
  loggedAt: string;
  previousLoggedAt: string;
  elapsedMs: number;
  elapsedHours: number;
  elapsedDays: number;
  distanceDelta: number;
  fuelAmount: number;
  totalCost: number;
  pricePerUnit: number;
  /** Primary display economy: km/L (metric) or MPG (imperial). */
  fuelEconomy: number | null;
  lPer100Km: number | null;
  kmPerLiter: number | null;
  mpg: number | null;
  costPerDistance: number | null;
  costPerDay: number | null;
  fuelPerDay: number | null;
  localBenchmarkPrice?: number;
  /** Negative means user paid less than local benchmark; positive means more. */
  priceDeltaVsLocal?: number;
}

export interface MonthlySpendPoint {
  monthKey: string; // YYYY-MM
  label: string;
  totalSpent: number;
  totalFuel: number;
  fillCount: number;
  avgPricePerUnit: number;
}

export interface FuelVariantSummary {
  variant: FuelVariantId;
  label: string;
  fillCount: number;
  totalFuel: number;
  totalSpent: number;
  avgPricePerUnit: number;
  avgEconomy: number | null;
}

export interface LocalPriceInsight {
  fillsWithBenchmark: number;
  avgUserPricePerUnit: number;
  avgLocalPricePerUnit: number;
  netSavings: number; // positive = saved money vs local benchmark
  percentDiff: number;
}

export interface VehicleAnalytics {
  vehicleId: string;
  fillUpCount: number;
  totalFuelAdded: number;
  totalSpent: number;
  totalDistanceTracked: number;
  averagePricePerUnit: number | null;
  latestPricePerUnit: number | null;
  averageFuelEconomy: number | null;
  recentFuelEconomy: number | null;
  economyTrendPct: number | null;
  bestFuelEconomy: number | null;
  averageCostPerDistance: number | null;
  averageCostPerDay: number | null;
  averageDaysBetweenFills: number | null;
  averageSpendPerFill: number | null;
  latestFillUp: FillUp | null;
  /** Time elapsed since the most recent refueling entry. */
  timeSinceLastFillMs: number | null;
  intervals: IntervalMetric[];
  spendByMonth: MonthlySpendPoint[];
  variantBreakdown: FuelVariantSummary[];
  localPriceInsight: LocalPriceInsight | null;
}

export interface InsightCard {
  id: string;
  title: string;
  metric: string;
  detail: string;
  tone: "positive" | "warning" | "neutral";
  category: "efficiency" | "pricing" | "cadence" | "fleet";
}

export interface FleetAnalytics {
  totalVehicles: number;
  totalFillUps: number;
  totalSpent: number;
  totalFuelAdded: number;
  totalDistanceTracked: number;
  activeMonthSpend: number;
  previousMonthSpend: number;
  monthSpendChangePct: number | null;
  insights: InsightCard[];
}

/**
 * Where a Local Benchmark Price came from: a Rate Sheet kind (Published,
 * Derived, Manual) for normal petrol, normal diesel and CNG, or Estimated for
 * the multiplier grades, the India average and every non-Rate-Sheet price.
 */
export type QuoteRateKind = "published" | "derived" | "manual" | "estimated";

export interface LocalFuelPriceQuote {
  variant: FuelVariantId;
  pricePerLiter: number;
  pricePerGallon: number;
  pricePerDisplayUnit: number;
  currency: string;
  regionLabel: string;
  countryCode: string;
  /**
   * rate-sheet: the Rate Sheet (India). regional-index: a static country
   * baseline. community-cache: the user's own recent Fill-Ups (outside India).
   */
  source: "rate-sheet" | "regional-index" | "community-cache";
  rateKind: QuoteRateKind;
  /** When the rate was last set (midnight UTC of its date for Rate Sheet prices). */
  updatedAt: string;
}
