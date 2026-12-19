import {
  gaugeFromColumns,
  gaugeReadingFromColumn,
  gaugeReadingToColumn,
  gaugeToColumns,
  type FillUp,
  type FullFill,
  type GaugeColumns,
  type Vehicle,
} from "@octane/core";
import * as SQLite from "expo-sqlite";

import {
  ACTIVE_VEHICLE_META_KEY,
  SCAN_META_PREFIX,
  type RecordIds,
} from "./storage-shared";

export { buildSampleGarage, createUuid } from "./storage-shared";

/** `gauge_type` and `gauge_bar_count` from migration 2 on. */
interface VehicleRow extends GaugeColumns {
  id: string;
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
  local_changed_at: string | null;
}

interface FillUpRow {
  id: string;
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
  /** From migration 2 on, like `gauge_reading`. */
  full_fill: FullFill | null;
  gauge_reading: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  local_changed_at: string | null;
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync("octane.db");
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS vehicles (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          make_model TEXT,
          year INTEGER,
          license_plate TEXT,
          distance_unit TEXT NOT NULL,
          volume_unit TEXT NOT NULL,
          currency TEXT NOT NULL,
          default_fuel_variant TEXT NOT NULL,
          tank_capacity REAL,
          accent_color TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT
        );
        CREATE TABLE IF NOT EXISTS fill_ups (
          id TEXT PRIMARY KEY NOT NULL,
          vehicle_id TEXT NOT NULL,
          fuel_amount REAL NOT NULL,
          total_cost REAL NOT NULL,
          odometer REAL NOT NULL,
          fuel_variant TEXT NOT NULL,
          logged_at TEXT NOT NULL,
          station_name TEXT,
          location_label TEXT,
          country_code TEXT,
          latitude REAL,
          longitude REAL,
          local_benchmark_price REAL,
          notes TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT
        );
        CREATE TABLE IF NOT EXISTS sync_meta (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );
      `);
      await migrate(db);
      return db;
    })();
  }
  return dbPromise;
}

/** Adds a column unless the table has it already, so a rerun can't fail. */
async function addColumnIfMissing(
  db: SQLite.SQLiteDatabase,
  table: string,
  column: string,
  type: string
): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>(
    `PRAGMA table_info(${table})`
  );
  if (columns.some((c) => c.name === column)) return;
  await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
}

/**
 * Schema changes made after the tables above shipped, oldest first.
 * `PRAGMA user_version` counts how many a database has had.
 */
const MIGRATIONS: ((db: SQLite.SQLiteDatabase) => Promise<void>)[] = [
  // #21: the Local Change Marker. Rows stored before it have none.
  async (db) => {
    await addColumnIfMissing(db, "vehicles", "local_changed_at", "TEXT");
    await addColumnIfMissing(db, "fill_ups", "local_changed_at", "TEXT");
  },
  // #33: the fuel-estimate facts (ADR 0004). Rows stored before them are unknown.
  async (db) => {
    await addColumnIfMissing(db, "vehicles", "gauge_type", "TEXT");
    await addColumnIfMissing(db, "vehicles", "gauge_bar_count", "INTEGER");
    await addColumnIfMissing(db, "fill_ups", "full_fill", "TEXT");
    await addColumnIfMissing(db, "fill_ups", "gauge_reading", "TEXT");
  },
];

async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>(
    "PRAGMA user_version"
  );
  for (let version = row?.user_version ?? 0; version < MIGRATIONS.length; version++) {
    const migration = MIGRATIONS[version]!;
    // A change and its version bump commit together.
    await db.withTransactionAsync(async () => {
      await migration(db);
      await db.execAsync(`PRAGMA user_version = ${version + 1}`);
    });
  }
}

function mapVehicleRow(r: VehicleRow): Vehicle {
  return {
    id: r.id,
    name: r.name,
    makeModel: r.make_model ?? undefined,
    year: r.year ?? undefined,
    licensePlate: r.license_plate ?? undefined,
    distanceUnit: r.distance_unit,
    volumeUnit: r.volume_unit,
    currency: r.currency,
    defaultFuelVariant: r.default_fuel_variant,
    tankCapacity: r.tank_capacity ?? undefined,
    gauge: gaugeFromColumns(r),
    accentColor: r.accent_color,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    deletedAt: r.deleted_at,
    localChangedAt: r.local_changed_at,
  };
}

function mapFillUpRow(r: FillUpRow): FillUp {
  return {
    id: r.id,
    vehicleId: r.vehicle_id,
    fuelAmount: r.fuel_amount,
    totalCost: r.total_cost,
    odometer: r.odometer,
    fuelVariant: r.fuel_variant,
    loggedAt: r.logged_at,
    stationName: r.station_name ?? undefined,
    locationLabel: r.location_label ?? undefined,
    countryCode: r.country_code ?? undefined,
    latitude: r.latitude ?? undefined,
    longitude: r.longitude ?? undefined,
    localBenchmarkPrice: r.local_benchmark_price ?? undefined,
    notes: r.notes ?? undefined,
    fullFill: r.full_fill ?? null,
    gaugeReading: gaugeReadingFromColumn(r.gauge_reading),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    deletedAt: r.deleted_at,
    localChangedAt: r.local_changed_at,
  };
}

export async function loadAllVehicles(): Promise<Vehicle[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<VehicleRow>(
    "SELECT * FROM vehicles ORDER BY created_at ASC"
  );
  return rows.map(mapVehicleRow);
}

export async function upsertVehicle(vehicle: Vehicle): Promise<void> {
  await writeVehicle(await getDb(), vehicle);
}

async function writeVehicle(db: SQLite.SQLiteDatabase, vehicle: Vehicle): Promise<void> {
  const gauge = gaugeToColumns(vehicle.gauge);
  await db.runAsync(
    `INSERT INTO vehicles (
      id, name, make_model, year, license_plate, distance_unit, volume_unit,
      currency, default_fuel_variant, tank_capacity, gauge_type, gauge_bar_count,
      accent_color, created_at, updated_at, deleted_at, local_changed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      make_model = excluded.make_model,
      year = excluded.year,
      license_plate = excluded.license_plate,
      distance_unit = excluded.distance_unit,
      volume_unit = excluded.volume_unit,
      currency = excluded.currency,
      default_fuel_variant = excluded.default_fuel_variant,
      tank_capacity = excluded.tank_capacity,
      gauge_type = excluded.gauge_type,
      gauge_bar_count = excluded.gauge_bar_count,
      accent_color = excluded.accent_color,
      updated_at = excluded.updated_at,
      deleted_at = excluded.deleted_at,
      local_changed_at = COALESCE(excluded.local_changed_at, vehicles.local_changed_at)`,
    [
      vehicle.id,
      vehicle.name,
      vehicle.makeModel ?? null,
      vehicle.year ?? null,
      vehicle.licensePlate ?? null,
      vehicle.distanceUnit,
      vehicle.volumeUnit,
      vehicle.currency,
      vehicle.defaultFuelVariant,
      vehicle.tankCapacity ?? null,
      gauge.gauge_type,
      gauge.gauge_bar_count,
      vehicle.accentColor,
      vehicle.createdAt,
      vehicle.updatedAt,
      vehicle.deletedAt ?? null,
      vehicle.localChangedAt ?? null,
    ]
  );
}

export async function loadAllFillUps(): Promise<FillUp[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<FillUpRow>(
    "SELECT * FROM fill_ups ORDER BY logged_at DESC"
  );
  return rows.map(mapFillUpRow);
}

export async function upsertFillUp(fillUp: FillUp): Promise<void> {
  await writeFillUp(await getDb(), fillUp);
}

async function writeFillUp(db: SQLite.SQLiteDatabase, fillUp: FillUp): Promise<void> {
  await db.runAsync(
    `INSERT INTO fill_ups (
      id, vehicle_id, fuel_amount, total_cost, odometer, fuel_variant,
      logged_at, station_name, location_label, country_code, latitude,
      longitude, local_benchmark_price, notes, full_fill, gauge_reading,
      created_at, updated_at, deleted_at, local_changed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      vehicle_id = excluded.vehicle_id,
      fuel_amount = excluded.fuel_amount,
      total_cost = excluded.total_cost,
      odometer = excluded.odometer,
      fuel_variant = excluded.fuel_variant,
      logged_at = excluded.logged_at,
      station_name = excluded.station_name,
      location_label = excluded.location_label,
      country_code = excluded.country_code,
      latitude = excluded.latitude,
      longitude = excluded.longitude,
      local_benchmark_price = excluded.local_benchmark_price,
      notes = excluded.notes,
      full_fill = excluded.full_fill,
      gauge_reading = excluded.gauge_reading,
      updated_at = excluded.updated_at,
      deleted_at = excluded.deleted_at,
      local_changed_at = COALESCE(excluded.local_changed_at, fill_ups.local_changed_at)`,
    [
      fillUp.id,
      fillUp.vehicleId,
      fillUp.fuelAmount,
      fillUp.totalCost,
      fillUp.odometer,
      fillUp.fuelVariant,
      fillUp.loggedAt,
      fillUp.stationName ?? null,
      fillUp.locationLabel ?? null,
      fillUp.countryCode ?? null,
      fillUp.latitude ?? null,
      fillUp.longitude ?? null,
      fillUp.localBenchmarkPrice ?? null,
      fillUp.notes ?? null,
      fillUp.fullFill ?? null,
      gaugeReadingToColumn(fillUp.gaugeReading),
      fillUp.createdAt,
      fillUp.updatedAt,
      fillUp.deletedAt ?? null,
      fillUp.localChangedAt ?? null,
    ]
  );
}

export async function upsertVehicleWithFillUps(
  vehicle: Vehicle,
  fillUps: FillUp[]
): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await writeVehicle(db, vehicle);
    for (const fillUp of fillUps) await writeFillUp(db, fillUp);
  });
}

export async function getMetaValue(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM sync_meta WHERE key = ?",
    [key]
  );
  return row?.value ?? null;
}

export async function setMetaValue(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO sync_meta (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value]
  );
}

export async function eraseAll(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync("DELETE FROM fill_ups");
    await db.runAsync("DELETE FROM vehicles");
    await db.runAsync("DELETE FROM sync_meta WHERE key = ?", [
      ACTIVE_VEHICLE_META_KEY,
    ]);
    await db.runAsync("DELETE FROM sync_meta WHERE substr(key, 1, ?) = ?", [
      SCAN_META_PREFIX.length,
      SCAN_META_PREFIX,
    ]);
  });
}

export async function eraseRecords({
  vehicleIds,
  fillUpIds,
}: RecordIds): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const id of fillUpIds) {
      await db.runAsync("DELETE FROM fill_ups WHERE id = ?", [id]);
    }
    for (const id of vehicleIds) {
      await db.runAsync("DELETE FROM vehicles WHERE id = ?", [id]);
      await db.runAsync("DELETE FROM sync_meta WHERE key = ? AND value = ?", [
        ACTIVE_VEHICLE_META_KEY,
        id,
      ]);
    }
  });
}
