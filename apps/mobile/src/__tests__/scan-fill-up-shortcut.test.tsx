import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { FillUp, Vehicle } from "@octane/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { useLocalSearchParams } from "expo-router";
import React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AddFillUpScreen from "../app/add-fillup";
import { createFixedLocationPort } from "../services/location-port";
import { createFakeScanPort, type ScanPort } from "../services/scan-port";
import {
  createMemoryStorageAdapter,
  type OctaneStorageAdapter,
} from "../services/storage-shared";
import { OctaneStoreProvider } from "../state/octane-store";
import { RATE_SHEET_10_DEC } from "./rate-sheet-fixture";
import { dashboardFrame } from "./scan-frames";

// The "Scan Fill-Up" app shortcut (Android launcher shortcut, iOS quick
// action) opens the deep link octane://add-fillup?scan=camera.

const CRETA: Vehicle = {
  id: "veh-1",
  name: "Daily Creta",
  makeModel: "Hyundai Creta",
  distanceUnit: "km",
  volumeUnit: "L",
  currency: "INR",
  defaultFuelVariant: "petrol_normal",
  accentColor: "#F59E0B",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const PREVIOUS: FillUp = {
  id: "fill-1",
  vehicleId: "veh-1",
  fuelAmount: 35,
  totalCost: 3500,
  odometer: 18000,
  fuelVariant: "petrol_normal",
  loggedAt: "2026-01-10T10:00:00.000Z",
  createdAt: "2026-01-10T10:00:00.000Z",
  updatedAt: "2026-01-10T10:00:00.000Z",
};

const SEED = { vehicles: [CRETA], fillUps: [PREVIOUS] };

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const DASHBOARD_GUIDE = "Ignition on, before fuelling";
const PUMP_GUIDE = "Wait until the pump stops";

function openedBy(params: Record<string, string>) {
  jest.mocked(useLocalSearchParams).mockReturnValue(params);
}

async function renderLogFillUp(
  scanPort: ScanPort,
  storage: OctaneStorageAdapter = createMemoryStorageAdapter(SEED),
  seed: { vehicles?: Vehicle[]; fillUps?: FillUp[] } = SEED
) {
  await render(
    <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
      <OctaneStoreProvider
        storage={storage}
        supabaseClient={null}
        supabaseConfigured={false}
        locationPort={createFixedLocationPort({
          location: { countryCode: "IN", regionLabel: "Bengaluru, IN" },
        })}
        bundledRateSheet={RATE_SHEET_10_DEC}
        scanPort={scanPort}
      >
        <AddFillUpScreen />
      </OctaneStoreProvider>
    </SafeAreaProvider>
  );
  return storage;
}

describe("Scan Fill-Up shortcut", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_OS = "android";
    jest.mocked(useLocalSearchParams).mockReturnValue({});
  });

  it("opens Log Fill-Up on the dashboard camera", async () => {
    openedBy({ scan: "camera" });
    const port = createFakeScanPort({ status: "unasked" });
    await renderLogFillUp(port);

    await waitFor(() => {
      expect(screen.getByTestId("scan-viewfinder")).toBeTruthy();
    });
    expect(screen.getByText(DASHBOARD_GUIDE)).toBeTruthy();
    // Choosing the shortcut is choosing the camera, so it asks right away.
    expect(port.permissionRequests()).toBe(1);
  });

  it("reopens a live Fill-Up Draft on the camera for its next empty slot", async () => {
    const dashboard = [1, 2, 3].map(() => dashboardFrame(["ODO", "18520", "km"]));
    // The second camera session (the pump) reads nothing, so it stays open.
    const port = createFakeScanPort({ sessions: [dashboard, []] });
    const storage = await renderLogFillUp(port);
    await fireEvent.press(await screen.findByTestId("scan-slot-dashboard"));
    await screen.findByTestId("scan-slot-dashboard-thumbnail");
    await screen.unmount();

    // Fuelled, the rider long-presses the app icon.
    openedBy({ scan: "camera" });
    await renderLogFillUp(port, storage);

    await waitFor(() => {
      expect(screen.getByTestId("scan-viewfinder")).toBeTruthy();
    });
    expect(screen.getByText(PUMP_GUIDE)).toBeTruthy();
    expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("18520");
    expect(screen.getByRole("button", { name: "Discard Fill-Up Draft" })).toBeTruthy();
  });

  it("just reopens a Fill-Up Draft that has both photos", async () => {
    const dashboard = [1, 2, 3].map(() => dashboardFrame(["ODO", "18520", "km"]));
    const port = createFakeScanPort({ sessions: [dashboard, []] });
    const storage = await renderLogFillUp(port);
    await fireEvent.press(await screen.findByTestId("scan-slot-dashboard"));
    await screen.findByTestId("scan-slot-dashboard-thumbnail");
    await fireEvent.press(screen.getByTestId("scan-slot-pump"));
    await fireEvent.press(await screen.findByTestId("scan-shutter"));
    await screen.findByTestId("scan-slot-pump-thumbnail");
    await screen.unmount();

    openedBy({ scan: "camera" });
    await renderLogFillUp(port, storage);

    await screen.findByTestId("scan-slot-pump-thumbnail");
    expect(screen.getByRole("button", { name: "Discard Fill-Up Draft" })).toBeTruthy();
    expect(screen.queryByTestId("scan-viewfinder")).toBeNull();
  });

  it("asks for nothing when Log Fill-Up is opened the usual way", async () => {
    const port = createFakeScanPort({ status: "unasked" });
    await renderLogFillUp(port);

    await screen.findByTestId("scan-slot-dashboard");
    expect(screen.queryByTestId("scan-viewfinder")).toBeNull();
    expect(port.permissionRequests()).toBe(0);
  });

  it("asks for a Vehicle first, without the camera, when there is none", async () => {
    openedBy({ scan: "camera" });
    const port = createFakeScanPort({ status: "unasked" });
    await renderLogFillUp(port, createMemoryStorageAdapter({}), {});

    await screen.findByText("Add a Vehicle first");
    expect(screen.queryByTestId("scan-viewfinder")).toBeNull();
    expect(port.permissionRequests()).toBe(0);
  });
});
