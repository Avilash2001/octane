import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { FillUp, Vehicle } from "@octane/core";
import {
  createMemoryStorageAdapter,
  FILL_UP_DRAFT_META_KEY,
  SCAN_META_PREFIX,
  type OctaneStorageAdapter,
} from "../services/storage-shared";

type SqlParams = (string | number | null)[];

/**
 * SQL the next opened database already holds, such as an older app version's
 * schema and rows. Reset after each open.
 */
let mockExistingSql: string | null = null;

/** An expo-sqlite database backed by Node's own SQLite, so the adapter's real SQL runs. */
function mockNodeSqliteDatabase() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require("node:sqlite") as typeof import("node:sqlite");
  const db = new DatabaseSync(":memory:");
  if (mockExistingSql) db.exec(mockExistingSql);
  mockExistingSql = null;
  return {
    execAsync: async (sql: string) => db.exec(sql),
    runAsync: async (sql: string, params: SqlParams = []) => {
      db.prepare(sql).run(...params);
    },
    getAllAsync: async (sql: string, params: SqlParams = []) =>
      db.prepare(sql).all(...params),
    getFirstAsync: async (sql: string, params: SqlParams = []) =>
      db.prepare(sql).get(...params) ?? null,
    withTransactionAsync: async (task: () => Promise<void>) => {
      db.exec("BEGIN");
      try {
        await task();
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
  };
}

jest.mock("expo-sqlite", () => ({
  openDatabaseAsync: async () => mockNodeSqliteDatabase(),
}));

function installFakeLocalStorage() {
  const items = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

/** Loads a storage module afresh, so each test starts from an empty store. */
function freshModuleAdapter(path: string): OctaneStorageAdapter {
  let adapter!: OctaneStorageAdapter;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    adapter = require(path) as OctaneStorageAdapter;
  });
  return adapter;
}

const ADAPTERS: { name: string; create: () => OctaneStorageAdapter }[] = [
  { name: "in-memory", create: () => createMemoryStorageAdapter() },
  { name: "SQLite", create: () => freshModuleAdapter("../services/storage") },
  {
    name: "web",
    create: () => {
      installFakeLocalStorage();
      return freshModuleAdapter("../services/storage.web");
    },
  },
];

function vehicle(id: string, overrides: Partial<Vehicle> = {}): Vehicle {
  return {
    id,
    name: `Vehicle ${id}`,
    distanceUnit: "km",
    volumeUnit: "L",
    currency: "INR",
    defaultFuelVariant: "petrol_normal",
    accentColor: "#DFC07C",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    deletedAt: null,
    ...overrides,
  };
}

function fillUp(id: string, vehicleId: string, overrides: Partial<FillUp> = {}): FillUp {
  return {
    id,
    vehicleId,
    fuelAmount: 30,
    totalCost: 3000,
    odometer: 1000,
    fuelVariant: "petrol_normal",
    loggedAt: "2026-02-01T00:00:00.000Z",
    createdAt: "2026-02-01T00:00:00.000Z",
    updatedAt: "2026-02-01T00:00:00.000Z",
    deletedAt: null,
    ...overrides,
  };
}

describe.each(ADAPTERS)("$name storage adapter", ({ create }) => {
  let storage: OctaneStorageAdapter;

  beforeEach(async () => {
    storage = create();
    await storage.upsertVehicle(vehicle("veh-1"));
    await storage.upsertVehicle(
      vehicle("veh-archived", { deletedAt: "2026-03-01T00:00:00.000Z" })
    );
    await storage.upsertFillUp(fillUp("fill-1", "veh-1"));
    await storage.upsertFillUp(
      fillUp("fill-deleted", "veh-1", { deletedAt: "2026-03-01T00:00:00.000Z" })
    );
    await storage.setMetaValue("active_vehicle_id", "veh-1");
    await storage.setMetaValue("benchmark_city", "Pune");
    await storage.setMetaValue("last_synced_at", "2026-04-01T00:00:00.000Z");
  });

  describe("eraseAll", () => {
    it("hard-deletes every Vehicle and Fill-Up, archived and deleted ones included", async () => {
      await storage.eraseAll();

      expect(await storage.loadAllVehicles()).toEqual([]);
      expect(await storage.loadAllFillUps()).toEqual([]);
    });

    it("clears the active vehicle and keeps every other setting", async () => {
      await storage.eraseAll();

      expect(await storage.getMetaValue("active_vehicle_id")).toBeNull();
      expect(await storage.getMetaValue("benchmark_city")).toBe("Pune");
      expect(await storage.getMetaValue("last_synced_at")).toBe(
        "2026-04-01T00:00:00.000Z"
      );
    });

    it("clears Scan's device-only state: the Fill-Up Draft and every Dashboard Layout", async () => {
      await storage.setMetaValue(FILL_UP_DRAFT_META_KEY, '{"startedAt":1}');
      await storage.setMetaValue(`${SCAN_META_PREFIX}dashboard_layout:veh-1`, "{}");
      await storage.setMetaValue(`${SCAN_META_PREFIX}dashboard_layout:veh-2`, "{}");

      await storage.eraseAll();

      expect(await storage.getMetaValue(FILL_UP_DRAFT_META_KEY)).toBeNull();
      expect(await storage.getMetaValue(`${SCAN_META_PREFIX}dashboard_layout:veh-1`)).toBeNull();
      expect(await storage.getMetaValue(`${SCAN_META_PREFIX}dashboard_layout:veh-2`)).toBeNull();
      expect(await storage.getMetaValue("benchmark_city")).toBe("Pune");
    });

    it("leaves storage ready for new Vehicles and Fill-Ups", async () => {
      await storage.eraseAll();
      await storage.upsertVehicle(vehicle("veh-new"));
      await storage.upsertFillUp(fillUp("fill-new", "veh-new"));

      expect((await storage.loadAllVehicles()).map((v) => v.id)).toEqual(["veh-new"]);
      expect((await storage.loadAllFillUps()).map((f) => f.id)).toEqual(["fill-new"]);
    });
  });

  describe("Local Change Marker", () => {
    const EDITED_HERE = "2026-05-01T00:00:00.000Z";

    it("stores this phone's marker with each record", async () => {
      await storage.upsertVehicle(vehicle("veh-1", { localChangedAt: EDITED_HERE }));
      await storage.upsertFillUp(fillUp("fill-1", "veh-1", { localChangedAt: EDITED_HERE }));

      const stored = await storage.loadAllVehicles();
      expect(stored.find((v) => v.id === "veh-1")?.localChangedAt).toBe(EDITED_HERE);
      const fills = await storage.loadAllFillUps();
      expect(fills.find((f) => f.id === "fill-1")?.localChangedAt).toBe(EDITED_HERE);
    });

    it("keeps the stored marker when a pulled record without one replaces the row", async () => {
      await storage.upsertVehicle(vehicle("veh-1", { localChangedAt: EDITED_HERE }));
      await storage.upsertFillUp(fillUp("fill-1", "veh-1", { localChangedAt: EDITED_HERE }));

      const pulledAt = "2027-01-01T00:00:00.000Z";
      await storage.upsertVehicle(
        vehicle("veh-1", { name: "Pulled", updatedAt: pulledAt, localChangedAt: null })
      );
      await storage.upsertFillUp(
        fillUp("fill-1", "veh-1", { totalCost: 999, updatedAt: pulledAt })
      );

      const v = (await storage.loadAllVehicles()).find((x) => x.id === "veh-1");
      expect(v).toMatchObject({ name: "Pulled", updatedAt: pulledAt, localChangedAt: EDITED_HERE });
      const f = (await storage.loadAllFillUps()).find((x) => x.id === "fill-1");
      expect(f).toMatchObject({ totalCost: 999, updatedAt: pulledAt, localChangedAt: EDITED_HERE });
    });

    it("leaves a pulled record that was never changed here without a marker", async () => {
      await storage.upsertVehicle(vehicle("veh-pulled", { localChangedAt: null }));
      await storage.upsertFillUp(fillUp("fill-pulled", "veh-pulled"));

      const v = (await storage.loadAllVehicles()).find((x) => x.id === "veh-pulled");
      expect(v?.localChangedAt ?? null).toBeNull();
      const f = (await storage.loadAllFillUps()).find((x) => x.id === "fill-pulled");
      expect(f?.localChangedAt ?? null).toBeNull();
    });

    it("moves the marker on a later local write", async () => {
      const later = "2026-06-01T00:00:00.000Z";
      await storage.upsertFillUp(fillUp("fill-1", "veh-1", { localChangedAt: EDITED_HERE }));
      await storage.upsertFillUp(fillUp("fill-1", "veh-1", { localChangedAt: later }));

      const f = (await storage.loadAllFillUps()).find((x) => x.id === "fill-1");
      expect(f?.localChangedAt).toBe(later);
    });
  });

  describe("fuel-estimate fields", () => {
    it("stores Full Fill, Gauge Reading and the gauge, and clears them", async () => {
      await storage.upsertVehicle(
        vehicle("veh-1", { tankCapacity: 5.1, gauge: { type: "bars", barCount: 5 } })
      );
      await storage.upsertFillUp(
        fillUp("fill-1", "veh-1", { fullFill: "full", gaugeReading: 2 })
      );
      await storage.upsertFillUp(
        fillUp("fill-2", "veh-1", { fullFill: "partial", gaugeReading: "reserve" })
      );

      const v = (await storage.loadAllVehicles()).find((x) => x.id === "veh-1");
      expect(v).toMatchObject({ tankCapacity: 5.1, gauge: { type: "bars", barCount: 5 } });
      const fills = await storage.loadAllFillUps();
      expect(fills.find((f) => f.id === "fill-1")).toMatchObject({
        fullFill: "full",
        gaugeReading: 2,
      });
      expect(fills.find((f) => f.id === "fill-2")).toMatchObject({
        fullFill: "partial",
        gaugeReading: "reserve",
      });

      await storage.upsertVehicle(vehicle("veh-1", { gauge: { type: "needle" } }));
      await storage.upsertFillUp(fillUp("fill-1", "veh-1", { fullFill: null, gaugeReading: 0 }));

      const edited = (await storage.loadAllVehicles()).find((x) => x.id === "veh-1");
      expect(edited?.gauge).toEqual({ type: "needle" });
      const editedFill = (await storage.loadAllFillUps()).find((f) => f.id === "fill-1");
      expect(editedFill?.fullFill ?? null).toBeNull();
      expect(editedFill?.gaugeReading).toBe(0);
    });

    it("leaves them unknown on records that never had them", async () => {
      const v = (await storage.loadAllVehicles()).find((x) => x.id === "veh-1");
      expect(v?.gauge ?? null).toBeNull();
      const f = (await storage.loadAllFillUps()).find((x) => x.id === "fill-1");
      expect(f?.fullFill ?? null).toBeNull();
      expect(f?.gaugeReading ?? null).toBeNull();
    });
  });

  describe("upsertVehicleWithFillUps", () => {
    const EDITED_AT = "2026-05-01T00:00:00.000Z";

    it("saves the edited Vehicle and its converted Fill-Ups together", async () => {
      await storage.upsertVehicle(vehicle("veh-1", { year: 2021, makeModel: "Hyundai Creta" }));

      await storage.upsertVehicleWithFillUps(
        vehicle("veh-1", {
          name: "Weekend Creta",
          distanceUnit: "mi",
          volumeUnit: "gal",
          updatedAt: EDITED_AT,
          localChangedAt: EDITED_AT,
        }),
        [fillUp("fill-1", "veh-1", { odometer: 621, updatedAt: EDITED_AT, localChangedAt: EDITED_AT })]
      );

      const v = (await storage.loadAllVehicles()).find((x) => x.id === "veh-1");
      expect(v).toMatchObject({
        name: "Weekend Creta",
        distanceUnit: "mi",
        volumeUnit: "gal",
        updatedAt: EDITED_AT,
        localChangedAt: EDITED_AT,
      });
      // Cleared fields stay cleared.
      expect(v?.year ?? null).toBeNull();
      expect(v?.makeModel ?? null).toBeNull();
      const fills = await storage.loadAllFillUps();
      expect(fills.find((f) => f.id === "fill-1")).toMatchObject({
        odometer: 621,
        localChangedAt: EDITED_AT,
      });
      expect(fills.find((f) => f.id === "fill-deleted")?.odometer).toBe(1000);
    });

    it("saves a Vehicle edit that touches no Fill-Ups", async () => {
      await storage.upsertVehicleWithFillUps(
        vehicle("veh-1", { name: "Renamed", updatedAt: EDITED_AT, localChangedAt: EDITED_AT }),
        []
      );
      const v = (await storage.loadAllVehicles()).find((x) => x.id === "veh-1");
      expect(v?.name).toBe("Renamed");
    });
  });

  describe("eraseRecords", () => {
    it("hard-deletes only the given Vehicles and Fill-Ups", async () => {
      await storage.upsertFillUp(fillUp("fill-2", "veh-archived"));

      await storage.eraseRecords({
        vehicleIds: ["veh-archived"],
        fillUpIds: ["fill-1", "fill-2"],
      });

      expect((await storage.loadAllVehicles()).map((v) => v.id)).toEqual(["veh-1"]);
      expect((await storage.loadAllFillUps()).map((f) => f.id)).toEqual([
        "fill-deleted",
      ]);
    });

    it("keeps the active vehicle unless it is erased, and every other setting", async () => {
      await storage.eraseRecords({ vehicleIds: ["veh-archived"], fillUpIds: [] });
      expect(await storage.getMetaValue("active_vehicle_id")).toBe("veh-1");

      await storage.eraseRecords({
        vehicleIds: ["veh-1"],
        fillUpIds: ["fill-1", "fill-deleted"],
      });
      expect(await storage.getMetaValue("active_vehicle_id")).toBeNull();
      expect(await storage.getMetaValue("benchmark_city")).toBe("Pune");
      expect(await storage.getMetaValue("last_synced_at")).toBe(
        "2026-04-01T00:00:00.000Z"
      );
    });
  });
});

describe("SQLite Vehicle edits", () => {
  it("save all or none: a Fill-Up that fails leaves the Vehicle as it was", async () => {
    const storage = freshModuleAdapter("../services/storage");
    await storage.upsertVehicle(vehicle("veh-1"));
    await storage.upsertFillUp(fillUp("fill-1", "veh-1"));

    await expect(
      storage.upsertVehicleWithFillUps(vehicle("veh-1", { distanceUnit: "mi" }), [
        fillUp("fill-1", "veh-1", { odometer: 621 }),
        // fuel_amount is NOT NULL: this row fails after the others were written.
        fillUp("fill-bad", "veh-1", { fuelAmount: null as unknown as number }),
      ])
    ).rejects.toThrow();

    const v = (await storage.loadAllVehicles()).find((x) => x.id === "veh-1");
    expect(v?.distanceUnit).toBe("km");
    const fills = await storage.loadAllFillUps();
    expect(fills.map((f) => [f.id, f.odometer])).toEqual([["fill-1", 1000]]);
  });
});

describe("SQLite storage made by an earlier version", () => {
  // The 0.3.0 schema, before the Local Change Marker (#21).
  const V0_3_0_SCHEMA = `
    CREATE TABLE vehicles (
      id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, make_model TEXT, year INTEGER,
      license_plate TEXT, distance_unit TEXT NOT NULL, volume_unit TEXT NOT NULL,
      currency TEXT NOT NULL, default_fuel_variant TEXT NOT NULL, tank_capacity REAL,
      accent_color TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      deleted_at TEXT
    );
    CREATE TABLE fill_ups (
      id TEXT PRIMARY KEY NOT NULL, vehicle_id TEXT NOT NULL, fuel_amount REAL NOT NULL,
      total_cost REAL NOT NULL, odometer REAL NOT NULL, fuel_variant TEXT NOT NULL,
      logged_at TEXT NOT NULL, station_name TEXT, location_label TEXT, country_code TEXT,
      latitude REAL, longitude REAL, local_benchmark_price REAL, notes TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
    );
    CREATE TABLE sync_meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
    INSERT INTO vehicles VALUES ('veh-old', 'Old', NULL, NULL, NULL, 'km', 'L', 'INR',
      'petrol_normal', NULL, '#DFC07C', '2026-01-01T00:00:00.000Z',
      '2026-01-01T00:00:00.000Z', NULL);
    INSERT INTO fill_ups VALUES ('fill-old', 'veh-old', 30, 3000, 1000, 'petrol_normal',
      '2026-02-01T00:00:00.000Z', NULL, NULL, NULL, NULL, NULL, NULL, NULL,
      '2026-02-01T00:00:00.000Z', '2026-02-01T00:00:00.000Z', NULL);
    INSERT INTO sync_meta VALUES ('benchmark_city', 'Pune');
  `;

  it("keeps its records and settings, with no marker on the old records", async () => {
    mockExistingSql = V0_3_0_SCHEMA;
    const storage = freshModuleAdapter("../services/storage");

    const vehicles = await storage.loadAllVehicles();
    expect(vehicles.map((v) => v.id)).toEqual(["veh-old"]);
    expect(vehicles[0]?.localChangedAt ?? null).toBeNull();
    const fills = await storage.loadAllFillUps();
    expect(fills.map((f) => f.id)).toEqual(["fill-old"]);
    expect(fills[0]?.localChangedAt ?? null).toBeNull();
    expect(await storage.getMetaValue("benchmark_city")).toBe("Pune");
  });

  it("stores the marker on records written after the upgrade", async () => {
    mockExistingSql = V0_3_0_SCHEMA;
    const storage = freshModuleAdapter("../services/storage");
    const editedHere = "2026-12-14T10:00:00.000Z";

    await storage.upsertFillUp(fillUp("fill-old", "veh-old", { localChangedAt: editedHere }));
    await storage.upsertVehicle(vehicle("veh-new", { localChangedAt: editedHere }));

    const fills = await storage.loadAllFillUps();
    expect(fills.find((f) => f.id === "fill-old")?.localChangedAt).toBe(editedHere);
    const vehicles = await storage.loadAllVehicles();
    expect(vehicles.find((v) => v.id === "veh-new")?.localChangedAt).toBe(editedHere);
  });

  // The upgrade has already run, or its column exists without the version bump.
  const WITH_MARKER_COLUMN = `${V0_3_0_SCHEMA}
    ALTER TABLE vehicles ADD COLUMN local_changed_at TEXT;
    ALTER TABLE fill_ups ADD COLUMN local_changed_at TEXT;
    UPDATE fill_ups SET local_changed_at = '2026-12-14T10:00:00.000Z';
  `;

  // The fuel-estimate upgrade has already run, or its columns exist without the version bump.
  const WITH_FUEL_ESTIMATE_COLUMNS = `${WITH_MARKER_COLUMN}
    ALTER TABLE vehicles ADD COLUMN gauge_type TEXT;
    ALTER TABLE vehicles ADD COLUMN gauge_bar_count INTEGER;
    ALTER TABLE fill_ups ADD COLUMN full_fill TEXT;
    ALTER TABLE fill_ups ADD COLUMN gauge_reading TEXT;
    UPDATE fill_ups SET full_fill = 'full', gauge_reading = 'reserve';
  `;

  it("stores the fuel-estimate fields on its records after the upgrade", async () => {
    mockExistingSql = V0_3_0_SCHEMA;
    const storage = freshModuleAdapter("../services/storage");

    expect((await storage.loadAllFillUps())[0]?.fullFill ?? null).toBeNull();
    await storage.upsertVehicle(vehicle("veh-old", { gauge: { type: "bars", barCount: 6 } }));
    await storage.upsertFillUp(
      fillUp("fill-old", "veh-old", { fullFill: "partial", gaugeReading: 3 })
    );

    expect((await storage.loadAllVehicles())[0]?.gauge).toEqual({ type: "bars", barCount: 6 });
    expect((await storage.loadAllFillUps())[0]).toMatchObject({
      fullFill: "partial",
      gaugeReading: 3,
    });
  });

  it("keeps the fuel-estimate fields of a database that already has them", async () => {
    mockExistingSql = `${WITH_FUEL_ESTIMATE_COLUMNS} PRAGMA user_version = 1;`;
    const storage = freshModuleAdapter("../services/storage");

    expect((await storage.loadAllFillUps())[0]).toMatchObject({
      fullFill: "full",
      gaugeReading: "reserve",
    });
  });

  it.each([
    ["upgraded for the marker", `${WITH_MARKER_COLUMN} PRAGMA user_version = 1;`],
    ["holding the column at version 0", WITH_MARKER_COLUMN],
    ["already fully upgraded", `${WITH_FUEL_ESTIMATE_COLUMNS} PRAGMA user_version = 2;`],
    ["holding every column at version 1", `${WITH_FUEL_ESTIMATE_COLUMNS} PRAGMA user_version = 1;`],
  ])("opens a database %s and keeps its markers", async (_label, existingSql) => {
    mockExistingSql = existingSql;
    const storage = freshModuleAdapter("../services/storage");

    const fills = await storage.loadAllFillUps();
    expect(fills.map((f) => [f.id, f.localChangedAt])).toEqual([
      ["fill-old", "2026-12-14T10:00:00.000Z"],
    ]);
    expect((await storage.loadAllVehicles()).map((v) => v.id)).toEqual(["veh-old"]);
  });
});
