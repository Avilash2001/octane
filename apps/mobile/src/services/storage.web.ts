import type { FillUp, Vehicle } from "@octane/core";

import {
  ACTIVE_VEHICLE_META_KEY,
  SCAN_META_PREFIX,
  keepLocalChangeMarker,
  type RecordIds,
} from "./storage-shared";

export { buildSampleGarage, createUuid } from "./storage-shared";

const WEB_VEHICLES_KEY = "octane.vehicles.v1";
const WEB_FILLUPS_KEY = "octane.fillups.v1";
const WEB_META_KEY = "octane.meta.v1";

function readWebJson<T>(key: string, fallback: T): T {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeWebJson<T>(key: string, value: T): void {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors on web
  }
}

export async function loadAllVehicles(): Promise<Vehicle[]> {
  return readWebJson<Vehicle[]>(WEB_VEHICLES_KEY, []);
}

/** Puts the record in place of the stored one with its id, or adds it. */
function upsertInto<T extends Vehicle | FillUp>(items: T[], record: T): void {
  const idx = items.findIndex((x) => x.id === record.id);
  if (idx >= 0) items[idx] = keepLocalChangeMarker(record, items[idx]);
  else items.push(record);
}

export async function upsertVehicle(vehicle: Vehicle): Promise<void> {
  const items = readWebJson<Vehicle[]>(WEB_VEHICLES_KEY, []);
  upsertInto(items, vehicle);
  writeWebJson(WEB_VEHICLES_KEY, items);
}

export async function loadAllFillUps(): Promise<FillUp[]> {
  return readWebJson<FillUp[]>(WEB_FILLUPS_KEY, []);
}

export async function upsertFillUp(fillUp: FillUp): Promise<void> {
  const items = readWebJson<FillUp[]>(WEB_FILLUPS_KEY, []);
  upsertInto(items, fillUp);
  writeWebJson(WEB_FILLUPS_KEY, items);
}

// Each key is written whole; web has no transaction across the two.
export async function upsertVehicleWithFillUps(
  vehicle: Vehicle,
  fillUps: FillUp[]
): Promise<void> {
  const vehicles = readWebJson<Vehicle[]>(WEB_VEHICLES_KEY, []);
  upsertInto(vehicles, vehicle);
  const storedFillUps = readWebJson<FillUp[]>(WEB_FILLUPS_KEY, []);
  for (const fillUp of fillUps) upsertInto(storedFillUps, fillUp);
  if (fillUps.length > 0) writeWebJson(WEB_FILLUPS_KEY, storedFillUps);
  writeWebJson(WEB_VEHICLES_KEY, vehicles);
}

export async function getMetaValue(key: string): Promise<string | null> {
  const meta = readWebJson<Record<string, string>>(WEB_META_KEY, {});
  return meta[key] ?? null;
}

export async function setMetaValue(key: string, value: string): Promise<void> {
  const meta = readWebJson<Record<string, string>>(WEB_META_KEY, {});
  meta[key] = value;
  writeWebJson(WEB_META_KEY, meta);
}

// Unlike the writes above, a failed erase throws: the user must not be told
// their data is gone while it is still here.
export async function eraseAll(): Promise<void> {
  const storage = globalThis.localStorage;
  if (!storage) return; // nothing was ever saved
  storage.removeItem(WEB_VEHICLES_KEY);
  storage.removeItem(WEB_FILLUPS_KEY);
  const meta = readWebJson<Record<string, string>>(WEB_META_KEY, {});
  delete meta[ACTIVE_VEHICLE_META_KEY];
  for (const key of Object.keys(meta)) {
    if (key.startsWith(SCAN_META_PREFIX)) delete meta[key];
  }
  storage.setItem(WEB_META_KEY, JSON.stringify(meta));
}

// Throws like eraseAll; each key is written whole, fill-ups first, so a
// failure never leaves a Fill-Up whose Vehicle is gone.
export async function eraseRecords({
  vehicleIds,
  fillUpIds,
}: RecordIds): Promise<void> {
  const storage = globalThis.localStorage;
  if (!storage) return; // nothing was ever saved
  const erasedFillUps = new Set(fillUpIds);
  const erasedVehicles = new Set(vehicleIds);
  const fillUps = readWebJson<FillUp[]>(WEB_FILLUPS_KEY, []);
  storage.setItem(
    WEB_FILLUPS_KEY,
    JSON.stringify(fillUps.filter((f) => !erasedFillUps.has(f.id)))
  );
  const vehicles = readWebJson<Vehicle[]>(WEB_VEHICLES_KEY, []);
  storage.setItem(
    WEB_VEHICLES_KEY,
    JSON.stringify(vehicles.filter((v) => !erasedVehicles.has(v.id)))
  );
  const meta = readWebJson<Record<string, string>>(WEB_META_KEY, {});
  const activeId = meta[ACTIVE_VEHICLE_META_KEY];
  if (activeId && erasedVehicles.has(activeId)) {
    delete meta[ACTIVE_VEHICLE_META_KEY];
    storage.setItem(WEB_META_KEY, JSON.stringify(meta));
  }
}
