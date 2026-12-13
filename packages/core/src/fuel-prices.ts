import type {
  FuelVariantId,
  FuelVariantMeta,
  LocalFuelPriceQuote,
  VolumeUnit,
} from "./types.ts";
import { LITERS_PER_GALLON, convertPricePerLiter } from "./units.ts";

/**
 * India-first fuel grades seen across IndianOil (IOCL), Bharat Petroleum (BPCL),
 * Hindustan Petroleum (HPCL), Shell India, Jio-bp, and Nayara stations.
 */
export const FUEL_VARIANTS: readonly FuelVariantMeta[] = [
  {
    id: "petrol_normal",
    label: "Petrol (Normal)",
    shortLabel: "Petrol",
    gradeTag: "91",
    pumpExamples: "IOCL / BPCL / HPCL Normal",
    category: "petrol",
    relativePriceFactor: 1.0,
    accentColor: "#F59E0B",
  },
  {
    id: "petrol_xp95",
    label: "XP95 / Speed / Power 95",
    shortLabel: "XP95 / Speed",
    gradeTag: "95",
    pumpExamples: "IOCL XP95, BPCL Speed, HP Power95, Shell V-Power",
    category: "petrol",
    relativePriceFactor: 1.072,
    accentColor: "#FB923C",
  },
  {
    id: "petrol_xp100",
    label: "XP100 / Power 100",
    shortLabel: "XP100 / 100",
    gradeTag: "100",
    pumpExamples: "IOCL XP100, HPCL Power100",
    category: "petrol",
    relativePriceFactor: 1.56,
    accentColor: "#EF4444",
  },
  {
    id: "diesel_normal",
    label: "Diesel (Normal)",
    shortLabel: "Diesel",
    gradeTag: "DSL",
    pumpExamples: "Standard High-Speed Diesel",
    category: "diesel",
    relativePriceFactor: 0.91,
    accentColor: "#38BDF8",
  },
  {
    id: "diesel_premium",
    label: "XtraGreen / Turbojet Diesel",
    shortLabel: "Premium Diesel",
    gradeTag: "DSL+",
    pumpExamples: "IOCL XtraGreen, HP Turbojet, BPCL Hi-Speed",
    category: "diesel",
    relativePriceFactor: 0.945,
    accentColor: "#0EA5E9",
  },
  {
    id: "cng",
    label: "CNG (Compressed Natural Gas)",
    shortLabel: "CNG",
    gradeTag: "CNG",
    pumpExamples: "IGL / MGL / Adani Total CNG (per kg)",
    category: "gas",
    relativePriceFactor: 0.79,
    accentColor: "#A78BFA",
  },
  {
    id: "e20",
    label: "E20 Ethanol Blend",
    shortLabel: "E20",
    gradeTag: "E20",
    pumpExamples: "20% Ethanol Blended Petrol",
    category: "ethanol",
    relativePriceFactor: 0.97,
    accentColor: "#10B981",
  },
] as const;

const LEGACY_ALIASES: Partial<Record<FuelVariantId, FuelVariantMeta>> = {
  regular_87: FUEL_VARIANTS[0],
  midgrade_89: FUEL_VARIANTS[1],
  premium_91: FUEL_VARIANTS[1],
  premium_93: FUEL_VARIANTS[2],
  ron_95: FUEL_VARIANTS[1],
  ron_98: FUEL_VARIANTS[2],
  diesel: FUEL_VARIANTS[3],
  e10: FUEL_VARIANTS[6],
  e85: FUEL_VARIANTS[6],
};

const VARIANT_MAP = new Map<FuelVariantId, FuelVariantMeta>(
  FUEL_VARIANTS.map((v) => [v.id, v])
);

export function getFuelVariantMeta(id: FuelVariantId): FuelVariantMeta {
  return VARIANT_MAP.get(id) ?? LEGACY_ALIASES[id] ?? FUEL_VARIANTS[0]!;
}

export interface IndianCityFuelRate {
  city: string;
  state: string;
  petrolPerLiter: number;
  dieselPerLiter: number;
  cngPerKg: number;
}

/**
 * Representative Indian retail fuel pump rates (INR/L for petrol & diesel, INR/kg for CNG).
 */
export const INDIAN_CITY_FUEL_RATES: readonly IndianCityFuelRate[] = [
  { city: "Delhi", state: "Delhi", petrolPerLiter: 94.77, dieselPerLiter: 87.67, cngPerKg: 75.09 },
  { city: "Mumbai", state: "Maharashtra", petrolPerLiter: 103.50, dieselPerLiter: 90.03, cngPerKg: 77.00 },
  { city: "Bengaluru", state: "Karnataka", petrolPerLiter: 102.92, dieselPerLiter: 89.02, cngPerKg: 82.50 },
  { city: "Chennai", state: "Tamil Nadu", petrolPerLiter: 100.80, dieselPerLiter: 92.39, cngPerKg: 84.00 },
  { city: "Hyderabad", state: "Telangana", petrolPerLiter: 107.46, dieselPerLiter: 95.70, cngPerKg: 90.00 },
  { city: "Kolkata", state: "West Bengal", petrolPerLiter: 105.01, dieselPerLiter: 91.82, cngPerKg: 82.00 },
  { city: "Pune", state: "Maharashtra", petrolPerLiter: 104.04, dieselPerLiter: 90.57, cngPerKg: 87.00 },
  { city: "Ahmedabad", state: "Gujarat", petrolPerLiter: 94.49, dieselPerLiter: 90.17, cngPerKg: 76.98 },
  { city: "Jaipur", state: "Rajasthan", petrolPerLiter: 104.72, dieselPerLiter: 90.21, cngPerKg: 84.50 },
  { city: "Chandigarh", state: "Chandigarh", petrolPerLiter: 94.30, dieselPerLiter: 82.45, cngPerKg: 82.00 },
  { city: "Kochi", state: "Kerala", petrolPerLiter: 105.61, dieselPerLiter: 94.61, cngPerKg: 85.00 },
  { city: "Lucknow", state: "Uttar Pradesh", petrolPerLiter: 94.69, dieselPerLiter: 87.81, cngPerKg: 85.00 },
  { city: "Gurugram", state: "Haryana", petrolPerLiter: 95.19, dieselPerLiter: 88.05, cngPerKg: 81.62 },
  { city: "Noida", state: "Uttar Pradesh", petrolPerLiter: 94.87, dieselPerLiter: 88.01, cngPerKg: 84.70 },
];

const INDIA_DEFAULT_RATE: IndianCityFuelRate = {
  city: "India",
  state: "National Avg",
  petrolPerLiter: 99.50,
  dieselPerLiter: 89.80,
  cngPerKg: 81.50,
};

/**
 * The Indian city whose pump rates price a region label: a city named in the
 * label wins over a state match, so "Pune, Maharashtra" resolves to Pune, not
 * Mumbai; a state-only label falls back to that state's listed city.
 */
export function matchIndianCityRate(regionLabel?: string | null): IndianCityFuelRate | null {
  if (!regionLabel) return null;
  const lower = regionLabel.toLowerCase();
  if (lower.includes("bangalore")) {
    return INDIAN_CITY_FUEL_RATES.find((c) => c.city === "Bengaluru") ?? null;
  }
  if (lower.includes("new delhi") || lower.includes("delhi")) {
    return INDIAN_CITY_FUEL_RATES.find((c) => c.city === "Delhi") ?? null;
  }
  if (lower.includes("gurgaon") || lower.includes("gurugram")) {
    return INDIAN_CITY_FUEL_RATES.find((c) => c.city === "Gurugram") ?? null;
  }
  return (
    INDIAN_CITY_FUEL_RATES.find((c) => lower.includes(c.city.toLowerCase())) ??
    INDIAN_CITY_FUEL_RATES.find((c) => lower.includes(c.state.toLowerCase())) ??
    null
  );
}

interface RegionalBaseline {
  countryCode: string;
  regionLabel: string;
  currency: string;
  basePetrolPerLiter: number;
  baseDieselPerLiter: number;
  baseCngPerUnit: number;
}

const REGIONAL_BASELINES: Record<string, RegionalBaseline> = {
  IN: {
    countryCode: "IN",
    regionLabel: "India (Avg)",
    currency: "INR",
    basePetrolPerLiter: INDIA_DEFAULT_RATE.petrolPerLiter,
    baseDieselPerLiter: INDIA_DEFAULT_RATE.dieselPerLiter,
    baseCngPerUnit: INDIA_DEFAULT_RATE.cngPerKg,
  },
  US: {
    countryCode: "US",
    regionLabel: "United States",
    currency: "USD",
    basePetrolPerLiter: 0.89,
    baseDieselPerLiter: 0.96,
    baseCngPerUnit: 0.72,
  },
  AE: {
    countryCode: "AE",
    regionLabel: "United Arab Emirates",
    currency: "AED",
    basePetrolPerLiter: 2.74,
    baseDieselPerLiter: 2.86,
    baseCngPerUnit: 2.1,
  },
  SG: {
    countryCode: "SG",
    regionLabel: "Singapore",
    currency: "SGD",
    basePetrolPerLiter: 2.79,
    baseDieselPerLiter: 2.55,
    baseCngPerUnit: 2.0,
  },
  GB: {
    countryCode: "GB",
    regionLabel: "United Kingdom",
    currency: "GBP",
    basePetrolPerLiter: 1.41,
    baseDieselPerLiter: 1.47,
    baseCngPerUnit: 1.15,
  },
};

const DEFAULT_BASELINE: RegionalBaseline = REGIONAL_BASELINES.IN!;

function resolveVariantPriceFromRates(
  variant: FuelVariantId,
  petrolBase: number,
  dieselBase: number,
  cngBase: number
): number {
  const meta = getFuelVariantMeta(variant);
  if (meta.id === "diesel_normal") return dieselBase;
  if (meta.id === "diesel_premium") return dieselBase * 1.038;
  if (meta.id === "cng") return cngBase;
  return petrolBase * meta.relativePriceFactor;
}

/**
 * Resolves a local benchmark price for a fuel variant.
 * Uses Indian city-level pump rates when in India, or regional baseline fallback.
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
  const code = (params.countryCode ?? "IN").toUpperCase();
  const baseline = REGIONAL_BASELINES[code] ?? DEFAULT_BASELINE;

  let petrolBase = baseline.basePetrolPerLiter;
  let dieselBase = baseline.baseDieselPerLiter;
  let cngBase = baseline.baseCngPerUnit;
  let resolvedLabel = params.regionLabel?.trim() || baseline.regionLabel;

  if (code === "IN") {
    const cityMatch = matchIndianCityRate(params.regionLabel);
    if (cityMatch) {
      petrolBase = cityMatch.petrolPerLiter;
      dieselBase = cityMatch.dieselPerLiter;
      cngBase = cityMatch.cngPerKg;
      resolvedLabel = `${cityMatch.city}, IN`;
    }
  }

  const pricePerLiter =
    params.livePricePerLiter && params.livePricePerLiter > 0
      ? params.livePricePerLiter
      : resolveVariantPriceFromRates(
          params.variant,
          petrolBase,
          dieselBase,
          cngBase
        );

  const pricePerGallon = pricePerLiter * LITERS_PER_GALLON;
  const pricePerDisplayUnit = convertPricePerLiter(
    pricePerLiter,
    params.volumeUnit
  );

  return {
    variant: params.variant,
    pricePerLiter: Number(pricePerLiter.toFixed(2)),
    pricePerGallon: Number(pricePerGallon.toFixed(2)),
    pricePerDisplayUnit: Number(pricePerDisplayUnit.toFixed(2)),
    currency: params.targetCurrency ?? baseline.currency,
    regionLabel: resolvedLabel,
    countryCode: baseline.countryCode,
    source:
      params.source ??
      (params.livePricePerLiter ? "live-api" : "regional-index"),
    confidence: params.livePricePerLiter ? "high" : "estimated",
    updatedAt: (params.now ?? new Date()).toISOString(),
  };
}

/**
 * Fetches local fuel price benchmarks, preferring recent local station logs
 * (community-cache) and falling back cleanly to Indian city rates.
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
  const code = (params.countryCode ?? "IN").toUpperCase();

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

  return resolveLocalFuelPriceQuote({
    variant: params.variant,
    countryCode: code,
    regionLabel: params.regionLabel,
    volumeUnit: params.volumeUnit,
    targetCurrency: params.targetCurrency,
    source: "regional-index",
  });
}
