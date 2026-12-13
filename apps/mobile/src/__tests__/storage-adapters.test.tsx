import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { FillUp, Vehicle } from "@octane/core";
import {
  createMemoryStorageAdapter,
  type OctaneStorageAdapter,
} from "../services/storage-shared";

type SqlParams = (string | number | null)[];

/** An expo-sqlite database backed by Node's own SQLite, so the adapter's real SQL runs. */
function mockNodeSqliteDatabase() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require("node:sqlite") as typeof import("node:sqlite");
  const db = new DatabaseSync(":memory:");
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

    it("leaves storage ready for new Vehicles and Fill-Ups", async () => {
      await storage.eraseAll();
      await storage.upsertVehicle(vehicle("veh-new"));
      await storage.upsertFillUp(fillUp("fill-new", "veh-new"));

      expect((await storage.loadAllVehicles()).map((v) => v.id)).toEqual(["veh-new"]);
      expect((await storage.loadAllFillUps()).map((f) => f.id)).toEqual(["fill-new"]);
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
