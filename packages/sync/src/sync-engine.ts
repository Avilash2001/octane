import type { FillUp, Vehicle } from "@octane/core";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface SyncResult {
  pushedVehicles: number;
  pushedFillUps: number;
  pulledVehicles: number;
  pulledFillUps: number;
  syncedAt: string;
}

interface RemoteVehicleRow {
  id: string;
  user_id: string;
  name: string;
  make_model: string | null;
  year: number | null;
  license_plate: string | null;
  distance_unit: "km" | "mi";
  volume_unit: "L" | "gal";
  currency: string;
  default_fuel_variant: Vehicle["defaultFuelVariant"];
  tank_capacity: number | null;
  accent_color: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface RemoteFillUpRow {
  id: string;
  user_id: string;
  vehicle_id: string;
  fuel_amount: number;
  total_cost: number;
  odometer: number;
  fuel_variant: FillUp["fuelVariant"];
  logged_at: string;
  station_name: string | null;
  location_label: string | null;
  country_code: string | null;
  latitude: number | null;
  longitude: number | null;
  local_benchmark_price: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export function toRemoteVehicle(v: Vehicle, userId: string): RemoteVehicleRow {
  return {
    id: v.id,
    user_id: userId,
    name: v.name,
    make_model: v.makeModel ?? null,
    year: v.year ?? null,
    license_plate: v.licensePlate ?? null,
    distance_unit: v.distanceUnit,
    volume_unit: v.volumeUnit,
    currency: v.currency,
    default_fuel_variant: v.defaultFuelVariant,
    tank_capacity: v.tankCapacity ?? null,
    accent_color: v.accentColor,
    created_at: v.createdAt,
    updated_at: v.updatedAt,
    deleted_at: v.deletedAt ?? null,
  };
}

export function fromRemoteVehicle(row: RemoteVehicleRow): Vehicle {
  return {
    id: row.id,
    name: row.name,
    makeModel: row.make_model ?? undefined,
    year: row.year ?? undefined,
    licensePlate: row.license_plate ?? undefined,
    distanceUnit: row.distance_unit,
    volumeUnit: row.volume_unit,
    currency: row.currency,
    defaultFuelVariant: row.default_fuel_variant,
    tankCapacity: row.tank_capacity ?? undefined,
    accentColor: row.accent_color,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

export function toRemoteFillUp(f: FillUp, userId: string): RemoteFillUpRow {
  return {
    id: f.id,
    user_id: userId,
    vehicle_id: f.vehicleId,
    fuel_amount: f.fuelAmount,
    total_cost: f.totalCost,
    odometer: f.odometer,
    fuel_variant: f.fuelVariant,
    logged_at: f.loggedAt,
    station_name: f.stationName ?? null,
    location_label: f.locationLabel ?? null,
    country_code: f.countryCode ?? null,
    latitude: f.latitude ?? null,
    longitude: f.longitude ?? null,
    local_benchmark_price: f.localBenchmarkPrice ?? null,
    notes: f.notes ?? null,
    created_at: f.createdAt,
    updated_at: f.updatedAt,
    deleted_at: f.deletedAt ?? null,
  };
}

export function fromRemoteFillUp(row: RemoteFillUpRow): FillUp {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    fuelAmount: Number(row.fuel_amount),
    totalCost: Number(row.total_cost),
    odometer: Number(row.odometer),
    fuelVariant: row.fuel_variant,
    loggedAt: row.logged_at,
    stationName: row.station_name ?? undefined,
    locationLabel: row.location_label ?? undefined,
    countryCode: row.country_code ?? undefined,
    latitude: row.latitude ?? undefined,
    longitude: row.longitude ?? undefined,
    localBenchmarkPrice:
      row.local_benchmark_price !== null
        ? Number(row.local_benchmark_price)
        : undefined,
    notes: row.notes ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

export function mergeLastWriteWins<T extends { id: string; updatedAt: string }>(
  localItems: T[],
  remoteItems: T[]
): { merged: T[]; toPush: T[]; toSaveLocally: T[] } {
  const localMap = new Map(localItems.map((i) => [i.id, i]));
  const remoteMap = new Map(remoteItems.map((i) => [i.id, i]));
  const allIds = new Set([...localMap.keys(), ...remoteMap.keys()]);

  const merged: T[] = [];
  const toPush: T[] = [];
  const toSaveLocally: T[] = [];

  for (const id of allIds) {
    const local = localMap.get(id);
    const remote = remoteMap.get(id);
    if (local && !remote) {
      merged.push(local);
      toPush.push(local);
    } else if (!local && remote) {
      merged.push(remote);
      toSaveLocally.push(remote);
    } else if (local && remote) {
      const localTs = Date.parse(local.updatedAt);
      const remoteTs = Date.parse(remote.updatedAt);
      if (remoteTs > localTs) {
        merged.push(remote);
        toSaveLocally.push(remote);
      } else if (localTs > remoteTs) {
        merged.push(local);
        toPush.push(local);
      } else {
        merged.push(local);
      }
    }
  }

  return { merged, toPush, toSaveLocally };
}

export async function syncWithSupabase(params: {
  client: SupabaseClient;
  userId: string;
  localVehicles: Vehicle[];
  localFillUps: FillUp[];
  applyRemoteVehicles: (vehicles: Vehicle[]) => Promise<void>;
  applyRemoteFillUps: (fillUps: FillUp[]) => Promise<void>;
}): Promise<SyncResult> {
  const {
    client,
    userId,
    localVehicles,
    localFillUps,
    applyRemoteVehicles,
    applyRemoteFillUps,
  } = params;

  const [vehRes, fillRes] = await Promise.all([
    client.from("vehicles").select("*").eq("user_id", userId),
    client.from("fill_ups").select("*").eq("user_id", userId),
  ]);

  if (vehRes.error) throw vehRes.error;
  if (fillRes.error) throw fillRes.error;

  const remoteVehicles = ((vehRes.data ?? []) as RemoteVehicleRow[]).map(
    fromRemoteVehicle
  );
  const remoteFillUps = ((fillRes.data ?? []) as RemoteFillUpRow[]).map(
    fromRemoteFillUp
  );

  const vehicleMerge = mergeLastWriteWins(localVehicles, remoteVehicles);
  const fillMerge = mergeLastWriteWins(localFillUps, remoteFillUps);

  if (vehicleMerge.toPush.length > 0) {
    const { error } = await client
      .from("vehicles")
      .upsert(vehicleMerge.toPush.map((v) => toRemoteVehicle(v, userId)));
    if (error) throw error;
  }

  if (fillMerge.toPush.length > 0) {
    const { error } = await client
      .from("fill_ups")
      .upsert(fillMerge.toPush.map((f) => toRemoteFillUp(f, userId)));
    if (error) throw error;
  }

  if (vehicleMerge.toSaveLocally.length > 0) {
    await applyRemoteVehicles(vehicleMerge.toSaveLocally);
  }
  if (fillMerge.toSaveLocally.length > 0) {
    await applyRemoteFillUps(fillMerge.toSaveLocally);
  }

  return {
    pushedVehicles: vehicleMerge.toPush.length,
    pushedFillUps: fillMerge.toPush.length,
    pulledVehicles: vehicleMerge.toSaveLocally.length,
    pulledFillUps: fillMerge.toSaveLocally.length,
    syncedAt: new Date().toISOString(),
  };
}
