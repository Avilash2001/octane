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

/**
 * A Vehicle's fuel gauge: a bar gauge with its number of bars, or a needle
 * gauge, read in eighths.
 */
export type Gauge = { type: "bars"; barCount: number } | { type: "needle" };

export type GaugeType = Gauge["type"];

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
  /** The fuel gauge; null (or nothing) when it isn't set. */
  gauge?: Gauge | null;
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

/**
 * How sure the Economy Range is: none (no honest range yet), wide (its
 * half-width is over 15% of its middle: "30–50 km/L, learning") or narrow
 * ("42 km/L ± 3").
 */
export type EconomyStage = "none" | "wide" | "narrow";

/** The Economy Range, in the Vehicle's economy unit (km/L, MPG, ...). */
export interface EconomyRange {
  low: number;
  high: number;
  /** Halfway between low and high. */
  middle: number;
  /** Half of high − low: the "± 3" of "42 km/L ± 3". */
  halfWidth: number;
}

/** A Fill-Up the fuel estimate treats as a Full Fill. */
export interface FullFillUse {
  fillUpId: string;
  /** user: the Fill-Up says "full". guess: unknown, guessed from its amounts. */
  source: "user" | "guess";
  /** False when the history didn't fit it and the solve treated it as partial. */
  used: boolean;
}

/**
 * Which way a Conflict failed. burned_more_than_held: the distance needs more
 * fuel than the tank held and was added. added_more_than_room: more fuel was
 * added than the tank had room for.
 */
export type ConflictDirection = "burned_more_than_held" | "added_more_than_room";

/** What usually causes a Conflict, for hints in the app. */
export type ConflictCause =
  | "fill_not_logged"
  | "odometer_too_high"
  | "odometer_too_low"
  | "wrong_full_fill"
  | "tank_capacity_too_small";

/**
 * A history that no Riding Variation up to the cap explains (ADR 0004). The
 * solve breaks the chain at the Interval ending at this Fill-Up (the tank
 * level after it is unknown again) and carries on.
 */
export interface Conflict {
  /** The Fill-Up that ends the Interval that doesn't fit. */
  fillUpId: string;
  direction: ConflictDirection;
  /** Most likely first. */
  likelyCauses: ConflictCause[];
}

/**
 * The fuel-estimate section of a Vehicle's analytics (ADR 0004), re-solved
 * from the whole history on every call.
 */
export interface FuelEstimate {
  /** Null at stage none. */
  economyRange: EconomyRange | null;
  stage: EconomyStage;
  /** Fill-Ups in the window: the last 90 days, or the last 8 Fill-Ups if more. */
  windowFillCount: number;
  /** Riding Variation as a share (0.05–0.30); null when nothing was solved. */
  ridingVariation: number | null;
  /** The larger of the entered Tank Capacity and the largest fill; null with no capacity. */
  effectiveTankCapacity: number | null;
  /** Every Fill-Up treated as a Full Fill, in tank order. */
  fullFills: FullFillUse[];
  /** Where the chain was broken because the history didn't fit, in tank order. */
  conflicts: Conflict[];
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
  fuelEstimate: FuelEstimate;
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
