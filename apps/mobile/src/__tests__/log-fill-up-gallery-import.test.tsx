import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { FillUp, Vehicle } from "@octane/core";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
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
import { dashboardFrame, pumpFrame } from "./scan-frames";

/**
 * Gallery import (spec #47, #59): either slot can take a photo from the
 * gallery, read as a still. Its taken-at time sets the Fill-Up's date.
 */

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
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// Bengaluru normal petrol in the test Rate Sheet is ₹111.68/L.
const PUMP = [pumpFrame({ amount: "500.00", volume: "4.48", rate: "111.68" })];
// The Creta was last filled at 18,000 km.
const DASHBOARD = [dashboardFrame(["ODO", "18520", "km"])];

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

async function renderLogFillUp(storage: OctaneStorageAdapter, scanPort: ScanPort) {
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
  await waitFor(() => {
    expect(screen.getByTestId("fill-up-input-fuel")).toBeTruthy();
  });
  // The Local Benchmark Price the Scan Reader checks against.
  await waitFor(() => {
    expect(within(screen.getByTestId("readout-benchmark")).getByText(/\/L$/)).toBeTruthy();
  });
}

async function renderWithScan(scanPort: ScanPort) {
  const storage = createMemoryStorageAdapter(SEED);
  await renderLogFillUp(storage, scanPort);
  return storage;
}

/** The sheet goes away (swiped down, app killed) and Log Fill-Up opens again. */
async function reopen(storage: OctaneStorageAdapter, port: ScanPort) {
  await screen.unmount();
  await renderLogFillUp(storage, port);
}

async function importInto(slot: "dashboard" | "pump", photoSlot: "dashboard" | "pump" = slot) {
  await fireEvent.press(screen.getByTestId(`scan-slot-${slot}-gallery`));
  await waitFor(() => {
    expect(screen.getByTestId(`scan-slot-${photoSlot}-thumbnail`)).toBeTruthy();
  });
}

function tag(field: "fuel" | "cost" | "odometer") {
  return screen.queryByTestId(`fill-up-input-${field}-tag`);
}

async function sealAndLoad(storage: OctaneStorageAdapter): Promise<FillUp | undefined> {
  await fireEvent.press(screen.getByTestId("seal-fill-up"));
  await waitFor(() => {
    expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
  });
  return (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
}

/** The local calendar day of an instant, e.g. "Thu Dec 17 2026". */
function dayOf(ms: number | string): string {
  return new Date(ms).toDateString();
}

describe("Log Fill-Up — gallery import", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_OS = "ios";
  });

  it("reads a gallery photo as a still and fills the fields as a camera Scan would", async () => {
    const port = createFakeScanPort({ gallery: [{ frames: PUMP, takenAtMs: Date.now() }] });
    await renderWithScan(port);

    await importInto("pump");

    expect(screen.queryByTestId("scan-viewfinder")).toBeNull();
    expect(screen.getByTestId("fill-up-input-fuel").props.value).toBe("4.48");
    expect(screen.getByTestId("fill-up-input-cost").props.value).toBe("500.00");
    expect(tag("fuel")).toHaveTextContent("Scanned");
    expect(tag("cost")).toHaveTextContent("Scanned");
  });

  it("needs no camera permission", async () => {
    const port = createFakeScanPort({
      status: "denied",
      requestResult: "denied",
      gallery: [{ frames: DASHBOARD, takenAtMs: Date.now() }],
    });
    await renderWithScan(port);

    await importInto("dashboard");

    expect(port.permissionRequests()).toBe(0);
    expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("18520");
  });

  it("changes nothing when the rider backs out of the gallery", async () => {
    const port = createFakeScanPort({ gallery: [] });
    await renderWithScan(port);

    await fireEvent.press(screen.getByTestId("scan-slot-pump-gallery"));

    await waitFor(() => {
      expect(port.importsOpened()).toBe(1);
    });
    expect(screen.queryByTestId("scan-slot-pump-thumbnail")).toBeNull();
    expect(screen.getByTestId("fill-up-input-cost").props.value).toBe("");
    expect(screen.queryByRole("button", { name: "Discard Fill-Up Draft" })).toBeNull();
  });

  it("uses a dashboard photo picked into the pump slot as the Dashboard Photo", async () => {
    const port = createFakeScanPort({ gallery: [{ frames: DASHBOARD, takenAtMs: Date.now() }] });
    await renderWithScan(port);

    await importInto("pump", "dashboard");

    expect(screen.queryByTestId("scan-slot-pump-thumbnail")).toBeNull();
    expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("18520");
  });

  it("checks a past day's odometer against the Fill-Ups logged before that day", async () => {
    // Logged yesterday at 19,000 km; the photo is from three days ago, at 18,520.
    const yesterday = new Date(Date.now() - DAY_MS).toISOString();
    const later: FillUp = {
      ...PREVIOUS,
      id: "fill-2",
      odometer: 19000,
      loggedAt: yesterday,
      createdAt: yesterday,
      updatedAt: yesterday,
    };
    const takenAtMs = Date.now() - 3 * DAY_MS;
    const storage = createMemoryStorageAdapter({ vehicles: [CRETA], fillUps: [PREVIOUS, later] });
    await renderLogFillUp(
      storage,
      createFakeScanPort({ gallery: [{ frames: DASHBOARD, takenAtMs }] })
    );

    await importInto("dashboard");

    expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("18520");
    expect(tag("odometer")).toHaveTextContent("Scanned");
    await fireEvent.changeText(screen.getByTestId("fill-up-input-fuel"), "4.48");
    await fireEvent.changeText(screen.getByTestId("fill-up-input-cost"), "500");
    await fireEvent.press(screen.getByTestId("seal-fill-up"));
    await waitFor(() => {
      expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
    });
    const saved = (await storage.loadAllFillUps()).find((f) => f.odometer === 18520);
    expect(dayOf(saved!.loggedAt)).toBe(dayOf(takenAtMs));
  });

  describe("the date from the photo", () => {
    it("sets the Fill-Up's day from the photo's taken-at time, shown as Date from photo", async () => {
      const takenAtMs = Date.now() - 2 * DAY_MS;
      const port = createFakeScanPort({
        gallery: [{ frames: PUMP, takenAtMs }],
      });
      const storage = await renderWithScan(port);

      await importInto("pump");

      expect(screen.getByTestId("fill-up-details-toggle")).toHaveTextContent(/Date from photo/);
      await fireEvent.press(screen.getByTestId("fill-up-details-toggle"));
      expect(screen.getByTestId("fill-up-time-from-photo")).toHaveTextContent("Date from photo");

      await fireEvent.changeText(screen.getByTestId("fill-up-input-odometer"), "18520");
      const saved = await sealAndLoad(storage);
      expect(dayOf(saved!.loggedAt)).toBe(dayOf(takenAtMs));
    });

    it("lets the rider change the day, which is then no longer from the photo", async () => {
      const takenAtMs = Date.now() - 2 * DAY_MS;
      const port = createFakeScanPort({ gallery: [{ frames: PUMP, takenAtMs }] });
      const storage = await renderWithScan(port);
      await importInto("pump");
      await fireEvent.press(screen.getByTestId("fill-up-details-toggle"));

      await fireEvent.press(screen.getByTestId("fill-up-time-earlier"));

      expect(screen.queryByTestId("fill-up-time-from-photo")).toBeNull();
      expect(screen.getByTestId("fill-up-details-toggle")).not.toHaveTextContent(
        /Date from photo/
      );
      await fireEvent.changeText(screen.getByTestId("fill-up-input-odometer"), "18520");
      const saved = await sealAndLoad(storage);
      expect(dayOf(saved!.loggedAt)).toBe(dayOf(takenAtMs - DAY_MS));
    });

    it("goes with the Pump Photo's time when both photos are imported, pump first", async () => {
      const pumpAt = Date.now() - 2 * DAY_MS;
      const port = createFakeScanPort({
        gallery: [
          { frames: PUMP, takenAtMs: pumpAt },
          { frames: DASHBOARD, takenAtMs: Date.now() - 3 * DAY_MS },
        ],
      });
      const storage = await renderWithScan(port);

      await importInto("pump");
      await importInto("dashboard");

      const saved = await sealAndLoad(storage);
      expect(saved).toMatchObject({ fuelAmount: 4.48, totalCost: 500, odometer: 18520 });
      expect(dayOf(saved!.loggedAt)).toBe(dayOf(pumpAt));
    });

    it("goes with the Pump Photo's time when both photos are imported, dashboard first", async () => {
      const pumpAt = Date.now() - 2 * DAY_MS;
      const port = createFakeScanPort({
        gallery: [
          { frames: DASHBOARD, takenAtMs: Date.now() - 3 * DAY_MS },
          { frames: PUMP, takenAtMs: pumpAt },
        ],
      });
      const storage = await renderWithScan(port);

      await importInto("dashboard");
      expect(screen.getByTestId("fill-up-details-toggle")).toHaveTextContent(/Date from photo/);
      await importInto("pump");

      const saved = await sealAndLoad(storage);
      expect(dayOf(saved!.loggedAt)).toBe(dayOf(pumpAt));
    });

    it("leaves the day alone for a photo with no taken-at time", async () => {
      const port = createFakeScanPort({ gallery: [{ frames: PUMP, takenAtMs: null }] });
      const storage = await renderWithScan(port);

      await importInto("pump");

      expect(screen.getByTestId("fill-up-details-toggle")).not.toHaveTextContent(
        /Date from photo/
      );
      await fireEvent.changeText(screen.getByTestId("fill-up-input-odometer"), "18520");
      const saved = await sealAndLoad(storage);
      expect(dayOf(saved!.loggedAt)).toBe(dayOf(Date.now()));
    });
  });

  describe("the Fill-Up Draft", () => {
    it("starts no draft for an import older than 3 hours: it fills the form as typing would", async () => {
      const port = createFakeScanPort({
        gallery: [{ frames: PUMP, takenAtMs: Date.now() - 2 * DAY_MS }],
      });
      const storage = await renderWithScan(port);
      await importInto("pump");

      expect(screen.queryByRole("button", { name: "Discard Fill-Up Draft" })).toBeNull();
      await reopen(storage, port);

      expect(screen.getByTestId("fill-up-input-cost").props.value).toBe("");
      expect(screen.queryByTestId("scan-slot-pump-thumbnail")).toBeNull();
    });

    it("keeps a recent import across a reopen, as a camera Scan would", async () => {
      const port = createFakeScanPort({
        gallery: [{ frames: PUMP, takenAtMs: Date.now() - HOUR_MS }],
      });
      const storage = await renderWithScan(port);
      await importInto("pump");

      await reopen(storage, port);

      expect(screen.getByTestId("fill-up-input-cost").props.value).toBe("500.00");
      expect(screen.getByRole("button", { name: "Discard Fill-Up Draft" })).toBeTruthy();
      expect(port.livePhotos()).toHaveLength(1);
    });
  });

  describe("the app's copy of the photo", () => {
    it("is deleted when a form with no draft closes, and the gallery original is never touched", async () => {
      const port = createFakeScanPort({
        gallery: [{ frames: PUMP, takenAtMs: Date.now() - 2 * DAY_MS }],
      });
      await renderWithScan(port);
      await importInto("pump");
      expect(port.livePhotos()).toHaveLength(1);

      await fireEvent.press(screen.getByTestId("close-log-fill-up"));

      await waitFor(() => {
        expect(port.livePhotos()).toEqual([]);
      });
      expect(port.galleryChanged()).toBe(false);
    });

    it("is deleted with the draft it started", async () => {
      const port = createFakeScanPort({
        gallery: [{ frames: PUMP, takenAtMs: Date.now() - HOUR_MS }],
      });
      await renderWithScan(port);
      await importInto("pump");

      await fireEvent.press(screen.getByRole("button", { name: "Discard Fill-Up Draft" }));

      await waitFor(() => {
        expect(port.livePhotos()).toEqual([]);
      });
      expect(port.galleryChanged()).toBe(false);
    });
  });
});
