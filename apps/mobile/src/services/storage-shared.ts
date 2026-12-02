import type { FillUp, Vehicle } from "@octane/core";

export function createUuid(): string {
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return globalThis.crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function buildSampleGarage(): { vehicles: Vehicle[]; fillUps: FillUp[] } {
  const now = Date.now();
  const day = 86_400_000;
  const iso = (daysAgo: number) => new Date(now - daysAgo * day).toISOString();

  const civicId = createUuid();
  const dukeId = createUuid();

  const vehicles: Vehicle[] = [
    {
      id: civicId,
      name: "Daily Sedan",
      makeModel: "Honda Civic Touring",
      year: 2023,
      distanceUnit: "km",
      volumeUnit: "L",
      currency: "USD",
      defaultFuelVariant: "regular_87",
      tankCapacity: 47,
      accentColor: "#F59E0B",
      createdAt: iso(45),
      updatedAt: iso(45),
    },
    {
      id: dukeId,
      name: "Weekend Moto",
      makeModel: "KTM Duke 390",
      year: 2024,
      distanceUnit: "km",
      volumeUnit: "L",
      currency: "USD",
      defaultFuelVariant: "premium_91",
      tankCapacity: 15,
      accentColor: "#10B981",
      createdAt: iso(35),
      updatedAt: iso(35),
    },
  ];

  const fillUps: FillUp[] = [
    {
      id: createUuid(),
      vehicleId: civicId,
      fuelAmount: 38.5,
      totalCost: 34.65,
      odometer: 24100,
      fuelVariant: "regular_87",
      loggedAt: iso(34),
      stationName: "Shell Downtown",
      locationLabel: "Austin, US",
      countryCode: "US",
      localBenchmarkPrice: 0.92,
      createdAt: iso(34),
      updatedAt: iso(34),
    },
    {
      id: createUuid(),
      vehicleId: civicId,
      fuelAmount: 36.2,
      totalCost: 31.86,
      odometer: 24635,
      fuelVariant: "regular_87",
      loggedAt: iso(25),
      stationName: "Costco Fuel",
      locationLabel: "Austin, US",
      countryCode: "US",
      localBenchmarkPrice: 0.91,
      createdAt: iso(25),
      updatedAt: iso(25),
    },
    {
      id: createUuid(),
      vehicleId: civicId,
      fuelAmount: 39.0,
      totalCost: 37.05,
      odometer: 25210,
      fuelVariant: "e10",
      loggedAt: iso(15),
      stationName: "Chevron North",
      locationLabel: "Austin, US",
      countryCode: "US",
      localBenchmarkPrice: 0.9,
      createdAt: iso(15),
      updatedAt: iso(15),
    },
    {
      id: createUuid(),
      vehicleId: civicId,
      fuelAmount: 35.4,
      totalCost: 30.8,
      odometer: 25795,
      fuelVariant: "regular_87",
      loggedAt: iso(6),
      stationName: "Costco Fuel",
      locationLabel: "Austin, US",
      countryCode: "US",
      localBenchmarkPrice: 0.89,
      createdAt: iso(6),
      updatedAt: iso(6),
    },
    {
      id: createUuid(),
      vehicleId: dukeId,
      fuelAmount: 11.2,
      totalCost: 12.43,
      odometer: 4120,
      fuelVariant: "premium_91",
      loggedAt: iso(20),
      stationName: "Exxon Express",
      locationLabel: "Austin, US",
      countryCode: "US",
      localBenchmarkPrice: 1.09,
      createdAt: iso(20),
      updatedAt: iso(20),
    },
    {
      id: createUuid(),
      vehicleId: dukeId,
      fuelAmount: 10.8,
      totalCost: 11.66,
      odometer: 4445,
      fuelVariant: "premium_91",
      loggedAt: iso(9),
      stationName: "Shell Hill Country",
      locationLabel: "Austin, US",
      countryCode: "US",
      localBenchmarkPrice: 1.1,
      createdAt: iso(9),
      updatedAt: iso(9),
    },
  ];

  return { vehicles, fillUps };
}
