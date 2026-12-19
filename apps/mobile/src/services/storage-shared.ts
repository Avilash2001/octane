import type { FillUp, Vehicle } from "@octane/core";

/** Some of this phone's Vehicles and Fill-Ups, by id. */
export interface RecordIds {
  vehicleIds: string[];
  fillUpIds: string[];
}

export interface OctaneStorageAdapter {
  loadAllVehicles: () => Promise<Vehicle[]>;
  /**
   * Saves the Vehicle whole, except that one with no Local Change Marker
   * (`localChangedAt`), as a pulled record has, keeps the stored row's marker.
   * Every local write must therefore carry a marker of its own.
   */
  upsertVehicle: (vehicle: Vehicle) => Promise<void>;
  loadAllFillUps: () => Promise<FillUp[]>;
  /** Saves the Fill-Up whole, keeping the stored marker like `upsertVehicle`. */
  upsertFillUp: (fillUp: FillUp) => Promise<void>;
  /**
   * Saves an edited Vehicle and these of its Fill-Ups, all or none where the
   * platform allows (SQLite): a unit change converts the Fill-Ups with it.
   * Markers are kept like `upsertVehicle`.
   */
  upsertVehicleWithFillUps: (vehicle: Vehicle, fillUps: FillUp[]) => Promise<void>;
  getMetaValue: (key: string) => Promise<string | null>;
  setMetaValue: (key: string, value: string) => Promise<void>;
  /**
   * Erase Data on this phone: hard-deletes every Vehicle and Fill-Up row
   * (archived and deleted ones too), the active-vehicle choice and Scan's
   * device-only state (every `SCAN_META_PREFIX` key). Every other setting
   * stays, such as the Benchmark City and the last-synced time.
   */
  eraseAll: () => Promise<void>;
  /**
   * Hard-deletes these Vehicles and Fill-Ups, all or none: an Erase Point
   * applied during sync. The active-vehicle choice is cleared if its Vehicle
   * goes; every other setting stays.
   */
  eraseRecords: (records: RecordIds) => Promise<void>;
}

/** Meta key for the Vehicle the user last focused. */
export const ACTIVE_VEHICLE_META_KEY = "active_vehicle_id";

/**
 * Scan's device-only state lives in meta keys with this prefix: the Fill-Up
 * Draft and every Dashboard Layout (e.g. `scan:dashboard_layout:<vehicleId>`).
 * Meta never syncs, and Erase Data clears every key here; signing out doesn't.
 */
export const SCAN_META_PREFIX = "scan:";

/** Meta key for this phone's one Fill-Up Draft (JSON); empty means none. */
export const FILL_UP_DRAFT_META_KEY = `${SCAN_META_PREFIX}fill_up_draft`;

/** Meta key for one Vehicle's Dashboard Layout (JSON); empty means none. */
export function dashboardLayoutMetaKey(vehicleId: string): string {
  return `${SCAN_META_PREFIX}dashboard_layout:${vehicleId}`;
}

/**
 * The record to store over `stored`: one with no Local Change Marker (pulled
 * from the cloud) keeps the stored record's marker.
 */
export function keepLocalChangeMarker<T extends Vehicle | FillUp>(
  record: T,
  stored: T | undefined
): T {
  if (record.localChangedAt || !stored?.localChangedAt) return record;
  return { ...record, localChangedAt: stored.localChangedAt };
}

export function createMemoryStorageAdapter(seed?: {
  vehicles?: Vehicle[];
  fillUps?: FillUp[];
  meta?: Record<string, string>;
}): OctaneStorageAdapter {
  const vehiclesMap = new Map<string, Vehicle>(
    (seed?.vehicles ?? []).map((v) => [v.id, v])
  );
  const fillUpsMap = new Map<string, FillUp>(
    (seed?.fillUps ?? []).map((f) => [f.id, f])
  );
  const metaMap = new Map<string, string>(Object.entries(seed?.meta ?? {}));

  return {
    async loadAllVehicles() {
      return [...vehiclesMap.values()].sort(
        (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)
      );
    },
    async upsertVehicle(vehicle) {
      vehiclesMap.set(
        vehicle.id,
        keepLocalChangeMarker(vehicle, vehiclesMap.get(vehicle.id))
      );
    },
    async loadAllFillUps() {
      return [...fillUpsMap.values()].sort(
        (a, b) => Date.parse(b.loggedAt) - Date.parse(a.loggedAt)
      );
    },
    async upsertFillUp(fillUp) {
      fillUpsMap.set(
        fillUp.id,
        keepLocalChangeMarker(fillUp, fillUpsMap.get(fillUp.id))
      );
    },
    async upsertVehicleWithFillUps(vehicle, fillUps) {
      vehiclesMap.set(
        vehicle.id,
        keepLocalChangeMarker(vehicle, vehiclesMap.get(vehicle.id))
      );
      for (const fillUp of fillUps) {
        fillUpsMap.set(
          fillUp.id,
          keepLocalChangeMarker(fillUp, fillUpsMap.get(fillUp.id))
        );
      }
    },
    async getMetaValue(key) {
      return metaMap.get(key) ?? null;
    },
    async setMetaValue(key, value) {
      metaMap.set(key, value);
    },
    async eraseAll() {
      vehiclesMap.clear();
      fillUpsMap.clear();
      metaMap.delete(ACTIVE_VEHICLE_META_KEY);
      for (const key of [...metaMap.keys()]) {
        if (key.startsWith(SCAN_META_PREFIX)) metaMap.delete(key);
      }
    },
    async eraseRecords({ vehicleIds, fillUpIds }) {
      for (const id of fillUpIds) fillUpsMap.delete(id);
      for (const id of vehicleIds) vehiclesMap.delete(id);
      const activeId = metaMap.get(ACTIVE_VEHICLE_META_KEY);
      if (activeId && vehicleIds.includes(activeId)) {
        metaMap.delete(ACTIVE_VEHICLE_META_KEY);
      }
    },
  };
}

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

  const cretaId = createUuid();
  const bikeId = createUuid();

  const vehicles: Vehicle[] = [
    {
      id: cretaId,
      name: "Daily Creta",
      makeModel: "Hyundai Creta SX(O)",
      year: 2024,
      distanceUnit: "km",
      volumeUnit: "L",
      currency: "INR",
      defaultFuelVariant: "petrol_normal",
      tankCapacity: 50,
      accentColor: "#F59E0B",
      createdAt: iso(45),
      updatedAt: iso(45),
    },
    {
      id: bikeId,
      name: "Himalayan 450",
      makeModel: "Royal Enfield Himalayan",
      year: 2024,
      distanceUnit: "km",
      volumeUnit: "L",
      currency: "INR",
      defaultFuelVariant: "petrol_xp95",
      tankCapacity: 17,
      accentColor: "#10B981",
      createdAt: iso(35),
      updatedAt: iso(35),
    },
  ];

  const fillUps: FillUp[] = [
    {
      id: createUuid(),
      vehicleId: cretaId,
      fuelAmount: 36.0,
      totalCost: 3705,
      odometer: 18240,
      fuelVariant: "petrol_normal",
      loggedAt: iso(34),
      stationName: "IndianOil Indiranagar",
      locationLabel: "Bengaluru, IN",
      countryCode: "IN",
      localBenchmarkPrice: 102.92,
      createdAt: iso(34),
      updatedAt: iso(34),
    },
    {
      id: createUuid(),
      vehicleId: cretaId,
      fuelAmount: 34.5,
      totalCost: 3530,
      odometer: 18765,
      fuelVariant: "petrol_normal",
      loggedAt: iso(24),
      stationName: "BPCL Koramangala",
      locationLabel: "Bengaluru, IN",
      countryCode: "IN",
      localBenchmarkPrice: 102.92,
      createdAt: iso(24),
      updatedAt: iso(24),
    },
    {
      id: createUuid(),
      vehicleId: cretaId,
      fuelAmount: 38.0,
      totalCost: 4165,
      odometer: 19380,
      fuelVariant: "petrol_xp95",
      loggedAt: iso(14),
      stationName: "Shell Outer Ring Rd",
      locationLabel: "Bengaluru, IN",
      countryCode: "IN",
      localBenchmarkPrice: 110.33,
      createdAt: iso(14),
      updatedAt: iso(14),
    },
    {
      id: createUuid(),
      vehicleId: cretaId,
      fuelAmount: 35.2,
      totalCost: 3610,
      odometer: 19930,
      fuelVariant: "petrol_normal",
      loggedAt: iso(5),
      stationName: "IndianOil Indiranagar",
      locationLabel: "Bengaluru, IN",
      countryCode: "IN",
      localBenchmarkPrice: 102.92,
      createdAt: iso(5),
      updatedAt: iso(5),
    },
    {
      id: createUuid(),
      vehicleId: bikeId,
      fuelAmount: 12.5,
      totalCost: 1375,
      odometer: 4120,
      fuelVariant: "petrol_xp95",
      loggedAt: iso(19),
      stationName: "HPCL Bellandur",
      locationLabel: "Bengaluru, IN",
      countryCode: "IN",
      localBenchmarkPrice: 110.33,
      createdAt: iso(19),
      updatedAt: iso(19),
    },
    {
      id: createUuid(),
      vehicleId: bikeId,
      fuelAmount: 11.8,
      totalCost: 1295,
      odometer: 4462,
      fuelVariant: "petrol_xp95",
      loggedAt: iso(8),
      stationName: "IndianOil XP95",
      locationLabel: "Bengaluru, IN",
      countryCode: "IN",
      localBenchmarkPrice: 110.33,
      createdAt: iso(8),
      updatedAt: iso(8),
    },
  ];

  return { vehicles, fillUps };
}
