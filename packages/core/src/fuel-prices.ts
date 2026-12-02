import type {
  FuelVariantId,
  FuelVariantMeta,
  LocalFuelPriceQuote,
  VolumeUnit,
} from "./types.ts";
import { LITERS_PER_GALLON, convertPricePerLiter } from "./units.ts";

export const FUEL_VARIANTS: readonly FuelVariantMeta[] = [
  {
    id: "regular_87",
    label: "Regular Unleaded (87)",
    shortLabel: "Regular 87",
    gradeTag: "87",
    category: "petrol",
    relativePriceFactor: 1.0,
    accentColor: "#F59E0B",
  },
  {
    id: "midgrade_89",
    label: "Midgrade (89)",
    shortLabel: "Midgrade 89",
    gradeTag: "89",
    category: "petrol",
    relativePriceFactor: 1.11,
    accentColor: "#FB923C",
  },
  {
    id: "premium_91",
    label: "Premium (91)",
    shortLabel: "Premium 91",
    gradeTag: "91",
    category: "petrol",
    relativePriceFactor: 1.22,
    accentColor: "#F97316",
  },
  {
    id: "premium_93",
    label: "Super Premium (93)",
    shortLabel: "Super 93",
    gradeTag: "93",
    category: "petrol",
    relativePriceFactor: 1.28,
    accentColor: "#EF4444",
  },
  {
    id: "ron_95",
    label: "Petrol RON 95",
    shortLabel: "RON 95",
    gradeTag: "95",
    category: "petrol",
    relativePriceFactor: 1.04,
    accentColor: "#F59E0B",
  },
  {
    id: "ron_98",
    label: "Petrol RON 98",
    shortLabel: "RON 98",
    gradeTag: "98",
    category: "petrol",
    relativePriceFactor: 1.18,
    accentColor: "#F97316",
  },
  {
    id: "e10",
    label: "E10 / Petrol Blend",
    shortLabel: "E10",
    gradeTag: "E10",
    category: "ethanol",
    relativePriceFactor: 0.96,
    accentColor: "#10B981",
  },
  {
    id: "e85",
    label: "E85 Flex Fuel",
    shortLabel: "E85",
    gradeTag: "E85",
    category: "ethanol",
    relativePriceFactor: 0.81,
    accentColor: "#14B8A6",
  },
  {
    id: "diesel",
    label: "Ultra-Low Sulfur Diesel",
    shortLabel: "Diesel",
    gradeTag: "DSL",
    category: "diesel",
    relativePriceFactor: 1.07,
    accentColor: "#38BDF8",
  },
  {
    id: "cng",
    label: "Compressed Natural Gas",
    shortLabel: "CNG",
    gradeTag: "CNG",
    category: "gas",
    relativePriceFactor: 0.72,
    accentColor: "#A78BFA",
  },
] as const;

const VARIANT_MAP = new Map<FuelVariantId, FuelVariantMeta>(
  FUEL_VARIANTS.map((v) => [v.id, v])
);

export function getFuelVariantMeta(id: FuelVariantId): FuelVariantMeta {
  return VARIANT_MAP.get(id) ?? FUEL_VARIANTS[0]!;
}

interface RegionalBaseline {
  countryCode: string;
  regionLabel: string;
  currency: string;
  /** Baseline regular petrol price per liter in local currency. */
  basePetrolPerLiter: number;
}

const REGIONAL_BASELINES: Record<string, RegionalBaseline> = {
  US: {
    countryCode: "US",
    regionLabel: "United States",
    currency: "USD",
    basePetrolPerLiter: 0.89, // ~$3.37/gal
  },
  CA: {
    countryCode: "CA",
    regionLabel: "Canada",
    currency: "CAD",
    basePetrolPerLiter: 1.56,
  },
  IN: {
    countryCode: "IN",
    regionLabel: "India",
    currency: "INR",
    basePetrolPerLiter: 96.5,
  },
  GB: {
    countryCode: "GB",
    regionLabel: "United Kingdom",
    currency: "GBP",
    basePetrolPerLiter: 1.41,
  },
  DE: {
    countryCode: "DE",
    regionLabel: "Germany",
    currency: "EUR",
    basePetrolPerLiter: 1.74,
  },
  FR: {
    countryCode: "FR",
    regionLabel: "France",
    currency: "EUR",
    basePetrolPerLiter: 1.78,
  },
  AU: {
    countryCode: "AU",
    regionLabel: "Australia",
    currency: "AUD",
    basePetrolPerLiter: 1.88,
  },
  AE: {
    countryCode: "AE",
    regionLabel: "United Arab Emirates",
    currency: "AED",
    basePetrolPerLiter: 2.74,
  },
  SG: {
    countryCode: "SG",
    regionLabel: "Singapore",
    currency: "SGD",
    basePetrolPerLiter: 2.79,
  },
  JP: {
    countryCode: "JP",
    regionLabel: "Japan",
    currency: "JPY",
    basePetrolPerLiter: 175,
  },
};

const DEFAULT_BASELINE: RegionalBaseline = REGIONAL_BASELINES.US!;

/**
 * Resolves an estimated or cached local benchmark price for a fuel variant.
 * Allows external live API overrides while guaranteeing offline / zero-key resilience.
 */
export function resolveLocalFuelPriceQuote(params: {
  variant: FuelVariantId;
  countryCode?: string | null;
  regionLabel?: string | null;
  volumeUnit: VolumeUnit;
  targetCurrency?: string;
  livePricePerLiter?: number | null;
  source?: LocalFuelPriceQuote["source"];
  now?: Date;
}): LocalFuelPriceQuote {
  const code = (params.countryCode ?? "US").toUpperCase();
  const baseline = REGIONAL_BASELINES[code] ?? DEFAULT_BASELINE;
  const meta = getFuelVariantMeta(params.variant);

  const pricePerLiter =
    params.livePricePerLiter && params.livePricePerLiter > 0
      ? params.livePricePerLiter
      : baseline.basePetrolPerLiter * meta.relativePriceFactor;

  const pricePerGallon = pricePerLiter * LITERS_PER_GALLON;
  const pricePerDisplayUnit = convertPricePerLiter(
    pricePerLiter,
    params.volumeUnit
  );

  return {
    variant: params.variant,
    pricePerLiter: Number(pricePerLiter.toFixed(3)),
    pricePerGallon: Number(pricePerGallon.toFixed(3)),
    pricePerDisplayUnit: Number(pricePerDisplayUnit.toFixed(3)),
    currency: params.targetCurrency ?? baseline.currency,
    regionLabel: params.regionLabel?.trim() || baseline.regionLabel,
    countryCode: baseline.countryCode,
    source: params.source ?? (params.livePricePerLiter ? "live-api" : "regional-index"),
    confidence: params.livePricePerLiter ? "high" : "estimated",
    updatedAt: (params.now ?? new Date()).toISOString(),
  };
}

/**
 * Fetches live US national/regional retail gasoline/diesel benchmarks from US EIA
 * public open data or falls back cleanly to regional baseline index.
 */
export async function fetchLocationFuelPrice(params: {
  variant: FuelVariantId;
  countryCode?: string | null;
  regionLabel?: string | null;
  volumeUnit: VolumeUnit;
  targetCurrency?: string;
  communityAveragePerLiter?: number | null;
  fetchImpl?: typeof fetch;
}): Promise<LocalFuelPriceQuote> {
  const code = (params.countryCode ?? "US").toUpperCase();

  // If we have a recent community/user local station price in the same area, prefer it as community-cache
  if (
    params.communityAveragePerLiter &&
    params.communityAveragePerLiter > 0
  ) {
    return resolveLocalFuelPriceQuote({
      variant: params.variant,
      countryCode: code,
      regionLabel: params.regionLabel,
      volumeUnit: params.volumeUnit,
      targetCurrency: params.targetCurrency,
      livePricePerLiter: params.communityAveragePerLiter,
      source: "community-cache",
    });
  }

  // Optional open benchmark check for US via EIA open demo or fallback cleanly
  const fetcher = params.fetchImpl ?? globalThis.fetch;
  if (code === "US" && typeof fetcher === "function") {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);
      const res = await fetcher(
        "https://api.eia.gov/v2/petroleum/pri/gnd/data/?api_key=DEMO_KEY&frequency=weekly&data[0]=value&facets[area][]=NUS&sort[0][column]=period&sort[0][direction]=desc&length=6",
        { signal: controller.signal }
      );
      clearTimeout(timeout);

      if (res.ok) {
        const json = (await res.json()) as {
          response?: { data?: Array<{ product?: string; value?: number }> };
        };
        const rows = json?.response?.data ?? [];
        const targetProduct =
          params.variant === "diesel"
            ? "EPD2D"
            : params.variant === "premium_91" || params.variant === "premium_93"
              ? "EPMR"
              : "EPM0";
        const matched = rows.find(
          (r) =>
            r.product === targetProduct &&
            typeof r.value === "number" &&
            r.value > 0
        );
        if (matched?.value) {
          const basePerLiter = matched.value / LITERS_PER_GALLON;
          const multiplier =
            params.variant === "premium_91" || params.variant === "premium_93"
              ? 1.18
              : 1.0;
          return resolveLocalFuelPriceQuote({
            variant: params.variant,
            countryCode: code,
            regionLabel: params.regionLabel ?? "United States",
            volumeUnit: params.volumeUnit,
            targetCurrency: params.targetCurrency ?? "USD",
            livePricePerLiter: basePerLiter * multiplier,
            source: "live-api",
          });
        }
      }
    } catch {
      // Network offline or rate-limited; fall back smoothly to regional index
    }
  }

  return resolveLocalFuelPriceQuote({
    variant: params.variant,
    countryCode: code,
    regionLabel: params.regionLabel,
    volumeUnit: params.volumeUnit,
    targetCurrency: params.targetCurrency,
    source: "regional-index",
  });
}
