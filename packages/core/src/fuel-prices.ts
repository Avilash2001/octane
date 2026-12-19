import {
  indiaAverageRate,
  matchBenchmarkCity,
  type RateSheet,
  type RateSheetFuel,
} from "./rate-sheet.ts";
import type {
  FuelVariantId,
  FuelVariantMeta,
  LocalFuelPriceQuote,
  QuoteRateKind,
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
    // Delhi XP95 ₹101.89 over normal petrol ₹94.77 (Apr 2026) is 1.075;
    // no later published pair was found, so 1.072 stays.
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
    // IOC's last published Delhi XP100 price, ₹160 (1 Apr 2026), over Delhi
    // normal petrol ₹102.12 (PPAC, Dec 2026).
    relativePriceFactor: 1.567,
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
    // Pumps sell E20 at the normal petrol price.
    relativePriceFactor: 1.0,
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

/** A static price baseline for a country the Rate Sheet doesn't cover. */
interface RegionalBaseline {
  countryCode: string;
  regionLabel: string;
  currency: string;
  basePetrolPerLiter: number;
  baseDieselPerLiter: number;
  baseCngPerUnit: number;
}

const REGIONAL_BASELINES: Record<string, RegionalBaseline> = {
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

const INDIA_AVERAGE_LABEL = "India (Avg)";

/**
 * Whether a country's Local Benchmark Prices come from the Rate Sheet: India,
 * and any country without its own static baseline. The UI credits the Rate
 * Sheet's source only for these.
 */
export function pricesFromRateSheet(countryCode: string | null | undefined): boolean {
  return !REGIONAL_BASELINES[(countryCode ?? "IN").toUpperCase()];
}

/** Premium diesel is priced from normal diesel by this fixed factor. */
const PREMIUM_DIESEL_FACTOR = 1.038;

/** The Rate Sheet fuel a variant is priced from, and the factor applied to it. */
function rateSheetBasis(variant: FuelVariantId): { fuel: RateSheetFuel; factor: number } {
  const meta = getFuelVariantMeta(variant);
  if (meta.id === "diesel_normal") return { fuel: "diesel", factor: 1 };
  if (meta.id === "diesel_premium") return { fuel: "diesel", factor: PREMIUM_DIESEL_FACTOR };
  if (meta.id === "cng") return { fuel: "cng", factor: 1 };
  return { fuel: "petrol", factor: meta.relativePriceFactor };
}

/** Normal petrol, normal diesel and CNG come straight from the sheet. */
function isRateSheetGrade(variant: FuelVariantId): boolean {
  const meta = getFuelVariantMeta(variant);
  return meta.id === variant && ["petrol_normal", "diesel_normal", "cng"].includes(meta.id);
}

function baselinePrice(variant: FuelVariantId, baseline: RegionalBaseline): number {
  const { fuel, factor } = rateSheetBasis(variant);
  const base =
    fuel === "petrol"
      ? baseline.basePetrolPerLiter
      : fuel === "diesel"
        ? baseline.baseDieselPerLiter
        : baseline.baseCngPerUnit;
  return base * factor;
}

function midnightUtc(date: string): string {
  return new Date(`${date}T00:00:00Z`).toISOString();
}

interface PricedRate {
  pricePerLiter: number;
  regionLabel: string;
  countryCode: string;
  currency: string;
  source: LocalFuelPriceQuote["source"];
  rateKind: QuoteRateKind;
  updatedAt: string;
}

/**
 * Prices a variant from the Rate Sheet: the Benchmark City matched from the
 * region label, else India (Avg). Normal petrol, normal diesel and CNG keep
 * their sheet kind; every multiplier grade, and the India average, is
 * Estimated.
 */
function priceFromRateSheet(
  variant: FuelVariantId,
  sheet: RateSheet,
  regionLabel: string | null | undefined
): PricedRate {
  const { fuel, factor } = rateSheetBasis(variant);
  const city = matchBenchmarkCity(sheet, regionLabel);
  if (city) {
    const rate = city[fuel];
    return {
      pricePerLiter: rate.value * factor,
      regionLabel: `${city.city}, IN`,
      countryCode: "IN",
      currency: "INR",
      source: "rate-sheet",
      rateKind: isRateSheetGrade(variant) ? rate.kind : "estimated",
      updatedAt: midnightUtc(rate.setOn),
    };
  }
  const average = indiaAverageRate(sheet, fuel);
  return {
    pricePerLiter: average.value * factor,
    regionLabel: regionLabel?.trim() || INDIA_AVERAGE_LABEL,
    countryCode: "IN",
    currency: "INR",
    source: "rate-sheet",
    rateKind: "estimated",
    updatedAt: midnightUtc(average.setOn),
  };
}

/**
 * Resolves the Local Benchmark Price for a Fuel Variant.
 *
 * In India (and for any country without its own baseline) it prices from the
 * Rate Sheet, which always beats the average of the user's own Fill-Ups.
 * Elsewhere the own-Fill-Up average, when given, beats the static regional
 * baseline.
 */
export function resolveLocalFuelPriceQuote(params: {
  variant: FuelVariantId;
  /** The Rate Sheet to price Indian quotes from. */
  rateSheet: RateSheet;
  countryCode?: string | null;
  regionLabel?: string | null;
  volumeUnit: VolumeUnit;
  targetCurrency?: string;
  /** Average price per litre of the user's own recent Fill-Ups of this variant. */
  communityAveragePerLiter?: number | null;
  now?: Date;
}): LocalFuelPriceQuote {
  const code = (params.countryCode ?? "IN").toUpperCase();
  const baseline = REGIONAL_BASELINES[code];
  const now = (params.now ?? new Date()).toISOString();
  const communityAverage =
    params.communityAveragePerLiter && params.communityAveragePerLiter > 0
      ? params.communityAveragePerLiter
      : null;

  let priced: PricedRate;
  if (!baseline) {
    priced = priceFromRateSheet(params.variant, params.rateSheet, params.regionLabel);
  } else {
    const regionLabel = params.regionLabel?.trim() || baseline.regionLabel;
    priced =
      communityAverage !== null
        ? {
            pricePerLiter: communityAverage,
            regionLabel,
            countryCode: baseline.countryCode,
            currency: baseline.currency,
            source: "community-cache",
            rateKind: "estimated",
            updatedAt: now,
          }
        : {
            pricePerLiter: baselinePrice(params.variant, baseline),
            regionLabel,
            countryCode: baseline.countryCode,
            currency: baseline.currency,
            source: "regional-index",
            rateKind: "estimated",
            updatedAt: now,
          };
  }

  const pricePerGallon = priced.pricePerLiter * LITERS_PER_GALLON;
  const pricePerDisplayUnit = convertPricePerLiter(priced.pricePerLiter, params.volumeUnit);

  return {
    variant: params.variant,
    pricePerLiter: Number(priced.pricePerLiter.toFixed(2)),
    pricePerGallon: Number(pricePerGallon.toFixed(2)),
    pricePerDisplayUnit: Number(pricePerDisplayUnit.toFixed(2)),
    currency: params.targetCurrency ?? priced.currency,
    regionLabel: priced.regionLabel,
    countryCode: priced.countryCode,
    source: priced.source,
    rateKind: priced.rateKind,
    updatedAt: priced.updatedAt,
  };
}
