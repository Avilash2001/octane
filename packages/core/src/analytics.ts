import { claimedEconomyFor, economyRangeLabel, economyShiftLabel } from "./economy-label.ts";
import { computeFuelEstimate } from "./fuel-estimate.ts";
import { getFuelVariantMeta } from "./fuel-prices.ts";
import type {
  FillUp,
  FuelEstimate,
  FleetAnalytics,
  FuelVariantId,
  FuelVariantSummary,
  InsightCard,
  IntervalMetric,
  LocalFuelPriceQuote,
  LocalPriceInsight,
  MonthlySpendPoint,
  Vehicle,
  VehicleAnalytics,
} from "./types.ts";
import {
  MS_PER_DAY,
  MS_PER_HOUR,
  computeEconomyMetrics,
  formatCurrency,
  formatEconomyUnit,
  formatElapsed,
} from "./units.ts";

const NULL_ECONOMY_METRICS = { fuelEconomy: null, lPer100Km: null, kmPerLiter: null, mpg: null };

/** Live Fill-Ups in tank order: odometer, then time, then id (as the fuel estimate orders them). */
function sortFillUpsAsc(fillUps: FillUp[]): FillUp[] {
  return [...fillUps]
    .filter((f) => !f.deletedAt)
    .sort(
      (a, b) =>
        a.odometer - b.odometer ||
        Date.parse(a.loggedAt) - Date.parse(b.loggedAt) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    );
}

/** Ids of the Fill-Ups the fuel estimate kept as Full Fills. */
function keptFullFillIds(estimate: FuelEstimate): ReadonlySet<string> {
  return new Set(estimate.fullFills.filter((f) => f.used).map((f) => f.fillUpId));
}

/**
 * A Vehicle's Intervals in tank order. An Interval's own Fuel Economy (and
 * its cost per distance) is exact, and present, only when both its Fill-Ups
 * are Full Fills the fuel estimate kept; anywhere else the litres added say
 * nothing about the litres burned, so it is null.
 */
export function computeIntervals(
  vehicle: Vehicle,
  fillUps: FillUp[],
  fullFillIds: ReadonlySet<string> = keptFullFillIds(computeFuelEstimate(vehicle, fillUps, false))
): IntervalMetric[] {
  const ordered = sortFillUpsAsc(
    fillUps.filter((f) => f.vehicleId === vehicle.id)
  );
  if (ordered.length < 2) return [];

  const intervals: IntervalMetric[] = [];
  for (let i = 1; i < ordered.length; i++) {
    const prev = ordered[i - 1]!;
    const curr = ordered[i]!;

    const currTs = Date.parse(curr.loggedAt);
    const prevTs = Date.parse(prev.loggedAt);
    const elapsedMs = Math.max(0, currTs - prevTs);
    const elapsedHours = elapsedMs / MS_PER_HOUR;
    const elapsedDays = elapsedMs / MS_PER_DAY;

    const distanceDelta = Math.max(0, curr.odometer - prev.odometer);
    const pricePerUnit = curr.fuelAmount > 0 ? curr.totalCost / curr.fuelAmount : 0;

    const exact = fullFillIds.has(prev.id) && fullFillIds.has(curr.id);
    const economy = exact
      ? computeEconomyMetrics(
          distanceDelta,
          curr.fuelAmount,
          vehicle.distanceUnit,
          vehicle.volumeUnit
        )
      : NULL_ECONOMY_METRICS;

    const costPerDistance =
      exact && distanceDelta > 0 ? curr.totalCost / distanceDelta : null;
    const costPerDay = elapsedDays > 0.01 ? curr.totalCost / elapsedDays : null;
    const fuelPerDay = elapsedDays > 0.01 ? curr.fuelAmount / elapsedDays : null;

    const priceDeltaVsLocal =
      typeof curr.localBenchmarkPrice === "number" && curr.localBenchmarkPrice > 0
        ? pricePerUnit - curr.localBenchmarkPrice
        : undefined;

    intervals.push({
      fillUpId: curr.id,
      previousFillUpId: prev.id,
      loggedAt: curr.loggedAt,
      previousLoggedAt: prev.loggedAt,
      elapsedMs,
      elapsedHours,
      elapsedDays,
      distanceDelta,
      fuelAmount: curr.fuelAmount,
      totalCost: curr.totalCost,
      pricePerUnit,
      fuelEconomy: economy.fuelEconomy,
      lPer100Km: economy.lPer100Km,
      kmPerLiter: economy.kmPerLiter,
      mpg: economy.mpg,
      costPerDistance,
      costPerDay,
      fuelPerDay,
      localBenchmarkPrice: curr.localBenchmarkPrice,
      priceDeltaVsLocal,
    });
  }

  return intervals;
}

function monthLabelFromKey(monthKey: string): string {
  const [year, month] = monthKey.split("-");
  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const idx = Number(month) - 1;
  return `${monthNames[idx] ?? month} '${(year ?? "").slice(2)}`;
}

/** Spend over litres (or gallons) across these Fill-Ups; null with no fuel. */
function averagePrice(fills: readonly FillUp[]): number | null {
  const fuel = fills.reduce((sum, f) => sum + f.fuelAmount, 0);
  return fuel > 0 ? fills.reduce((sum, f) => sum + f.totalCost, 0) / fuel : null;
}

function avg(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

export function computeVehicleAnalytics(
  vehicle: Vehicle,
  fillUps: FillUp[],
  now: Date = new Date()
): VehicleAnalytics {
  const ordered = sortFillUpsAsc(
    fillUps.filter((f) => f.vehicleId === vehicle.id)
  );
  const fuelEstimate = computeFuelEstimate(vehicle, ordered);
  const intervals = computeIntervals(vehicle, ordered, keptFullFillIds(fuelEstimate));

  const totalFuelAdded = ordered.reduce((sum, f) => sum + f.fuelAmount, 0);
  const totalSpent = ordered.reduce((sum, f) => sum + f.totalCost, 0);
  const totalDistanceTracked =
    ordered.length >= 2
      ? Math.max(0, ordered[ordered.length - 1]!.odometer - ordered[0]!.odometer)
      : 0;

  const averagePricePerUnit =
    totalFuelAdded > 0 ? totalSpent / totalFuelAdded : null;

  const latestFillUp = ordered.length > 0 ? ordered[ordered.length - 1]! : null;
  const latestPricePerUnit =
    latestFillUp && latestFillUp.fuelAmount > 0
      ? latestFillUp.totalCost / latestFillUp.fuelAmount
      : null;

  const timeSinceLastFillMs = latestFillUp
    ? Math.max(0, now.getTime() - Date.parse(latestFillUp.loggedAt))
    : null;

  // Cost per distance: the price of the fuel the Economy Range covers (the
  // window's Intervals, so not its first fill) over the range itself.
  const windowPricePerUnit = averagePrice(
    ordered.slice(ordered.length - fuelEstimate.windowFillCount + 1)
  );
  const range = fuelEstimate.economyRange;
  const priced = range && windowPricePerUnit !== null ? { range, price: windowPricePerUnit } : null;
  const averageCostPerDistance = priced ? priced.price / priced.range.middle : null;
  const costPerDistanceSpan = priced
    ? { low: priced.price / priced.range.high, high: priced.price / priced.range.low }
    : null;

  const totalSpanDays =
    ordered.length >= 2
      ? Math.max(
          0,
          (Date.parse(ordered[ordered.length - 1]!.loggedAt) -
            Date.parse(ordered[0]!.loggedAt)) /
            MS_PER_DAY
        )
      : 0;

  const spendExcludingFirst = ordered
    .slice(1)
    .reduce((sum, f) => sum + f.totalCost, 0);
  const averageCostPerDay =
    totalSpanDays >= 0.5 ? spendExcludingFirst / totalSpanDays : null;

  const elapsedDaysList = intervals
    .map((iv) => iv.elapsedDays)
    .filter((d) => d > 0);
  const averageDaysBetweenFills = avg(elapsedDaysList);

  const averageSpendPerFill =
    ordered.length > 0 ? totalSpent / ordered.length : null;

  // Monthly grouping
  const monthBuckets = new Map<
    string,
    { totalSpent: number; totalFuel: number; fillCount: number }
  >();
  for (const f of ordered) {
    const monthKey = f.loggedAt.slice(0, 7);
    const curr = monthBuckets.get(monthKey) ?? {
      totalSpent: 0,
      totalFuel: 0,
      fillCount: 0,
    };
    curr.totalSpent += f.totalCost;
    curr.totalFuel += f.fuelAmount;
    curr.fillCount += 1;
    monthBuckets.set(monthKey, curr);
  }
  const spendByMonth: MonthlySpendPoint[] = [...monthBuckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, bucket]) => ({
      monthKey,
      label: monthLabelFromKey(monthKey),
      totalSpent: bucket.totalSpent,
      totalFuel: bucket.totalFuel,
      fillCount: bucket.fillCount,
      avgPricePerUnit:
        bucket.totalFuel > 0 ? bucket.totalSpent / bucket.totalFuel : 0,
    }));

  // Variant breakdown
  const variantBuckets = new Map<
    FuelVariantId,
    { fuel: number; spent: number; count: number }
  >();
  for (const f of ordered) {
    const bucket = variantBuckets.get(f.fuelVariant) ?? { fuel: 0, spent: 0, count: 0 };
    bucket.fuel += f.fuelAmount;
    bucket.spent += f.totalCost;
    bucket.count += 1;
    variantBuckets.set(f.fuelVariant, bucket);
  }
  const variantBreakdown: FuelVariantSummary[] = [...variantBuckets.entries()]
    .map(([variant, b]) => ({
      variant,
      label: getFuelVariantMeta(variant).shortLabel,
      fillCount: b.count,
      totalFuel: b.fuel,
      totalSpent: b.spent,
      avgPricePerUnit: b.fuel > 0 ? b.spent / b.fuel : 0,
    }))
    .sort((a, b) => b.totalSpent - a.totalSpent);

  // Local benchmark comparison
  const benchmarked = ordered.filter(
    (f) =>
      typeof f.localBenchmarkPrice === "number" &&
      f.localBenchmarkPrice > 0 &&
      f.fuelAmount > 0
  );
  let localPriceInsight: LocalPriceInsight | null = null;
  if (benchmarked.length > 0) {
    const benchFuel = benchmarked.reduce((s, f) => s + f.fuelAmount, 0);
    const benchUserSpend = benchmarked.reduce((s, f) => s + f.totalCost, 0);
    const benchMarketSpend = benchmarked.reduce(
      (s, f) => s + (f.localBenchmarkPrice ?? 0) * f.fuelAmount,
      0
    );
    const avgUserPricePerUnit = benchUserSpend / benchFuel;
    const avgLocalPricePerUnit = benchMarketSpend / benchFuel;
    const netSavings = benchMarketSpend - benchUserSpend;
    const percentDiff =
      avgLocalPricePerUnit > 0
        ? ((avgUserPricePerUnit - avgLocalPricePerUnit) / avgLocalPricePerUnit) *
          100
        : 0;
    localPriceInsight = {
      fillsWithBenchmark: benchmarked.length,
      avgUserPricePerUnit,
      avgLocalPricePerUnit,
      netSavings,
      percentDiff,
    };
  }

  return {
    vehicleId: vehicle.id,
    fillUpCount: ordered.length,
    totalFuelAdded,
    totalSpent,
    totalDistanceTracked,
    averagePricePerUnit,
    latestPricePerUnit,
    averageCostPerDistance,
    costPerDistanceSpan,
    averageCostPerDay,
    averageDaysBetweenFills,
    averageSpendPerFill,
    latestFillUp,
    timeSinceLastFillMs,
    intervals,
    spendByMonth,
    variantBreakdown,
    localPriceInsight,
    fuelEstimate,
  };
}

/**
 * The focused Vehicle's Economy Range card, worded as the overview words it:
 * narrow "42 km/L ± 3", wide "30–50 km/L" while learning, or at stage none
 * the Model Profile's claimed figure. No card when there is nothing to show.
 */
function economyRangeCard(vehicle: Vehicle, estimate: FuelEstimate): InsightCard | null {
  const unit = formatEconomyUnit(vehicle.distanceUnit, vehicle.volumeUnit);
  const label = economyRangeLabel(estimate, claimedEconomyFor(vehicle));
  const card = { id: "economy-range", title: "Fuel Economy", category: "efficiency" } as const;
  switch (estimate.stage) {
    case "narrow":
      return {
        ...card,
        metric: `${label.value} ${unit} ${label.spread}`,
        detail: `Typical across your last ${estimate.windowFillCount} fills on ${vehicle.name}.`,
        tone: "positive",
      };
    case "wide":
      return {
        ...card,
        metric: `${label.value} ${unit}`,
        detail: `Learning · ${estimate.windowFillCount} fills on ${vehicle.name}. A Full Fill or a gauge reading narrows it.`,
        tone: "neutral",
      };
    case "none":
      return label.note === null
        ? null
        : {
            ...card,
            metric: `${label.value} ${unit}`,
            detail: `Claimed for this model. Log Fill-Ups on ${vehicle.name} to learn its own.`,
            tone: "neutral",
          };
  }
}

/**
 * Drift ("Economy down ~12% since October: ...") as a warning, or a rise as
 * a quiet positive note; no card when the economy held steady.
 */
function economyShiftCard(estimate: FuelEstimate): InsightCard | null {
  const label = economyShiftLabel(estimate);
  if (!label) return null;
  const drift = label.kind === "drift";
  return {
    id: drift ? "drift" : "economy-rise",
    title: drift ? "Drift" : "Economy Up",
    metric: label.headline,
    detail: label.sentence,
    tone: drift ? "warning" : "positive",
    category: "efficiency",
  };
}

export function computeFleetAnalytics(params: {
  vehicles: Vehicle[];
  fillUps: FillUp[];
  activeVehicleId?: string | null;
  localQuote?: LocalFuelPriceQuote | null;
  now?: Date;
}): FleetAnalytics {
  const now = params.now ?? new Date();
  const activeVehicles = params.vehicles.filter((v) => !v.deletedAt);
  const activeFills = params.fillUps.filter((f) => !f.deletedAt);

  const currentMonthKey = now.toISOString().slice(0, 7);
  const prevMonthDate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)
  );
  const prevMonthKey = prevMonthDate.toISOString().slice(0, 7);

  let totalSpent = 0;
  let totalFuelAdded = 0;
  let totalDistanceTracked = 0;
  let activeMonthSpend = 0;
  let previousMonthSpend = 0;

  const perVehicle = activeVehicles.map((v) => {
    const va = computeVehicleAnalytics(v, activeFills, now);
    totalSpent += va.totalSpent;
    totalFuelAdded += va.totalFuelAdded;
    totalDistanceTracked += va.totalDistanceTracked;
    return { vehicle: v, analytics: va };
  });

  for (const fill of activeFills) {
    const key = fill.loggedAt.slice(0, 7);
    if (key === currentMonthKey) activeMonthSpend += fill.totalCost;
    else if (key === prevMonthKey) previousMonthSpend += fill.totalCost;
  }

  const monthSpendChangePct =
    previousMonthSpend > 0
      ? ((activeMonthSpend - previousMonthSpend) / previousMonthSpend) * 100
      : null;

  const insights: InsightCard[] = [];
  const focused =
    perVehicle.find((x) => x.vehicle.id === params.activeVehicleId) ??
    perVehicle[0];

  if (focused) {
    const { vehicle, analytics } = focused;

    const economyCard = economyRangeCard(vehicle, analytics.fuelEstimate);
    if (economyCard) insights.push(economyCard);
    const shiftCard = economyShiftCard(analytics.fuelEstimate);
    if (shiftCard) insights.push(shiftCard);

    if (
      analytics.timeSinceLastFillMs !== null &&
      analytics.averageDaysBetweenFills !== null
    ) {
      const elapsedDays = analytics.timeSinceLastFillMs / MS_PER_DAY;
      const dueSoon = elapsedDays >= analytics.averageDaysBetweenFills * 0.85;
      insights.push({
        id: "cadence",
        title: dueSoon ? "Refuel Window Near" : "Fill-Up Cadence",
        metric: formatElapsed(analytics.timeSinceLastFillMs),
        detail: `Elapsed since last fill-up (avg every ${analytics.averageDaysBetweenFills.toFixed(1)} days).`,
        tone: dueSoon ? "warning" : "neutral",
        category: "cadence",
      });
    }

    if (
      params.localQuote &&
      analytics.latestPricePerUnit !== null &&
      params.localQuote.pricePerDisplayUnit > 0
    ) {
      const diffPct =
        ((analytics.latestPricePerUnit -
          params.localQuote.pricePerDisplayUnit) /
          params.localQuote.pricePerDisplayUnit) *
        100;
      const cheaper = diffPct <= 0;
      insights.push({
        id: "local-price",
        title: cheaper ? "Beating Local Pump Avg" : "Above Local Pump Avg",
        metric: `${cheaper ? "" : "+"}${diffPct.toFixed(1)}%`,
        detail: `Last pump ${formatCurrency(analytics.latestPricePerUnit, vehicle.currency)}/${vehicle.volumeUnit} vs ${formatCurrency(params.localQuote.pricePerDisplayUnit, params.localQuote.currency)}/${vehicle.volumeUnit} in ${params.localQuote.regionLabel}.`,
        tone: cheaper ? "positive" : "warning",
        category: "pricing",
      });
    }
  }

  if (perVehicle.length > 1) {
    const topSpender = [...perVehicle].sort(
      (a, b) => b.analytics.totalSpent - a.analytics.totalSpent
    )[0];
    if (topSpender && topSpender.analytics.totalSpent > 0) {
      insights.push({
        id: "fleet-top-spender",
        title: "Highest Fleet Spend",
        metric: topSpender.vehicle.name,
        detail: `${formatCurrency(topSpender.analytics.totalSpent, topSpender.vehicle.currency)} across ${topSpender.analytics.fillUpCount} fill-ups.`,
        tone: "neutral",
        category: "fleet",
      });
    }
  }

  return {
    totalVehicles: activeVehicles.length,
    totalFillUps: activeFills.length,
    totalSpent,
    totalFuelAdded,
    totalDistanceTracked,
    activeMonthSpend,
    previousMonthSpend,
    monthSpendChangePct,
    insights,
  };
}
