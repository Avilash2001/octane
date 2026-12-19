import {
  gaugeReadingFromText,
  gaugeReadingToText,
  type FillUp,
  type Vehicle,
} from "@octane/core";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface SyncResult {
  pushedVehicles: number;
  pushedFillUps: number;
  pulledVehicles: number;
  pulledFillUps: number;
  /**
   * When this sync read the device's records, by the device's clock. Records
   * changed after it weren't pushed, so the next sync counts them as changed
   * since this one.
   */
  syncedAt: string;
  /**
   * True when this sync found an Erase Point the device hadn't handled and
   * erased the device's older records for it.
   */
  eraseApplied: boolean;
  /**
   * The Erase Point the device must now record as handled, exactly as the
   * server stamped it; null when there was no new one.
   */
  erasePoint: string | null;
}

/** Ids of the device's records an Erase Point erased. */
export interface ErasedRecords {
  vehicleIds: string[];
  fillUpIds: string[];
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
  gauge_type: Vehicle["gaugeType"];
  gauge_bar_count: number | null;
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
  full_fill: FillUp["fullFill"];
  /** A Gauge Reading's text form: digits for marks, or "reserve". */
  gauge_reading: string | null;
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
    gauge_type: v.gaugeType ?? null,
    gauge_bar_count: v.gaugeBarCount ?? null,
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
    gaugeType: row.gauge_type ?? null,
    gaugeBarCount: row.gauge_bar_count ?? null,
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
    full_fill: f.fullFill ?? null,
    gauge_reading: gaugeReadingToText(f.gaugeReading),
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
    fullFill: row.full_fill ?? null,
    gaugeReading: gaugeReadingFromText(row.gauge_reading),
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

/**
 * An Erase Point's time in ms. The server stamps microseconds, which not every
 * JS engine parses, so the fraction is cut to milliseconds first.
 */
export function parseErasePoint(erasePoint: string): number {
  return Date.parse(erasePoint.replace(/(\.\d{3})\d+/, "$1"));
}

/** True when `erasePoint` is one the device hasn't handled yet. */
export function isNewErasePoint(
  erasePoint: string | null,
  handledErasePoint: string | null
): erasePoint is string {
  if (!erasePoint) return false;
  if (!handledErasePoint) return true;
  if (erasePoint === handledErasePoint) return false;
  const point = parseErasePoint(erasePoint);
  const handled = parseErasePoint(handledErasePoint);
  // Unreadable: it differs from the handled one, and Erase Points only move forward.
  if (Number.isNaN(point) || Number.isNaN(handled)) return true;
  // Equal ms but a different string is the same Erase Point formatted another
  // way; treating it as new would erase this phone's own fresh data again.
  return point > handled;
}

/**
 * The device's records an Erase Point erases (ADR 0002): every one not changed
 * on this device since its own last successful sync, read from each record's
 * Local Change Marker (`localChangedAt`). Both times come from the device's
 * clock, so a skewed clock, its own or another phone's, can't save erased
 * records; a record with no marker counts as unchanged. A record
 * deleted since then is erased too: there's nothing in it to keep, and pushing
 * it would put an erased row's contents back in the cloud. A Vehicle with a
 * surviving Fill-Up survives, since the cloud keeps no Fill-Up without its
 * Vehicle.
 */
export function recordsErasedBy(
  lastSyncedAt: string,
  localVehicles: Vehicle[],
  localFillUps: FillUp[]
): ErasedRecords {
  const lastSync = Date.parse(lastSyncedAt);
  const survives = (r: Vehicle | FillUp) =>
    !r.deletedAt &&
    !!r.localChangedAt &&
    Date.parse(r.localChangedAt) > lastSync;

  const survivingFillUps = localFillUps.filter(survives);
  const neededVehicleIds = new Set(survivingFillUps.map((f) => f.vehicleId));
  return {
    vehicleIds: localVehicles
      .filter((v) => !survives(v) && !neededVehicleIds.has(v.id))
      .map((v) => v.id),
    fillUpIds: localFillUps.filter((f) => !survives(f)).map((f) => f.id),
  };
}

async function readErasePoint(
  client: SupabaseClient,
  userId: string
): Promise<string | null> {
  const { data, error } = await client
    .from("erase_points")
    .select("erase_point")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  const erasePoint = (data as { erase_point: string | null } | null)?.erase_point;
  return erasePoint ?? null;
}

/**
 * Sync Now: merges the device's records with the cloud's by last-write-wins
 * (ADR 0001), after applying any Erase Point the device hasn't handled
 * (ADR 0002).
 *
 * `handledErasePoint` and `lastSyncedAt` are the device's own; null means it
 * has handled none, or never synced. A device that has never synced keeps all
 * its records. Recording the returned Erase Point as handled, and `syncedAt`
 * as the last sync, is the caller's job, in that order: a device that has
 * advanced its last sync but not its handled Erase Point would apply the same
 * Erase Point again and erase what this sync pulled.
 */
export async function syncWithSupabase(params: {
  client: SupabaseClient;
  userId: string;
  localVehicles: Vehicle[];
  localFillUps: FillUp[];
  handledErasePoint: string | null;
  lastSyncedAt: string | null;
  applyRemoteVehicles: (vehicles: Vehicle[]) => Promise<void>;
  applyRemoteFillUps: (fillUps: FillUp[]) => Promise<void>;
  /** Hard-deletes these records from the device. Must throw if it fails. */
  eraseLocalRecords: (records: ErasedRecords) => Promise<void>;
}): Promise<SyncResult> {
  const {
    client,
    userId,
    handledErasePoint,
    lastSyncedAt,
    applyRemoteVehicles,
    applyRemoteFillUps,
    eraseLocalRecords,
  } = params;
  let { localVehicles, localFillUps } = params;
  // The local records were read by the caller before this call.
  const syncedAt = new Date().toISOString();

  const cloudErasePoint = await readErasePoint(client, userId);
  const erasePoint = isNewErasePoint(cloudErasePoint, handledErasePoint)
    ? cloudErasePoint
    : null;
  // A device that has never synced has nothing the erase covered.
  const eraseSince = erasePoint !== null ? lastSyncedAt : null;
  const eraseApplied = eraseSince !== null;

  if (eraseSince !== null) {
    const erased = recordsErasedBy(eraseSince, localVehicles, localFillUps);
    if (erased.vehicleIds.length > 0 || erased.fillUpIds.length > 0) {
      await eraseLocalRecords(erased);
    }
    const erasedVehicles = new Set(erased.vehicleIds);
    const erasedFillUps = new Set(erased.fillUpIds);
    localVehicles = localVehicles.filter((v) => !erasedVehicles.has(v.id));
    localFillUps = localFillUps.filter((f) => !erasedFillUps.has(f.id));
  }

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
    syncedAt,
    eraseApplied,
    erasePoint,
  };
}
