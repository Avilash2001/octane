import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { FillUp, Vehicle } from "@octane/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import EditFillUpScreen from "../app/edit-fillup";
import { createFixedLocationPort } from "../services/location-port";
import { createFakeScanPort } from "../services/scan-port";
import { createMemoryStorageAdapter } from "../services/storage-shared";
import { OctaneStoreProvider } from "../state/octane-store";

const JUPITER: Vehicle = {
  id: "veh-1",
  name: "Jupiter",
  makeModel: "TVS Jupiter 125",
  distanceUnit: "km",
  volumeUnit: "L",
  currency: "INR",
  defaultFuelVariant: "petrol_normal",
  accentColor: "#F59E0B",
  gauge: { type: "bars", barCount: 5 },
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function fill(id: string, overrides: Partial<FillUp>): FillUp {
  return {
    id,
    vehicleId: "veh-1",
    fuelAmount: 2,
    totalCost: 200,
    odometer: 12000,
    fuelVariant: "petrol_normal",
    loggedAt: "2026-01-10T10:00:00.000Z",
    createdAt: "2026-01-10T10:00:00.000Z",
    updatedAt: "2026-01-10T10:00:00.000Z",
    ...overrides,
  };
}

const BASELINE = fill("fill-1", {});
/** Logged with a known Full Fill and a Gauge Reading. */
const KNOWN = fill("fill-2", {
  fuelAmount: 4.73,
  totalCost: 487.23,
  odometer: 12180,
  fullFill: "full",
  gaugeReading: 1,
  stationName: "Shell ORR",
  localBenchmarkPrice: 102.96,
  loggedAt: "2026-01-14T10:00:00.000Z",
});
/** Logged before Octane asked: Full Fill unknown, no Gauge Reading. */
const UNKNOWN = fill("fill-3", {
  fuelAmount: 4.73,
  totalCost: 487.23,
  odometer: 12360,
  fullFill: null,
  gaugeReading: null,
  loggedAt: "2026-01-18T10:00:00.000Z",
});

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

type MemoryStorage = ReturnType<typeof createMemoryStorageAdapter>;

async function renderEditFillUp(fillUpId: string) {
  const storage = createMemoryStorageAdapter({
    vehicles: [JUPITER],
    fillUps: [BASELINE, KNOWN, UNKNOWN],
  });
  jest.mocked(useLocalSearchParams).mockReturnValue({ fillUpId });
  await render(
    <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
      <OctaneStoreProvider
        storage={storage}
        supabaseClient={null}
        supabaseConfigured={false}
        locationPort={createFixedLocationPort({
          location: { countryCode: "IN", regionLabel: "Bengaluru, IN" },
        })}
        scanPort={createFakeScanPort()}
      >
        <EditFillUpScreen />
      </OctaneStoreProvider>
    </SafeAreaProvider>
  );
  return storage;
}

async function storedFillUp(storage: MemoryStorage, id: string) {
  return (await storage.loadAllFillUps()).find((f) => f.id === id)!;
}

function state(testID: string) {
  return screen.getByTestId(testID).props.accessibilityState;
}

async function saveAndClose() {
  await fireEvent.press(screen.getByTestId("save-fill-up"));
  await waitFor(() => {
    expect(router.back).toHaveBeenCalledTimes(1);
  });
}

describe("Edit Fill-Up", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(router.canGoBack).mockReturnValue(true);
    process.env.EXPO_OS = "ios";
  });

  it("shows the stored amounts, Tank full answer and Gauge Reading", async () => {
    await renderEditFillUp("fill-2");
    await screen.findByText("Edit Fill-Up");

    expect(screen.getByTestId("fill-up-input-fuel").props.value).toBe("4.73");
    expect(screen.getByTestId("fill-up-input-cost").props.value).toBe("487.23");
    expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("12180");
    expect(state("fill-up-tank-full")).toMatchObject({ checked: true });
    expect(state("fill-up-gauge-mark-1")).toMatchObject({ selected: true });
    expect(screen.queryByTestId("peak-end-verdict")).toBeNull();
  });

  it("offers no Scan photo slots: Scan is for logging", async () => {
    await renderEditFillUp("fill-2");
    await screen.findByText("Edit Fill-Up");
    expect(screen.queryByTestId("scan-slot-pump")).toBeNull();
    expect(screen.queryByTestId("scan-slot-dashboard")).toBeNull();
  });

  it("saves the changed values in place and closes", async () => {
    const storage = await renderEditFillUp("fill-2");
    await screen.findByText("Edit Fill-Up");

    await fireEvent.press(screen.getByTestId("fill-up-tank-full"));
    await fireEvent.press(screen.getByTestId("fill-up-gauge-reserve"));
    await fireEvent.changeText(screen.getByTestId("fill-up-input-odometer"), "12190");
    await saveAndClose();

    const saved = await storedFillUp(storage, "fill-2");
    expect(saved).toMatchObject({
      odometer: 12190,
      fuelAmount: 4.73,
      totalCost: 487.23,
      fullFill: "partial",
      gaugeReading: "reserve",
      stationName: "Shell ORR",
      localBenchmarkPrice: 102.96,
      loggedAt: KNOWN.loggedAt,
    });
    expect(saved.localChangedAt).toBeTruthy();
    expect(await storage.loadAllFillUps()).toHaveLength(3);
  });

  it("shows the guess for an unknown Full Fill but keeps it unknown unless the rider sets it", async () => {
    const storage = await renderEditFillUp("fill-3");
    await screen.findByText("Edit Fill-Up");

    expect(state("fill-up-tank-full")).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByTestId("fill-up-gauge-mark-2"));
    await saveAndClose();

    const saved = await storedFillUp(storage, "fill-3");
    expect(saved.fullFill ?? null).toBeNull();
    expect(saved.gaugeReading).toBe(2);
  });

  it("replaces an unknown Full Fill with the value the rider sets", async () => {
    const storage = await renderEditFillUp("fill-3");
    await screen.findByText("Edit Fill-Up");

    // Off, then back on: the rider's own "full" now, not the guess.
    await fireEvent.press(screen.getByTestId("fill-up-tank-full"));
    await fireEvent.press(screen.getByTestId("fill-up-tank-full"));
    await saveAndClose();

    expect((await storedFillUp(storage, "fill-3")).fullFill).toBe("full");
  });

  it("marks the shown Tank full value as a guess until the rider sets it", async () => {
    await renderEditFillUp("fill-3");
    await screen.findByText("Edit Fill-Up");

    expect(screen.getByTestId("fill-up-tank-full-guessed")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("fill-up-tank-full"));
    expect(screen.queryByTestId("fill-up-tank-full-guessed")).toBeNull();
  });

  it("drops the benchmark price captured for another Fuel Variant", async () => {
    const storage = await renderEditFillUp("fill-2");
    await screen.findByText("Edit Fill-Up");

    await fireEvent.press(screen.getByTestId("fuel-variant-pill-petrol_xp95"));
    await saveAndClose();

    const saved = await storedFillUp(storage, "fill-2");
    expect(saved.fuelVariant).toBe("petrol_xp95");
    expect(saved.localBenchmarkPrice ?? null).toBeNull();
  });

  it("writes nothing when nothing changed", async () => {
    const storage = await renderEditFillUp("fill-2");
    await screen.findByText("Edit Fill-Up");
    const upsert = jest.spyOn(storage, "upsertFillUp");

    await saveAndClose();

    expect(upsert).not.toHaveBeenCalled();
  });

  it("explains when the Fill-Up is gone", async () => {
    await renderEditFillUp("fill-missing");

    expect(
      await screen.findByText("This Fill-Up is no longer in your ledger.")
    ).toBeTruthy();
  });
});
