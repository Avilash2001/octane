import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FillUp, Vehicle } from "@octane/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  mergeLastWriteWins,
  syncWithSupabase,
  toRemoteFillUp,
  toRemoteVehicle,
} from "../sync-engine.ts";

describe("Octane sync engine LWW merge", () => {
  const baseVehicle: Vehicle = {
    id: "v1",
    name: "GTI",
    distanceUnit: "km",
    volumeUnit: "L",
    currency: "INR",
    defaultFuelVariant: "petrol_xp95",
    accentColor: "#F59E0B",
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-01T10:00:00.000Z",
  };

  it("pushes local-only items and pulls remote-only items", () => {
    const localOnly: Vehicle = { ...baseVehicle, id: "local-1" };
    const remoteOnly: Vehicle = { ...baseVehicle, id: "remote-1" };

    const result = mergeLastWriteWins([localOnly], [remoteOnly]);
    assert.equal(result.toPush.length, 1);
    assert.equal(result.toPush[0]?.id, "local-1");
    assert.equal(result.toSaveLocally.length, 1);
    assert.equal(result.toSaveLocally[0]?.id, "remote-1");
  });

  it("picks newer updatedAt on conflict", () => {
    const olderLocal: Vehicle = {
      ...baseVehicle,
      name: "Old Name",
      updatedAt: "2026-11-02T10:00:00.000Z",
    };
    const newerRemote: Vehicle = {
      ...baseVehicle,
      name: "New Name",
      updatedAt: "2026-11-03T10:00:00.000Z",
    };

    const result = mergeLastWriteWins([olderLocal], [newerRemote]);
    assert.equal(result.toSaveLocally.length, 1);
    assert.equal(result.toSaveLocally[0]?.name, "New Name");
    assert.equal(result.toPush.length, 0);
  });
});

interface CloudRow {
  id: string;
  user_id: string;
}

interface FakeCloud {
  erasePoint: string | null;
  vehicles: CloudRow[];
  fillUps: CloudRow[];
}

/** A Supabase client holding one Sync Profile's rows in memory. */
function fakeClient(cloud: FakeCloud): SupabaseClient {
  const rowsOf = (table: string) => {
    if (table === "vehicles") return cloud.vehicles;
    if (table === "fill_ups") return cloud.fillUps;
    throw new Error(`unexpected table ${table}`);
  };
  return {
    from(table: string) {
      return {
        select() {
          return {
            eq(_column: string, userId: string) {
              if (table === "erase_points") {
                return {
                  maybeSingle: async () => ({
                    data:
                      cloud.erasePoint === null
                        ? null
                        : { erase_point: cloud.erasePoint },
                    error: null,
                  }),
                };
              }
              const rows = rowsOf(table).filter((r) => r.user_id === userId);
              return Promise.resolve({ data: rows, error: null });
            },
          };
        },
        // Like Postgres: an existing row takes only the columns the row sent.
        async upsert(upserted: CloudRow[]) {
          const rows = rowsOf(table);
          for (const row of upserted) {
            const at = rows.findIndex((r) => r.id === row.id);
            if (at >= 0) rows[at] = { ...rows[at], ...row };
            else rows.push(row);
          }
          return { error: null };
        },
      };
    },
  } as unknown as SupabaseClient;
}

const USER = "user-1";

/** A Vehicle this device last wrote at `updatedAt`, by its own clock. */
function vehicle(id: string, updatedAt: string): Vehicle {
  return {
    id,
    name: `Vehicle ${id}`,
    distanceUnit: "km",
    volumeUnit: "L",
    currency: "INR",
    defaultFuelVariant: "petrol_normal",
    accentColor: "#F59E0B",
    createdAt: updatedAt,
    updatedAt,
    deletedAt: null,
    localChangedAt: updatedAt,
  };
}

/** A Fill-Up this device last wrote at `updatedAt`, by its own clock. */
function fillUp(id: string, vehicleId: string, updatedAt: string): FillUp {
  return {
    id,
    vehicleId,
    fuelAmount: 30,
    totalCost: 3000,
    odometer: 1000,
    fuelVariant: "petrol_normal",
    loggedAt: updatedAt,
    createdAt: updatedAt,
    updatedAt,
    deletedAt: null,
    localChangedAt: updatedAt,
  };
}

/** A record this device only pulled: it carries another device's `updatedAt` and no local change. */
function pulled<T extends Vehicle | FillUp>(record: T): T {
  return { ...record, localChangedAt: null };
}

/** A device with local records, run through one Sync Now. */
async function syncDevice(params: {
  cloud: FakeCloud;
  vehicles: Vehicle[];
  fillUps: FillUp[];
  handledErasePoint: string | null;
  lastSyncedAt: string | null;
}) {
  const device = {
    vehicles: new Map(params.vehicles.map((v) => [v.id, v])),
    fillUps: new Map(params.fillUps.map((f) => [f.id, f])),
  };
  const result = await syncWithSupabase({
    client: fakeClient(params.cloud),
    userId: USER,
    localVehicles: params.vehicles,
    localFillUps: params.fillUps,
    handledErasePoint: params.handledErasePoint,
    lastSyncedAt: params.lastSyncedAt,
    applyRemoteVehicles: async (vs) => {
      for (const v of vs) device.vehicles.set(v.id, v);
    },
    applyRemoteFillUps: async (fs) => {
      for (const f of fs) device.fillUps.set(f.id, f);
    },
    eraseLocalRecords: async ({ vehicleIds, fillUpIds }) => {
      for (const id of vehicleIds) device.vehicles.delete(id);
      for (const id of fillUpIds) device.fillUps.delete(id);
    },
  });
  return {
    result,
    device,
    deviceVehicleIds: [...device.vehicles.keys()].sort(),
    deviceFillUpIds: [...device.fillUps.keys()].sort(),
    cloudVehicleIds: params.cloud.vehicles.map((r) => r.id).sort(),
    cloudFillUpIds: params.cloud.fillUps.map((r) => r.id).sort(),
  };
}

const ERASE_POINT = "2026-12-10T09:30:00.123456+00:00";
const LAST_SYNC = "2026-12-05T12:00:00.000Z";
const BEFORE_SYNC = "2026-12-01T08:00:00.000Z";
const AFTER_SYNC = "2026-12-08T18:00:00.000Z";

describe("syncWithSupabase and the Erase Point", () => {
  it("merges as usual when the Sync Profile has no Erase Point", async () => {
    const cloud: FakeCloud = {
      erasePoint: null,
      vehicles: [toRemoteVehicle(vehicle("remote-v", BEFORE_SYNC), USER)],
      fillUps: [],
    };

    const run = await syncDevice({
      cloud,
      vehicles: [vehicle("old-v", BEFORE_SYNC)],
      fillUps: [fillUp("old-f", "old-v", BEFORE_SYNC)],
      handledErasePoint: null,
      lastSyncedAt: LAST_SYNC,
    });

    assert.equal(run.result.eraseApplied, false);
    assert.equal(run.result.erasePoint, null);
    assert.deepEqual(run.deviceVehicleIds, ["old-v", "remote-v"]);
    assert.deepEqual(run.deviceFillUpIds, ["old-f"]);
    assert.deepEqual(run.cloudVehicleIds, ["old-v", "remote-v"]);
    assert.deepEqual(run.cloudFillUpIds, ["old-f"]);
  });

  it("keeps and pushes only records changed since the last sync, and returns the new Erase Point", async () => {
    const cloud: FakeCloud = { erasePoint: ERASE_POINT, vehicles: [], fillUps: [] };

    const run = await syncDevice({
      cloud,
      vehicles: [vehicle("old-v", BEFORE_SYNC), vehicle("new-v", AFTER_SYNC)],
      fillUps: [
        fillUp("old-f", "old-v", BEFORE_SYNC),
        fillUp("new-f", "new-v", AFTER_SYNC),
      ],
      handledErasePoint: null,
      lastSyncedAt: LAST_SYNC,
    });

    assert.equal(run.result.eraseApplied, true);
    assert.equal(run.result.erasePoint, ERASE_POINT);
    assert.deepEqual(run.deviceVehicleIds, ["new-v"]);
    assert.deepEqual(run.deviceFillUpIds, ["new-f"]);
    assert.deepEqual(run.cloudVehicleIds, ["new-v"]);
    assert.deepEqual(run.cloudFillUpIds, ["new-f"]);
  });

  it("keeps an unchanged Vehicle that a surviving Fill-Up belongs to", async () => {
    const cloud: FakeCloud = { erasePoint: ERASE_POINT, vehicles: [], fillUps: [] };

    const run = await syncDevice({
      cloud,
      vehicles: [vehicle("old-v", BEFORE_SYNC)],
      fillUps: [
        fillUp("old-f", "old-v", BEFORE_SYNC),
        fillUp("new-f", "old-v", AFTER_SYNC),
      ],
      handledErasePoint: null,
      lastSyncedAt: LAST_SYNC,
    });

    assert.deepEqual(run.deviceVehicleIds, ["old-v"]);
    assert.deepEqual(run.deviceFillUpIds, ["new-f"]);
    assert.deepEqual(run.cloudVehicleIds, ["old-v"]);
    assert.deepEqual(run.cloudFillUpIds, ["new-f"]);
  });

  it("erases records deleted since the last sync instead of pushing them", async () => {
    const cloud: FakeCloud = { erasePoint: ERASE_POINT, vehicles: [], fillUps: [] };

    const run = await syncDevice({
      cloud,
      vehicles: [
        { ...vehicle("deleted-v", AFTER_SYNC), createdAt: BEFORE_SYNC, deletedAt: AFTER_SYNC },
        vehicle("new-v", AFTER_SYNC),
      ],
      fillUps: [
        { ...fillUp("deleted-f", "new-v", AFTER_SYNC), createdAt: BEFORE_SYNC, deletedAt: AFTER_SYNC },
      ],
      handledErasePoint: null,
      lastSyncedAt: LAST_SYNC,
    });

    assert.deepEqual(run.deviceVehicleIds, ["new-v"]);
    assert.deepEqual(run.deviceFillUpIds, []);
    assert.deepEqual(run.cloudVehicleIds, ["new-v"]);
    assert.deepEqual(run.cloudFillUpIds, []);
  });

  it("keeps a deleted Vehicle that a surviving Fill-Up belongs to", async () => {
    const cloud: FakeCloud = { erasePoint: ERASE_POINT, vehicles: [], fillUps: [] };

    const run = await syncDevice({
      cloud,
      vehicles: [
        { ...vehicle("deleted-v", AFTER_SYNC), createdAt: BEFORE_SYNC, deletedAt: AFTER_SYNC },
      ],
      fillUps: [fillUp("new-f", "deleted-v", AFTER_SYNC)],
      handledErasePoint: null,
      lastSyncedAt: LAST_SYNC,
    });

    assert.deepEqual(run.deviceVehicleIds, ["deleted-v"]);
    assert.deepEqual(run.cloudVehicleIds, ["deleted-v"]);
    assert.deepEqual(run.cloudFillUpIds, ["new-f"]);
  });

  it("still pulls what other devices pushed after the erase", async () => {
    const cloud: FakeCloud = {
      erasePoint: ERASE_POINT,
      vehicles: [toRemoteVehicle(vehicle("other-v", "2026-12-11T00:00:00.000Z"), USER)],
      fillUps: [],
    };

    const run = await syncDevice({
      cloud,
      vehicles: [vehicle("old-v", BEFORE_SYNC)],
      fillUps: [],
      handledErasePoint: null,
      lastSyncedAt: LAST_SYNC,
    });

    assert.deepEqual(run.deviceVehicleIds, ["other-v"]);
    assert.deepEqual(run.cloudVehicleIds, ["other-v"]);
  });

  it("drops erased records on a device whose clock runs fast", async () => {
    // A year ahead: every timestamp of this device is later than the Erase Point.
    const cloud: FakeCloud = { erasePoint: ERASE_POINT, vehicles: [], fillUps: [] };

    const run = await syncDevice({
      cloud,
      vehicles: [
        vehicle("old-v", "2027-12-01T08:00:00.000Z"),
        vehicle("new-v", "2027-12-08T18:00:00.000Z"),
      ],
      fillUps: [fillUp("old-f", "old-v", "2027-12-01T08:00:00.000Z")],
      handledErasePoint: null,
      lastSyncedAt: "2027-12-05T12:00:00.000Z",
    });

    assert.equal(run.result.eraseApplied, true);
    assert.deepEqual(run.deviceVehicleIds, ["new-v"]);
    assert.deepEqual(run.deviceFillUpIds, []);
    assert.deepEqual(run.cloudVehicleIds, ["new-v"]);
    assert.deepEqual(run.cloudFillUpIds, []);
  });

  it("erases a record pulled from a phone whose clock runs fast, and never pushes it back", async () => {
    // Another phone, a year ahead, wrote these; this device pulled them and never touched them.
    const cloud: FakeCloud = { erasePoint: ERASE_POINT, vehicles: [], fillUps: [] };

    const run = await syncDevice({
      cloud,
      vehicles: [pulled(vehicle("fast-v", "2027-12-08T18:00:00.000Z"))],
      fillUps: [pulled(fillUp("fast-f", "fast-v", "2027-12-08T18:00:00.000Z"))],
      handledErasePoint: null,
      lastSyncedAt: LAST_SYNC,
    });

    assert.equal(run.result.eraseApplied, true);
    assert.deepEqual(run.deviceVehicleIds, []);
    assert.deepEqual(run.deviceFillUpIds, []);
    assert.deepEqual(run.cloudVehicleIds, []);
    assert.deepEqual(run.cloudFillUpIds, []);
  });

  it("keeps and pushes a record changed here since the last sync, whatever its updatedAt", async () => {
    // updatedAt came from a phone whose clock runs slow; this device changed the record after its last sync.
    const cloud: FakeCloud = { erasePoint: ERASE_POINT, vehicles: [], fillUps: [] };

    const run = await syncDevice({
      cloud,
      vehicles: [{ ...vehicle("slow-v", BEFORE_SYNC), localChangedAt: AFTER_SYNC }],
      fillUps: [{ ...fillUp("slow-f", "slow-v", BEFORE_SYNC), localChangedAt: AFTER_SYNC }],
      handledErasePoint: null,
      lastSyncedAt: LAST_SYNC,
    });

    assert.deepEqual(run.deviceVehicleIds, ["slow-v"]);
    assert.deepEqual(run.deviceFillUpIds, ["slow-f"]);
    assert.deepEqual(run.cloudVehicleIds, ["slow-v"]);
    assert.deepEqual(run.cloudFillUpIds, ["slow-f"]);
  });

  it("erases records with no local change marker, such as ones stored before it existed", async () => {
    const cloud: FakeCloud = { erasePoint: ERASE_POINT, vehicles: [], fillUps: [] };
    const { localChangedAt: _v, ...legacyVehicle } = vehicle("legacy-v", AFTER_SYNC);
    const { localChangedAt: _f, ...legacyFillUp } = fillUp("legacy-f", "legacy-v", AFTER_SYNC);

    const run = await syncDevice({
      cloud,
      vehicles: [legacyVehicle],
      fillUps: [legacyFillUp],
      handledErasePoint: null,
      lastSyncedAt: LAST_SYNC,
    });

    assert.deepEqual(run.deviceVehicleIds, []);
    assert.deepEqual(run.deviceFillUpIds, []);
    assert.deepEqual(run.cloudVehicleIds, []);
  });

  it("never sends the local change marker to the cloud", async () => {
    const cloud: FakeCloud = { erasePoint: null, vehicles: [], fillUps: [] };

    await syncDevice({
      cloud,
      vehicles: [vehicle("v", AFTER_SYNC)],
      fillUps: [fillUp("f", "v", AFTER_SYNC)],
      handledErasePoint: null,
      lastSyncedAt: LAST_SYNC,
    });

    const keys = [...cloud.vehicles, ...cloud.fillUps].flatMap((r) => Object.keys(r));
    assert.equal(keys.some((k) => /changed/i.test(k)), false);
  });

  it("changes nothing for an Erase Point the device already handled", async () => {
    const cloud: FakeCloud = { erasePoint: ERASE_POINT, vehicles: [], fillUps: [] };

    const run = await syncDevice({
      cloud,
      vehicles: [vehicle("old-v", BEFORE_SYNC)],
      fillUps: [fillUp("old-f", "old-v", BEFORE_SYNC)],
      handledErasePoint: ERASE_POINT,
      lastSyncedAt: LAST_SYNC,
    });

    assert.equal(run.result.eraseApplied, false);
    assert.equal(run.result.erasePoint, null);
    assert.deepEqual(run.deviceVehicleIds, ["old-v"]);
    assert.deepEqual(run.deviceFillUpIds, ["old-f"]);
    assert.deepEqual(run.cloudVehicleIds, ["old-v"]);
  });

  it("treats the same Erase Point written another way as handled", async () => {
    const cloud: FakeCloud = { erasePoint: ERASE_POINT, vehicles: [], fillUps: [] };

    const run = await syncDevice({
      cloud,
      vehicles: [vehicle("old-v", BEFORE_SYNC)],
      fillUps: [],
      handledErasePoint: "2026-12-10T09:30:00.123Z",
      lastSyncedAt: LAST_SYNC,
    });

    assert.equal(run.result.eraseApplied, false);
    assert.deepEqual(run.deviceVehicleIds, ["old-v"]);
  });

  it("applies a later Erase Point than the one the device handled", async () => {
    const later = "2026-12-12T07:00:00.5+00:00";
    const cloud: FakeCloud = { erasePoint: later, vehicles: [], fillUps: [] };

    const run = await syncDevice({
      cloud,
      vehicles: [vehicle("old-v", BEFORE_SYNC)],
      fillUps: [],
      handledErasePoint: ERASE_POINT,
      lastSyncedAt: LAST_SYNC,
    });

    assert.equal(run.result.eraseApplied, true);
    assert.equal(run.result.erasePoint, later);
    assert.deepEqual(run.deviceVehicleIds, []);
  });

  it("keeps every record on a device that has never synced", async () => {
    const cloud: FakeCloud = { erasePoint: ERASE_POINT, vehicles: [], fillUps: [] };

    const run = await syncDevice({
      cloud,
      vehicles: [vehicle("old-v", BEFORE_SYNC)],
      fillUps: [fillUp("old-f", "old-v", BEFORE_SYNC)],
      handledErasePoint: null,
      lastSyncedAt: null,
    });

    assert.equal(run.result.eraseApplied, false);
    // Recorded anyway, so a later sync can't apply it to records made after it.
    assert.equal(run.result.erasePoint, ERASE_POINT);
    assert.deepEqual(run.deviceVehicleIds, ["old-v"]);
    assert.deepEqual(run.deviceFillUpIds, ["old-f"]);
    assert.deepEqual(run.cloudVehicleIds, ["old-v"]);
    assert.deepEqual(run.cloudFillUpIds, ["old-f"]);
  });
});

describe("syncWithSupabase and the fuel-estimate fields", () => {
  const EDITED_ELSEWHERE = "2026-12-12T07:00:00.000Z";

  const gaugedVehicle: Vehicle = {
    ...vehicle("veh-g", BEFORE_SYNC),
    tankCapacity: 5.1,
    gaugeType: "bars",
    gaugeBarCount: 5,
  };
  const fullFill: FillUp = {
    ...fillUp("fill-full", "veh-g", BEFORE_SYNC),
    fullFill: "full",
    gaugeReading: 2,
  };
  const reserveFill: FillUp = {
    ...fillUp("fill-reserve", "veh-g", BEFORE_SYNC),
    fullFill: "partial",
    gaugeReading: "reserve",
  };

  /** The cloud after a phone on this version pushed the gauged Vehicle and its Fill-Ups. */
  async function cloudWithGaugedRecords(): Promise<FakeCloud> {
    const cloud: FakeCloud = { erasePoint: null, vehicles: [], fillUps: [] };
    await syncDevice({
      cloud,
      vehicles: [gaugedVehicle],
      fillUps: [fullFill, reserveFill],
      handledErasePoint: null,
      lastSyncedAt: null,
    });
    return cloud;
  }

  function fuelFacts(f: FillUp | undefined) {
    return { fullFill: f?.fullFill, gaugeReading: f?.gaugeReading };
  }

  function gauge(v: Vehicle | undefined) {
    return { gaugeType: v?.gaugeType, gaugeBarCount: v?.gaugeBarCount };
  }

  it("carries Full Fill, Gauge Reading and the gauge to another phone", async () => {
    const cloud = await cloudWithGaugedRecords();

    const otherPhone = await syncDevice({
      cloud,
      vehicles: [],
      fillUps: [],
      handledErasePoint: null,
      lastSyncedAt: null,
    });

    const pulledVehicle = otherPhone.device.vehicles.get("veh-g");
    assert.deepEqual(gauge(pulledVehicle), { gaugeType: "bars", gaugeBarCount: 5 });
    assert.equal(pulledVehicle?.tankCapacity, 5.1);
    assert.deepEqual(fuelFacts(otherPhone.device.fillUps.get("fill-full")), {
      fullFill: "full",
      gaugeReading: 2,
    });
    assert.deepEqual(fuelFacts(otherPhone.device.fillUps.get("fill-reserve")), {
      fullFill: "partial",
      gaugeReading: "reserve",
    });
  });

  it("keeps them when a phone on an older app version edits the records", async () => {
    const cloud = await cloudWithGaugedRecords();
    // An older app maps no fuel-estimate columns, so its upsert leaves them out.
    const olderApp = fakeClient(cloud);
    const {
      gauge_type: _gaugeType,
      gauge_bar_count: _gaugeBarCount,
      ...olderVehicleRow
    } = toRemoteVehicle(
      { ...gaugedVehicle, name: "Renamed", updatedAt: EDITED_ELSEWHERE },
      USER
    );
    const {
      full_fill: _fullFill,
      gauge_reading: _gaugeReading,
      ...olderFillUpRow
    } = toRemoteFillUp(
      { ...fullFill, totalCost: 412.5, updatedAt: EDITED_ELSEWHERE },
      USER
    );
    await olderApp.from("vehicles").upsert([olderVehicleRow]);
    await olderApp.from("fill_ups").upsert([olderFillUpRow]);

    const thisPhone = await syncDevice({
      cloud,
      vehicles: [gaugedVehicle],
      fillUps: [fullFill, reserveFill],
      handledErasePoint: null,
      lastSyncedAt: LAST_SYNC,
    });

    const pulledVehicle = thisPhone.device.vehicles.get("veh-g");
    assert.equal(pulledVehicle?.name, "Renamed");
    assert.deepEqual(gauge(pulledVehicle), { gaugeType: "bars", gaugeBarCount: 5 });
    const pulledFill = thisPhone.device.fillUps.get("fill-full");
    assert.equal(pulledFill?.totalCost, 412.5);
    assert.deepEqual(fuelFacts(pulledFill), { fullFill: "full", gaugeReading: 2 });
  });

  it("pulls records written before the fields existed as unknown", async () => {
    const cloud = await cloudWithGaugedRecords();
    // A row from before the migration: every new column is null.
    cloud.vehicles.push({
      ...toRemoteVehicle(vehicle("veh-old", BEFORE_SYNC), USER),
      gauge_type: null,
      gauge_bar_count: null,
    } as CloudRow);
    cloud.fillUps.push({
      ...toRemoteFillUp(fillUp("fill-old", "veh-old", BEFORE_SYNC), USER),
      full_fill: null,
      gauge_reading: null,
    } as CloudRow);

    const otherPhone = await syncDevice({
      cloud,
      vehicles: [],
      fillUps: [],
      handledErasePoint: null,
      lastSyncedAt: null,
    });

    assert.deepEqual(gauge(otherPhone.device.vehicles.get("veh-old")), {
      gaugeType: null,
      gaugeBarCount: null,
    });
    assert.deepEqual(fuelFacts(otherPhone.device.fillUps.get("fill-old")), {
      fullFill: null,
      gaugeReading: null,
    });
  });
});
