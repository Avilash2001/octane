import {
  FUEL_VARIANTS,
  fetchLocationFuelPrice,
  resolveLocalFuelPriceQuote,
  type FillUp,
  type FuelVariantId,
  type LocalFuelPriceQuote,
  type VolumeUnit,
  toLiters,
} from "@octane/core";
import * as Location from "expo-location";
import {
  indiaAverageLocation,
  type DetectedLocation,
  type LocationPermissionStatus,
  type LocationPort,
} from "./location-port";

function toPermissionStatus(status: string): LocationPermissionStatus {
  if (status === "granted") return "granted";
  if (status === "denied") return "denied";
  return "unasked";
}

async function getDevicePermissionStatus(): Promise<LocationPermissionStatus> {
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    return toPermissionStatus(status);
  } catch {
    return "unasked";
  }
}

/**
 * The device's location through expo-location. Android declares only the
 * coarse permission (app.json blocks the precise one), so every fix here is
 * approximate.
 */
export const deviceLocationPort: LocationPort = {
  getPermissionStatus: getDevicePermissionStatus,

  async requestPermission() {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      return toPermissionStatus(status);
    } catch {
      return getDevicePermissionStatus();
    }
  },

  async detect(): Promise<DetectedLocation> {
    const status = await getDevicePermissionStatus();
    if (status !== "granted") return indiaAverageLocation(status);
    try {
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const places = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });

      const first = places[0];
      const countryCode = (first?.isoCountryCode ?? "IN").toUpperCase();
      const city = first?.city || first?.subregion || first?.region;
      const regionLabel = city ? `${city}, ${countryCode}` : `${countryCode}`;

      return {
        countryCode,
        regionLabel,
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        permissionStatus: "granted",
      };
    } catch {
      return indiaAverageLocation(status);
    }
  },
};

export function computeCommunityAvgPerLiter(
  fillUps: FillUp[],
  variant: FuelVariantId,
  countryCode: string,
  volumeUnitResolver: (vehicleId: string) => VolumeUnit
): number | null {
  const recentCutoff = Date.now() - 30 * 86_400_000;
  const matching = fillUps.filter(
    (f) =>
      !f.deletedAt &&
      f.fuelVariant === variant &&
      f.fuelAmount > 0 &&
      Date.parse(f.loggedAt) >= recentCutoff &&
      (!f.countryCode || f.countryCode.toUpperCase() === countryCode.toUpperCase())
  );

  if (matching.length === 0) return null;
  let totalCost = 0;
  let totalLiters = 0;
  for (const f of matching) {
    const unit = volumeUnitResolver(f.vehicleId);
    totalCost += f.totalCost;
    totalLiters += toLiters(f.fuelAmount, unit);
  }
  return totalLiters > 0 ? totalCost / totalLiters : null;
}

export async function fetchQuotesForAllVariants(params: {
  location: DetectedLocation;
  volumeUnit: VolumeUnit;
  currency: string;
  selectedVariant: FuelVariantId;
  fillUps: FillUp[];
  volumeUnitResolver: (vehicleId: string) => VolumeUnit;
}): Promise<Record<FuelVariantId, LocalFuelPriceQuote>> {
  const {
    location,
    volumeUnit,
    currency,
    selectedVariant,
    fillUps,
    volumeUnitResolver,
  } = params;

  const selectedCommunity = computeCommunityAvgPerLiter(
    fillUps,
    selectedVariant,
    location.countryCode,
    volumeUnitResolver
  );

  const selectedQuote = await fetchLocationFuelPrice({
    variant: selectedVariant,
    countryCode: location.countryCode,
    regionLabel: location.regionLabel,
    volumeUnit,
    targetCurrency: currency,
    communityAveragePerLiter: selectedCommunity,
  });

  const entries = await Promise.all(
    FUEL_VARIANTS.map(async (meta) => {
      if (meta.id === selectedVariant) {
        return [meta.id, selectedQuote] as const;
      }
      const comm = computeCommunityAvgPerLiter(
        fillUps,
        meta.id,
        location.countryCode,
        volumeUnitResolver
      );
      const quote = resolveLocalFuelPriceQuote({
        variant: meta.id,
        countryCode: location.countryCode,
        regionLabel: location.regionLabel,
        volumeUnit,
        targetCurrency: currency,
        livePricePerLiter: comm,
        source: comm ? "community-cache" : "regional-index",
      });
      return [meta.id, quote] as const;
    })
  );

  return Object.fromEntries(entries) as Record<
    FuelVariantId,
    LocalFuelPriceQuote
  >;
}
