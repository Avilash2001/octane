import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { FillUp, Vehicle } from "@octane/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import React from "react";
import { Alert } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import SyncProfileScreen from "../app/sync-profile";
import { toRemoteFillUp, toRemoteVehicle } from "@octane/sync";
import { createFixedLocationPort } from "../services/location-port";
import {
  createMemoryStorageAdapter,
  type OctaneStorageAdapter,
} from "../services/storage-shared";
import { OctaneStoreProvider, useOctaneStore } from "../state/octane-store";

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { version: "0.3.0" }, nativeAppVersion: null },
}));

const USER_ID = "user-123";
const ERASE_POINT = "2026-12-10T09:30:00.123456+00:00";
const LAST_SYNC = "2026-12-05T12:00:00.000Z";
const BEFORE_SYNC = "2026-12-01T08:00:00.000Z";
const AFTER_SYNC = "2026-12-08T18:00:00.000Z";
// Last sync and handled Erase Point belong to one Sync Profile (ADR 0002).
const LAST_SYNCED_KEY = `last_synced_at:${USER_ID}`;
const HANDLED_KEY = `handled_erase_point:${USER_ID}`;

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 780 },
  insets: { top: 24, left: 0, right: 0, bottom: 16 },
};

/** A Vehicle this phone last wrote at `updatedAt`. */
function vehicle(id: string, updatedAt: string): Vehicle {
  return {
    id,
    name: `Vehicle ${id}`,
    distanceUnit: "km",
    volumeUnit: "L",
    currency: "INR",
    defaultFuelVariant: "petrol_normal",
    accentColor: "#DFC07C",
    createdAt: updatedAt,
    updatedAt,
    localChangedAt: updatedAt,
  };
}

/** A Fill-Up this phone last wrote at `updatedAt`. */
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
    localChangedAt: updatedAt,
  };
}

interface CloudRow {
  id: string;
}

/**
 * A fake Supabase client for a signed-in Sync Profile whose data another phone
 * erased: no cloud rows, and an Erase Point. The real sync engine runs against it.
 * Tests may change `rows` and `erasePoint` between syncs.
 */
function createErasedCloud(erasePoint: string | null) {
  const user = { id: USER_ID, email: "driver@octane.app" };
  const rows: Record<string, CloudRow[]> = { vehicles: [], fill_ups: [] };
  const cloud = {
    erasePoint,
    rows,
    auth: {
      getSession: jest.fn(async () => ({ data: { session: { user } } })),
      onAuthStateChange: jest.fn(() => ({
        data: { subscription: { unsubscribe: () => {} } },
      })),
      getUser: jest.fn(async () => ({ data: { user }, error: null })),
    },
    from(table: string) {
      return {
        select: () => ({
          eq: () =>
            table === "erase_points"
              ? {
                  maybeSingle: async () => ({
                    data: cloud.erasePoint ? { erase_point: cloud.erasePoint } : null,
                    error: null,
                  }),
                }
              : Promise.resolve({ data: cloud.rows[table], error: null }),
        }),
        upsert: async (upserted: CloudRow[]) => {
          cloud.rows[table] = [...(cloud.rows[table] ?? []), ...upserted];
          return { error: null };
        },
      };
    },
  };
  return cloud;
}

/** A phone that last synced before the erase, then logged one Fill-Up. */
function phoneStorage(meta: Record<string, string> = { [LAST_SYNCED_KEY]: LAST_SYNC }) {
  return createMemoryStorageAdapter({
    vehicles: [vehicle("veh-old", BEFORE_SYNC), vehicle("veh-kept", BEFORE_SYNC)],
    fillUps: [
      fillUp("fill-old", "veh-old", BEFORE_SYNC),
      fillUp("fill-new", "veh-kept", AFTER_SYNC),
    ],
    meta: { active_vehicle_id: "veh-old", ...meta },
  });
}

type OctaneStore = ReturnType<typeof useOctaneStore>;

/** Hands the test the store, to make the local writes a user would. */
function StoreProbe({ onStore }: { onStore: (store: OctaneStore) => void }) {
  onStore(useOctaneStore());
  return null;
}

async function renderSyncProfile(
  storage: OctaneStorageAdapter,
  cloud: ReturnType<typeof createErasedCloud>,
  onStore: (store: OctaneStore) => void = () => {}
) {
  await render(
    <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
      <OctaneStoreProvider
        storage={storage}
        supabaseClient={cloud as never}
        supabaseConfigured
        locationPort={createFixedLocationPort({})}
      >
        <SyncProfileScreen />
        <StoreProbe onStore={onStore} />
      </OctaneStoreProvider>
    </SafeAreaProvider>
  );
}

async function pressSyncNow() {
  await fireEvent.press(await screen.findByRole("button", { name: "Sync Now" }));
}

const ERASED_ELSEWHERE = /^Your data was erased from another device on .*2026\.$/;

beforeEach(() => {
  jest.clearAllMocks();
  process.env.EXPO_OS = "ios";
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

describe("Data erased from another device", () => {
  it("keeps only what changed since the last sync, pushes it, and says when the data was erased", async () => {
    const storage = phoneStorage();
    const cloud = createErasedCloud(ERASE_POINT);
    await renderSyncProfile(storage, cloud);

    await pressSyncNow();

    expect(await screen.findByText(ERASED_ELSEWHERE)).toBeTruthy();
    expect((await storage.loadAllVehicles()).map((v) => v.id)).toEqual(["veh-kept"]);
    expect((await storage.loadAllFillUps()).map((f) => f.id)).toEqual(["fill-new"]);
    expect(cloud.rows.vehicles?.map((r) => r.id)).toEqual(["veh-kept"]);
    expect(cloud.rows.fill_ups?.map((r) => r.id)).toEqual(["fill-new"]);
    expect(await storage.getMetaValue(HANDLED_KEY)).toBe(ERASE_POINT);
    expect(await storage.getMetaValue(LAST_SYNCED_KEY)).not.toBe(LAST_SYNC);
  });

  it("shows the notice once: dismissed, the next sync doesn't bring it back", async () => {
    const storage = phoneStorage();
    const cloud = createErasedCloud(ERASE_POINT);
    await renderSyncProfile(storage, cloud);
    await pressSyncNow();
    await screen.findByText(ERASED_ELSEWHERE);

    await fireEvent.press(screen.getByRole("button", { name: "Dismiss notice" }));
    expect(screen.queryByText(ERASED_ELSEWHERE)).toBeNull();

    await pressSyncNow();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Sync Now" })).toBeEnabled();
    });
    expect(screen.queryByText(ERASED_ELSEWHERE)).toBeNull();
    expect((await storage.loadAllFillUps()).map((f) => f.id)).toEqual(["fill-new"]);
  });

  it("changes nothing for an Erase Point this phone already handled", async () => {
    const storage = phoneStorage({
      [LAST_SYNCED_KEY]: LAST_SYNC,
      [HANDLED_KEY]: ERASE_POINT,
    });
    await renderSyncProfile(storage, createErasedCloud(ERASE_POINT));

    await pressSyncNow();

    await waitFor(async () => {
      expect(await storage.getMetaValue(LAST_SYNCED_KEY)).not.toBe(LAST_SYNC);
    });
    expect(screen.queryByText(ERASED_ELSEWHERE)).toBeNull();
    expect(await storage.loadAllVehicles()).toHaveLength(2);
    expect(await storage.loadAllFillUps()).toHaveLength(2);
  });

  it("keeps everything on a phone that has never synced, with no notice", async () => {
    const storage = phoneStorage({});
    await renderSyncProfile(storage, createErasedCloud(ERASE_POINT));

    await pressSyncNow();

    await waitFor(async () => {
      expect(await storage.getMetaValue(HANDLED_KEY)).toBe(ERASE_POINT);
    });
    expect(screen.queryByText(ERASED_ELSEWHERE)).toBeNull();
    expect(await storage.loadAllVehicles()).toHaveLength(2);
    expect(await storage.loadAllFillUps()).toHaveLength(2);
  });

  it("keeps everything when this phone last synced with another Sync Profile", async () => {
    const storage = phoneStorage({
      "last_synced_at:other-user": LAST_SYNC,
      "handled_erase_point:other-user": "2026-12-01T00:00:00.000000+00:00",
    });
    await renderSyncProfile(storage, createErasedCloud(ERASE_POINT));

    await pressSyncNow();

    await waitFor(async () => {
      expect(await storage.getMetaValue(HANDLED_KEY)).toBe(ERASE_POINT);
    });
    expect(screen.queryByText(ERASED_ELSEWHERE)).toBeNull();
    expect(await storage.loadAllVehicles()).toHaveLength(2);
    expect(await storage.loadAllFillUps()).toHaveLength(2);
    expect(await storage.getMetaValue("last_synced_at:other-user")).toBe(LAST_SYNC);
  });

  it("applies an Erase Point that only another Sync Profile handled here", async () => {
    const storage = phoneStorage({
      [LAST_SYNCED_KEY]: LAST_SYNC,
      "handled_erase_point:other-user": ERASE_POINT,
    });
    await renderSyncProfile(storage, createErasedCloud(ERASE_POINT));

    await pressSyncNow();

    expect(await screen.findByText(ERASED_ELSEWHERE)).toBeTruthy();
    expect((await storage.loadAllFillUps()).map((f) => f.id)).toEqual(["fill-new"]);
  });

  describe("records pulled from a phone whose clock runs fast", () => {
    // Another phone, a day ahead, logged these; this phone pulls them and never touches them.
    const aDayAhead = () => new Date(Date.now() + 86_400_000).toISOString();

    /** Sync Now on a fresh phone pulls the fast phone's records, then that data is erased elsewhere. */
    async function pullThenEraseElsewhere(
      storage: OctaneStorageAdapter,
      cloud: ReturnType<typeof createErasedCloud>,
      betweenSyncs: () => Promise<void> = async () => {}
    ) {
      const fastAt = aDayAhead();
      cloud.rows.vehicles = [toRemoteVehicle(vehicle("veh-fast", fastAt), USER_ID)];
      cloud.rows.fill_ups = [toRemoteFillUp(fillUp("fill-fast", "veh-fast", fastAt), USER_ID)];
      await pressSyncNow();
      await waitFor(async () => {
        expect(await storage.getMetaValue(LAST_SYNCED_KEY)).not.toBeNull();
      });
      expect((await storage.loadAllFillUps()).map((f) => f.id)).toEqual(["fill-fast"]);

      await betweenSyncs();

      cloud.rows.vehicles = [];
      cloud.rows.fill_ups = [];
      cloud.erasePoint = ERASE_POINT;
      await pressSyncNow();
      await screen.findByText(ERASED_ELSEWHERE);
    }

    it("erases them on the next Erase Point and never pushes them back", async () => {
      const storage = createMemoryStorageAdapter();
      const cloud = createErasedCloud(null);
      await renderSyncProfile(storage, cloud);

      await pullThenEraseElsewhere(storage, cloud);

      expect(await storage.loadAllVehicles()).toEqual([]);
      expect(await storage.loadAllFillUps()).toEqual([]);
      expect(cloud.rows.vehicles).toEqual([]);
      expect(cloud.rows.fill_ups).toEqual([]);
    });

    it("keeps and pushes a Fill-Up logged here since the last sync, with its pulled Vehicle", async () => {
      const storage = createMemoryStorageAdapter();
      const cloud = createErasedCloud(null);
      let store!: OctaneStore;
      await renderSyncProfile(storage, cloud, (s) => (store = s));

      let logged!: FillUp;
      await pullThenEraseElsewhere(storage, cloud, async () => {
        // Past the last sync's time, even on a fast machine.
        await new Promise((resolve) => setTimeout(resolve, 5));
        logged = await store.addFillUp({
          vehicleId: "veh-fast",
          fuelAmount: 20,
          totalCost: 2000,
          odometer: 1200,
          fuelVariant: "petrol_normal",
        });
      });

      expect((await storage.loadAllVehicles()).map((v) => v.id)).toEqual(["veh-fast"]);
      expect((await storage.loadAllFillUps()).map((f) => f.id)).toEqual([logged.id]);
      expect(cloud.rows.vehicles?.map((r) => r.id)).toEqual(["veh-fast"]);
      expect(cloud.rows.fill_ups?.map((r) => r.id)).toEqual([logged.id]);
    });
  });
});
