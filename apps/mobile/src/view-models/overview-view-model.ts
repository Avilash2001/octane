/**
 * Pure Overview (Vault Deck) view-model: turns Vehicles, Fill-Ups and analytics
 * into display-ready Vehicle Passes, the telemetry strip and the Fill-Up ledger.
 * No React Native imports, so it runs directly under `node --test`.
 */
import {
  formatCurrency,
  formatEconomyUnit,
  formatElapsed,
  getFuelVariantMeta,
  type FillUp,
  type LocalFuelPriceQuote,
  type Vehicle,
  type VehicleAnalytics,
} from "@octane/core";
import {
  resolveMetallicFinish,
  type MetallicFinish,
} from "../theme/metallic-finishes.ts";

const PLACEHOLDER = "--";

export interface VehiclePassModel {
  vehicleId: string;
  name: string;
  subtitle: string | null;
  finish: MetallicFinish;
  fuelVariantLabel: string;
  economyValue: string;
  economyUnit: string;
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
  /** Fuel economy of the Interval that ends at this Fill-Up. */
  intervalEconomyLabel: string | null;
  dateLabel: string;
}

/** Full odometer reading (never abbreviated), grouped per the Vehicle's locale. */
function formatOdometer(odometer: number, vehicle: Vehicle): string {
  const locale = vehicle.currency.toUpperCase() === "INR" ? "en-IN" : "en-US";
  const reading = Math.round(odometer).toLocaleString(locale);
  return `${reading} ${vehicle.distanceUnit}`;
}

function pluralizeFillUps(count: number): string {
  if (count === 0) return "No Fill-Ups yet";
  return count === 1 ? "1 Fill-Up" : `${count} Fill-Ups`;
}

export function buildVehiclePasses(
  vehicles: readonly Vehicle[],
  analyticsByVehicleId: Readonly<Record<string, VehicleAnalytics | undefined>>,
  activeVehicleId: string | null
): VehiclePassModel[] {
  return vehicles.map((vehicle) => {
    const stats = analyticsByVehicleId[vehicle.id];
    const economy = stats?.averageFuelEconomy ?? null;
    const elapsedMs = stats?.timeSinceLastFillMs ?? null;
    const latest = stats?.latestFillUp ?? null;

    return {
      vehicleId: vehicle.id,
      name: vehicle.name,
      subtitle: vehicle.makeModel ?? (vehicle.year ? String(vehicle.year) : null),
      finish: resolveMetallicFinish(vehicle.accentColor),
      fuelVariantLabel: getFuelVariantMeta(vehicle.defaultFuelVariant).shortLabel,
      economyValue: economy !== null ? economy.toFixed(1) : PLACEHOLDER,
      economyUnit: formatEconomyUnit(vehicle.distanceUnit, vehicle.volumeUnit),
      elapsedLabel: elapsedMs !== null ? `${formatElapsed(elapsedMs)} ago` : null,
      odometerLabel: latest ? formatOdometer(latest.odometer, vehicle) : null,
      fillUpCountLabel: pluralizeFillUps(stats?.fillUpCount ?? 0),
      isActive: vehicle.id === activeVehicleId,
    };
  });
}

/**
 * Quotes are cached per Fuel Variant and their `pricePerDisplayUnit` follows
 * whichever Vehicle refreshed them, so price explicitly in this Vehicle's unit.
 */
function benchmarkPriceFor(vehicle: Vehicle, quote: LocalFuelPriceQuote): number {
  return vehicle.volumeUnit === "gal" ? quote.pricePerGallon : quote.pricePerLiter;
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
        ? `${formatCurrency(benchmarkPriceFor(vehicle, localQuote), localQuote.currency)}/${vehicle.volumeUnit}`
        : PLACEHOLDER,
      tone: "emerald",
    },
    {
      key: "costPerDistance",
      label: `Cost / ${vehicle.distanceUnit}`,
      value:
        analytics.averageCostPerDistance !== null
          ? formatCurrency(analytics.averageCostPerDistance, vehicle.currency, 2)
          : PLACEHOLDER,
      tone: "accent",
    },
  ];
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
      const economy = intervalByFillUpId.get(f.id)?.fuelEconomy ?? null;
      return {
        id: f.id,
        fuelVariantLabel: variant.shortLabel,
        fuelVariantColor: variant.accentColor,
        volumeLabel: `${f.fuelAmount.toFixed(1)} ${vehicle.volumeUnit}`,
        pumpUnitPriceLabel:
          f.fuelAmount > 0
            ? `${formatCurrency(f.totalCost / f.fuelAmount, vehicle.currency)}/${vehicle.volumeUnit}`
            : PLACEHOLDER,
        odometerLabel: formatOdometer(f.odometer, vehicle),
        totalCostLabel: formatCurrency(f.totalCost, vehicle.currency),
        intervalEconomyLabel:
          economy !== null ? `${economy.toFixed(1)} ${economyUnit}` : null,
        dateLabel: formatLocalDate(f.loggedAt),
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
