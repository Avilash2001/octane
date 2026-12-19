import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { RateSheet, Vehicle } from "@octane/core";
import { RATE_SHEET_10_DEC } from "./rate-sheet-fixture";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import React, { useEffect } from "react";
import { AppState, Text, type AppStateStatus } from "react-native";
import { createFixedLocationPort, type LocationPort } from "../services/location-port";
import type { RateSheetPort } from "../services/rate-sheet-port";
import {
  createMemoryStorageAdapter,
  type OctaneStorageAdapter,
} from "../services/storage-shared";
import { OctaneStoreProvider, useOctaneStore } from "../state/octane-store";

const HOUR = 3_600_000;
const LAUNCH = Date.parse("2026-12-19T08:00:00.000Z");
const BENGALURU = { countryCode: "IN", regionLabel: "Bengaluru, IN" };
/** The Bundled Rate Sheet these tests give the store: fixed, so the daily price update can't move it. */
const BUNDLED = RATE_SHEET_10_DEC;
const BUNDLED_PETROL = cityPetrol(BUNDLED);

const CRETA: Vehicle = {
  id: "veh-1",
  name: "Daily Creta",
  distanceUnit: "km",
  volumeUnit: "L",
  currency: "INR",
  defaultFuelVariant: "petrol_normal",
  accentColor: "#F59E0B",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function cityPetrol(sheet: RateSheet): number {
  return sheet.cities.find((c) => c.city === "Bengaluru")!.petrol.value;
}

/** The bundled sheet, checked at `checkedAt`, with Bengaluru petrol at `petrol`. */
function sheetWith(checkedAt: string, petrol: number): RateSheet {
  const copy = JSON.parse(JSON.stringify(BUNDLED)) as RateSheet;
  copy.checkedAt = checkedAt;
  copy.cities.find((c) => c.city === "Bengaluru")!.petrol.value = petrol;
  return copy;
}

const NEWER = sheetWith("2026-12-18T07:30:00.000Z", BUNDLED_PETROL + 3);
const NEWEST = sheetWith("2026-12-19T07:30:00.000Z", BUNDLED_PETROL + 5);
const OLDER = sheetWith("2026-12-01T07:30:00.000Z", BUNDLED_PETROL - 4);

type Answer = unknown | Error | "hang";

/** A Rate Sheet port that answers each download with the next answer, the last one repeating. */
function fakePort(...answers: Answer[]) {
  const port = {
    downloads: 0,
    download: jest.fn(async () => {
      const answer = answers[Math.min(port.downloads, answers.length - 1)];
      port.downloads += 1;
      if (answer === "hang") return new Promise<never>(() => {});
      if (answer instanceof Error) throw answer;
      return answer;
    }),
  };
  return port satisfies RateSheetPort;
}

const OFFLINE = new Error("Network request failed");

/** The store as the probe last rendered it, for calling its actions. */
const latest: { store?: ReturnType<typeof useOctaneStore> } = {};

function Probe() {
  const store = useOctaneStore();
  useEffect(() => {
    latest.store = store;
  });
  const quote = store.localQuotes.petrol_normal;
  return (
    <>
      <Text testID="hydrated">{String(store.isHydrated)}</Text>
      <Text testID="benchmark">{quote ? String(quote.pricePerLiter) : "none"}</Text>
      <Text testID="checked">{store.rateSheet.checkedAt}</Text>
    </>
  );
}

let foreground: ((state: AppStateStatus) => void) | undefined;

async function launch(
  storage: OctaneStorageAdapter,
  port: RateSheetPort,
  locationPort: LocationPort = createFixedLocationPort({ location: BENGALURU })
) {
  const view = await render(
    <OctaneStoreProvider
      storage={storage}
      supabaseClient={null}
      supabaseConfigured={false}
      locationPort={locationPort}
      rateSheetPort={port}
      bundledRateSheet={BUNDLED}
    >
      <Probe />
    </OctaneStoreProvider>
  );
  await waitFor(() => expect(screen.getByTestId("benchmark")).not.toHaveTextContent("none"));
  return view;
}

function expectBenchmark(petrol: number) {
  expect(screen.getByTestId("benchmark")).toHaveTextContent(String(petrol));
}

/** Lets pending promises (a download in flight) settle. */
async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
  });
}

let now = LAUNCH;
const spies: { mockRestore: () => void }[] = [];

beforeEach(() => {
  now = LAUNCH;
  const realNow = Date.now.bind(Date);
  // Only the store's download clock moves by hand; everything else keeps real time.
  const started = realNow();
  spies.push(jest.spyOn(Date, "now").mockImplementation(() => now + (realNow() - started)));
  foreground = undefined;
  spies.push(jest.spyOn(AppState, "addEventListener").mockImplementation((_type, handler) => {
    foreground = handler as (state: AppStateStatus) => void;
    return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
  }));
});

afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
});

describe("Rate Sheet download", () => {
  it("downloads on a first launch with nothing stored, and the benchmark uses it", async () => {
    const port = fakePort(NEWER);
    await launch(createMemoryStorageAdapter(), port);

    await waitFor(() => expectBenchmark(cityPetrol(NEWER)));
    expect(port.downloads).toBe(1);
    expect(screen.getByTestId("checked")).toHaveTextContent(NEWER.checkedAt);
  });

  it("prices from the Bundled Rate Sheet on an offline first launch", async () => {
    const port = fakePort(OFFLINE);
    await launch(createMemoryStorageAdapter(), port);
    await settle();

    expect(port.downloads).toBe(1);
    expectBenchmark(BUNDLED_PETROL);
    expect(screen.getByTestId("checked")).toHaveTextContent(BUNDLED.checkedAt);
    expect(screen.getByTestId("hydrated")).toHaveTextContent("true");
  });

  it("keeps a downloaded sheet across a restart, offline, without downloading again within 6 hours", async () => {
    const storage = createMemoryStorageAdapter();
    const first = await launch(storage, fakePort(NEWER));
    await waitFor(() => expectBenchmark(cityPetrol(NEWER)));
    await first.unmount();

    now = LAUNCH + 5 * HOUR;
    const offline = fakePort(OFFLINE);
    await launch(storage, offline);
    await settle();

    expectBenchmark(cityPetrol(NEWER));
    expect(offline.downloads).toBe(0);
  });

  it("downloads again on a launch more than 6 hours after the last download", async () => {
    const storage = createMemoryStorageAdapter();
    const first = await launch(storage, fakePort(NEWER));
    await waitFor(() => expectBenchmark(cityPetrol(NEWER)));
    await first.unmount();

    now = LAUNCH + 6 * HOUR + 1;
    const port = fakePort(NEWEST);
    await launch(storage, port);

    await waitFor(() => expectBenchmark(cityPetrol(NEWEST)));
    expect(port.downloads).toBe(1);
  });

  it("downloads on returning to the foreground only once 6 hours have passed", async () => {
    const port = fakePort(NEWER, NEWEST);
    await launch(createMemoryStorageAdapter(), port);
    await waitFor(() => expectBenchmark(cityPetrol(NEWER)));

    now = LAUNCH + 2 * HOUR;
    await act(async () => foreground?.("background"));
    await act(async () => foreground?.("active"));
    await settle();
    expect(port.downloads).toBe(1);

    now = LAUNCH + 7 * HOUR;
    await act(async () => foreground?.("background"));
    await act(async () => foreground?.("active"));
    await waitFor(() => expectBenchmark(cityPetrol(NEWEST)));
    expect(port.downloads).toBe(2);
  });

  it("downloads on refresh whatever the age of the last download", async () => {
    const port = fakePort(NEWER, NEWEST);
    await launch(createMemoryStorageAdapter(), port);
    await waitFor(() => expectBenchmark(cityPetrol(NEWER)));

    now = LAUNCH + 10 * 60_000;
    await act(async () => latest.store!.refreshLocalPrices());

    await waitFor(() => expectBenchmark(cityPetrol(NEWEST)));
    expect(port.downloads).toBe(2);
  });

  it("lets a Bundled Rate Sheet newer than the stored one win", async () => {
    const storage = createMemoryStorageAdapter();
    // An older sheet than this build's bundle was downloaded and stored.
    const first = await launch(storage, fakePort(OLDER));
    await settle();
    expectBenchmark(BUNDLED_PETROL);
    await first.unmount();

    now = LAUNCH + HOUR;
    await launch(storage, fakePort(OFFLINE));
    await settle();

    expectBenchmark(BUNDLED_PETROL);
    expect(screen.getByTestId("checked")).toHaveTextContent(BUNDLED.checkedAt);
  });

  it.each([
    ["fails the check", { ...NEWER, cities: [] }],
    ["has an unknown schema version", { ...NEWER, schemaVersion: 2 }],
    ["isn't a Rate Sheet at all", "<html>Not found</html>"],
  ])("discards a download that %s, and uses a later valid one", async (_label, bad) => {
    const storage = createMemoryStorageAdapter();
    const port = fakePort(bad, NEWER);
    await launch(storage, port);
    await settle();

    expect(port.downloads).toBe(1);
    expectBenchmark(BUNDLED_PETROL);

    await act(async () => latest.store!.refreshLocalPrices());
    await waitFor(() => expectBenchmark(cityPetrol(NEWER)));
    expect(port.downloads).toBe(2);
  });

  it("keeps the previous downloaded sheet when a later download is bad", async () => {
    const port = fakePort(NEWER, { ...NEWEST, schemaVersion: 99 });
    await launch(createMemoryStorageAdapter(), port);
    await waitFor(() => expectBenchmark(cityPetrol(NEWER)));

    await act(async () => latest.store!.refreshLocalPrices());
    await settle();

    expect(port.downloads).toBe(2);
    expectBenchmark(cityPetrol(NEWER));
  });

  it("keeps a newer stored sheet when a later download serves an older copy", async () => {
    const storage = createMemoryStorageAdapter();
    const port = fakePort(NEWEST, NEWER);
    const first = await launch(storage, port);
    await waitFor(() => expectBenchmark(cityPetrol(NEWEST)));

    await act(async () => latest.store!.refreshLocalPrices());
    await waitFor(() => expect(port.downloads).toBe(2));
    await settle();
    expectBenchmark(cityPetrol(NEWEST));
    await first.unmount();

    now = LAUNCH + HOUR;
    await launch(storage, fakePort(OFFLINE));
    await settle();
    expectBenchmark(cityPetrol(NEWEST));
  });

  it("downloads on launch when the last download looks to be in the future (the clock went back)", async () => {
    const storage = createMemoryStorageAdapter();
    const first = await launch(storage, fakePort(NEWER));
    await waitFor(() => expectBenchmark(cityPetrol(NEWER)));
    await first.unmount();

    now = LAUNCH - 24 * HOUR;
    const port = fakePort(NEWEST);
    await launch(storage, port);

    await waitFor(() => expectBenchmark(cityPetrol(NEWEST)));
    expect(port.downloads).toBe(1);
  });

  it("re-prices from a download without looking up the Benchmark City again", async () => {
    const fixed = createFixedLocationPort({ location: BENGALURU });
    const locationPort: LocationPort = { ...fixed, detect: jest.fn(fixed.detect) };
    const port = fakePort(NEWER, NEWEST);
    await launch(createMemoryStorageAdapter(), port, locationPort);
    await waitFor(() => expectBenchmark(cityPetrol(NEWER)));
    const lookups = jest.mocked(locationPort.detect).mock.calls.length;

    now = LAUNCH + 7 * HOUR;
    await act(async () => foreground?.("active"));
    await waitFor(() => expectBenchmark(cityPetrol(NEWEST)));

    expect(jest.mocked(locationPort.detect).mock.calls.length).toBe(lookups);
  });

  it("never lets a download that hangs block the UI or logging a Fill-Up", async () => {
    const storage = createMemoryStorageAdapter({ vehicles: [CRETA] });
    const port = fakePort("hang");
    await launch(storage, port);

    expect(screen.getByTestId("hydrated")).toHaveTextContent("true");
    expectBenchmark(BUNDLED_PETROL);

    let refreshed = false;
    await act(async () => {
      await latest.store!.refreshLocalPrices();
      refreshed = true;
    });
    expect(refreshed).toBe(true);

    const logged = await act(async () =>
      latest.store!.addFillUp({
        vehicleId: CRETA.id,
        fuelAmount: 30,
        totalCost: 3300,
        odometer: 1000,
        fuelVariant: "petrol_normal",
      })
    );
    expect(logged.localBenchmarkPrice).toBe(BUNDLED_PETROL);
    const saved = await storage.loadAllFillUps();
    expect(saved).toHaveLength(1);
  });
});
