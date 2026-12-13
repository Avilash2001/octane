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
 * The day the benchmark city rates below were last checked (YYYY-MM-DD).
 * Estimated quotes carry this as their `updatedAt`. Update it with the table.
 */
export const INDIAN_FUEL_RATES_AS_OF = "2026-12-11";

/**
 * Indian retail pump rates per Benchmark City (INR/L for petrol & diesel,
 * INR/kg for CNG), as of {@link INDIAN_FUEL_RATES_AS_OF}. These are static: the
 * app has no live price feed, so refresh this table whenever pump prices move
 * (as they did in four rounds, 15 May – 4 Jun 2026, ~₹7–8.5/L in the metros).
 *
 * Sources: Delhi, Mumbai, Chennai, Kolkata petrol & diesel are IOC rates from
 * PPAC's daily metro RSP table (ppac.gov.in). Other cities' petrol & diesel are
 * from goodreturns.in, cross-checked against cardekho.com. CNG is from the city
 * gas distributors where they publish it (IGL for Delhi/Gurugram/Noida, Adani
 * Total Gas for Ahmedabad, MNGL for Pune), else from those trackers; Kochi's
 * CNG is the Kerala state figure and Chandigarh's has a single source.
 */
export const INDIAN_CITY_FUEL_RATES: readonly IndianCityFuelRate[] = [
  { city: "Delhi", state: "Delhi", petrolPerLiter: 102.12, dieselPerLiter: 95.20, cngPerKg: 86.98 },
  { city: "Mumbai", state: "Maharashtra", petrolPerLiter: 111.21, dieselPerLiter: 97.83, cngPerKg: 91.50 },
  { city: "Bengaluru", state: "Karnataka", petrolPerLiter: 111.68, dieselPerLiter: 99.56, cngPerKg: 99.00 },
  { city: "Chennai", state: "Tamil Nadu", petrolPerLiter: 107.77, dieselPerLiter: 99.55, cngPerKg: 101.50 },
  { city: "Hyderabad", state: "Telangana", petrolPerLiter: 116.15, dieselPerLiter: 104.23, cngPerKg: 115.00 },
  { city: "Kolkata", state: "West Bengal", petrolPerLiter: 113.51, dieselPerLiter: 99.82, cngPerKg: 103.00 },
  { city: "Pune", state: "Maharashtra", petrolPerLiter: 111.90, dieselPerLiter: 98.55, cngPerKg: 99.00 },
  { city: "Ahmedabad", state: "Gujarat", petrolPerLiter: 102.15, dieselPerLiter: 98.27, cngPerKg: 100.77 },
  { city: "Jaipur", state: "Rajasthan", petrolPerLiter: 113.19, dieselPerLiter: 98.25, cngPerKg: 103.50 },
  { city: "Chandigarh", state: "Chandigarh", petrolPerLiter: 101.54, dieselPerLiter: 89.47, cngPerKg: 101.00 },
  { city: "Kochi", state: "Kerala", petrolPerLiter: 113.53, dieselPerLiter: 102.45, cngPerKg: 99.00 },
  { city: "Lucknow", state: "Uttar Pradesh", petrolPerLiter: 102.23, dieselPerLiter: 95.71, cngPerKg: 110.00 },
  { city: "Gurugram", state: "Haryana", petrolPerLiter: 102.97, dieselPerLiter: 95.64, cngPerKg: 94.01 },
  { city: "Noida", state: "Uttar Pradesh", petrolPerLiter: 101.96, dieselPerLiter: 95.44, cngPerKg: 97.59 },
];

function meanRate(pick: (rate: IndianCityFuelRate) => number): number {
  const total = INDIAN_CITY_FUEL_RATES.reduce((sum, rate) => sum + pick(rate), 0);
  return Number((total / INDIAN_CITY_FUEL_RATES.length).toFixed(2));
}

/** "India (Avg)": the mean of the benchmark cities, so it can't drift from them. */
const INDIA_DEFAULT_RATE: IndianCityFuelRate = {
  city: "India",
  state: "National Avg",
  petrolPerLiter: meanRate((r) => r.petrolPerLiter),
  dieselPerLiter: meanRate((r) => r.dieselPerLiter),
  cngPerKg: meanRate((r) => r.cngPerKg),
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

  const livePrice =
    params.livePricePerLiter && params.livePricePerLiter > 0
      ? params.livePricePerLiter
      : null;
  const pricePerLiter =
    livePrice ??
    resolveVariantPriceFromRates(params.variant, petrolBase, dieselBase, cngBase);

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
    // An estimate is only as fresh as the rate table behind it.
    updatedAt:
      livePrice === null && code === "IN"
        ? new Date(`${INDIAN_FUEL_RATES_AS_OF}T00:00:00Z`).toISOString()
        : (params.now ?? new Date()).toISOString(),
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
