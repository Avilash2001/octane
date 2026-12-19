import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { FillUp, Vehicle } from "@octane/core";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React from "react";
import { Alert, TextInput, type AlertButton } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import GarageScreen from "../app/(tabs)/garage";
import AddFillUpScreen from "../app/add-fillup";
import { createFixedLocationPort } from "../services/location-port";
import { createFakeScanPort, type ScanPort } from "../services/scan-port";
import {
  createMemoryStorageAdapter,
  FILL_UP_DRAFT_META_KEY,
  type OctaneStorageAdapter,
} from "../services/storage-shared";
import { OctaneStoreProvider } from "../state/octane-store";
import { RATE_SHEET_10_DEC } from "./rate-sheet-fixture";
import { dashboardFrame, pumpFrame } from "./scan-frames";
import { barGaugeLuma, needleGaugeLuma } from "./scan-luma";
import {
  GAUGE_WATCH_MS,
  SCAN_FRAME_INTERVAL_MS,
  type ScanFrame,
  type ScanLumaPlane,
} from "../scan/scan-reader";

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

const HOUR_MS = 60 * 60 * 1000;

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

async function renderLogFillUp(
  seed: { vehicles?: Vehicle[]; fillUps?: FillUp[] } = {
    vehicles: [CRETA],
    fillUps: [PREVIOUS],
  },
  storage = createMemoryStorageAdapter(seed),
  scanPort?: ScanPort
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
  if (seed.vehicles?.length) {
    await waitFor(() => {
      expect(screen.getByTestId("fill-up-input-fuel")).toBeTruthy();
    });
  }
  return storage;
}

function readout(testID: string) {
  return within(screen.getByTestId(testID));
}

describe("Log Fill-Up — pump-fast flow", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_OS = "ios";
  });

  describe("live telemetry readout", () => {
    it("updates the Pump Unit Price and Interval as the driver types", async () => {
      await renderLogFillUp();

      expect(readout("readout-pump-unit-price").getByText("—")).toBeTruthy();

      await fireEvent.changeText(screen.getByTestId("fill-up-input-fuel"), "40");
      await fireEvent.changeText(screen.getByTestId("fill-up-input-cost"), "3800");
      expect(readout("readout-pump-unit-price").getByText("₹95.00")).toBeTruthy();

      await fireEvent.changeText(
        screen.getByTestId("fill-up-input-odometer"),
        "18520"
      );
      expect(readout("readout-interval").getByText("+520 km")).toBeTruthy();

      await fireEvent.changeText(screen.getByTestId("fill-up-input-cost"), "4000");
      expect(readout("readout-pump-unit-price").getByText("₹100.00")).toBeTruthy();
    });
  });

  describe("Fuel Variant pills", () => {
    function benchmarkPrice() {
      return readout("readout-benchmark").getByText(/\/L$/).props.children;
    }

    it("defaults to the Vehicle's preferred grade and re-prices the benchmark on switch", async () => {
      await renderLogFillUp();
      await fireEvent.changeText(screen.getByTestId("fill-up-input-fuel"), "40");
      await fireEvent.changeText(screen.getByTestId("fill-up-input-cost"), "3800");
      await waitFor(() => {
        expect(benchmarkPrice()).toMatch(/^₹/);
      });

      expect(
        screen.getByTestId("fuel-variant-pill-petrol_normal").props.accessibilityState
      ).toMatchObject({ selected: true });
      const petrolPrice = benchmarkPrice();

      await fireEvent.press(screen.getByTestId("fuel-variant-pill-diesel_normal"));

      expect(
        screen.getByTestId("fuel-variant-pill-diesel_normal").props.accessibilityState
      ).toMatchObject({ selected: true });
      expect(benchmarkPrice()).not.toBe(petrolPrice);
      expect(readout("readout-benchmark").getByText(/% (below|above)$/)).toBeTruthy();
      expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    });
  });

  describe("progressive disclosure", () => {
    it("keeps time, station and notes collapsed until the toggle is pressed", async () => {
      await renderLogFillUp();

      expect(screen.queryByTestId("fill-up-station")).toBeNull();
      expect(screen.queryByTestId("fill-up-notes")).toBeNull();
      expect(screen.queryByTestId("fill-up-time-label")).toBeNull();

      await fireEvent.press(screen.getByTestId("fill-up-details-toggle"));

      expect(screen.getByTestId("fill-up-station")).toBeTruthy();
      expect(screen.getByTestId("fill-up-notes")).toBeTruthy();
      expect(screen.getByTestId("fill-up-time-label")).toHaveTextContent("Now");
      expect(
        screen.getByTestId("fill-up-details-toggle").props.accessibilityState
      ).toMatchObject({ expanded: true });
    });
  });

  describe("inline validation", () => {
    it("flags zero, negative and non-numeric inputs inline as they are typed", async () => {
      await renderLogFillUp();

      await fireEvent.changeText(screen.getByTestId("fill-up-input-fuel"), "0");
      await fireEvent.changeText(screen.getByTestId("fill-up-input-cost"), "-5");
      await fireEvent.changeText(screen.getByTestId("fill-up-input-odometer"), "abc");

      expect(screen.getByTestId("fill-up-input-fuel-error")).toHaveTextContent(
        "Fuel must be more than 0"
      );
      expect(screen.getByTestId("fill-up-input-cost-error")).toHaveTextContent(
        "Cost must be more than 0"
      );
      expect(screen.getByTestId("fill-up-input-odometer-error")).toHaveTextContent(
        "Numbers only"
      );
      expect(readout("readout-pump-unit-price").getByText("—")).toBeTruthy();
    });

    it("flags an odometer below the last Fill-Up before it can be sealed", async () => {
      const storage = await renderLogFillUp();
      await fireEvent.changeText(screen.getByTestId("fill-up-input-fuel"), "40");
      await fireEvent.changeText(screen.getByTestId("fill-up-input-cost"), "3800");
      await fireEvent.changeText(screen.getByTestId("fill-up-input-odometer"), "17500");

      expect(screen.getByTestId("fill-up-input-odometer-error")).toHaveTextContent(
        "Must be above the last odometer"
      );
      await fireEvent.press(screen.getByTestId("seal-fill-up"));
      expect(screen.queryByTestId("peak-end-verdict")).toBeNull();
      expect(await storage.loadAllFillUps()).toHaveLength(1);
    });

    it("refuses to seal incomplete input without persisting anything", async () => {
      const storage = await renderLogFillUp();
      await fireEvent.changeText(screen.getByTestId("fill-up-input-fuel"), "40");

      await fireEvent.press(screen.getByTestId("seal-fill-up"));

      expect(screen.getByTestId("fill-up-input-cost-error")).toHaveTextContent("Required");
      expect(screen.getByTestId("fill-up-input-odometer-error")).toHaveTextContent(
        "Required"
      );
      expect(screen.queryByTestId("peak-end-verdict")).toBeNull();
      expect(await storage.loadAllFillUps()).toHaveLength(1);
    });

    it("pins the Seal Fill-Up trigger outside the scrolling form so the keyboard never covers it", async () => {
      await renderLogFillUp();
      const scroll = screen.getByTestId("fill-up-scroll");

      expect(scroll.props.keyboardShouldPersistTaps).toBe("handled");
      expect(scroll.props.keyboardDismissMode).not.toBe("none");
      expect(within(scroll).queryByTestId("seal-fill-up")).toBeNull();
      expect(
        within(screen.getByTestId("fill-up-footer")).getByTestId("seal-fill-up")
      ).toBeTruthy();
    });
  });

  describe("Seal Fill-Up", () => {
    async function fillValidInputs() {
      await fireEvent.changeText(screen.getByTestId("fill-up-input-fuel"), "40");
      await fireEvent.changeText(screen.getByTestId("fill-up-input-cost"), "3800");
      await fireEvent.changeText(
        screen.getByTestId("fill-up-input-odometer"),
        "18520"
      );
    }

    it("persists the Fill-Up, fires a success haptic and reveals the Peak-End verdict", async () => {
      const storage = await renderLogFillUp();
      await fillValidInputs();
      await fireEvent.press(screen.getByTestId("fill-up-details-toggle"));
      await fireEvent.changeText(screen.getByTestId("fill-up-station"), "Shell ORR");

      await fireEvent.press(screen.getByTestId("seal-fill-up"));

      await waitFor(() => {
        expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
      });
      const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
      expect(saved).toMatchObject({
        vehicleId: "veh-1",
        fuelAmount: 40,
        totalCost: 3800,
        odometer: 18520,
        fuelVariant: "petrol_normal",
        stationName: "Shell ORR",
      });
      expect(Haptics.notificationAsync).toHaveBeenCalledWith(
        Haptics.NotificationFeedbackType.Success
      );

      const verdict = within(screen.getByTestId("peak-end-verdict"));
      expect(verdict.getByText("Fill-Up Sealed")).toBeTruthy();
      // ₹3,800 is a round, asked-for amount and the Creta has no Tank
      // Capacity: still no Economy Range, and never a per-fill economy.
      expect(verdict.queryByText("13.0")).toBeNull();
      expect(verdict.getByTestId("peak-end-range-headline")).toHaveTextContent(
        "No Economy Range yet"
      );
      expect(verdict.getByText("Still learning from your Fill-Ups.")).toBeTruthy();
      expect(verdict.getByTestId("peak-end-benchmark")).toBeTruthy();
      expect(router.back).not.toHaveBeenCalled();

      await fireEvent.press(screen.getByTestId("peak-end-done"));
      expect(router.back).toHaveBeenCalledTimes(1);
    });

    it("says how this Fill-Up moved the Economy Range, against the range before the save", async () => {
      // A Tank Capacity and a Full Fill before: no range yet with one Fill-Up.
      await renderLogFillUp({
        vehicles: [{ ...CRETA, tankCapacity: 50 }],
        fillUps: [{ ...PREVIOUS, fullFill: "full" }],
      });
      await fillValidInputs();
      // ₹3,800 reads as an asked-for amount; the rider says the tank is full.
      await fireEvent.press(screen.getByTestId("fill-up-tank-full"));
      await fireEvent.press(screen.getByTestId("seal-fill-up"));

      await waitFor(() => {
        expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
      });
      const verdict = within(screen.getByTestId("peak-end-verdict"));
      // 520 km on the 40 L that refilled the tank: 13 km/L.
      expect(verdict.getByTestId("peak-end-range-headline")).toHaveTextContent(
        /^First Economy Range: 13 km\/L ± /
      );
      expect(
        verdict.getByText(
          "It narrows as Full Fills and Gauge Readings add up. The tank is now known to be full."
        )
      ).toBeTruthy();
    });

    it("stores the Rate Sheet benchmark in India, not the average of recent Fill-Ups", async () => {
      // ₹100/L two days ago: the own-Fill-Up average would set ₹100, not Bengaluru's ₹111.68 in the test sheet.
      const recent: FillUp = {
        ...PREVIOUS,
        loggedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      };
      const storage = await renderLogFillUp({ vehicles: [CRETA], fillUps: [recent] });
      await fillValidInputs();
      await fireEvent.press(screen.getByTestId("seal-fill-up"));

      await waitFor(() => {
        expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
      });
      const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
      expect(saved?.localBenchmarkPrice).toBe(111.68);
    });

    it("backfills a receipt from an earlier day", async () => {
      const storage = await renderLogFillUp();
      await fillValidInputs();
      await fireEvent.press(screen.getByTestId("fill-up-details-toggle"));
      for (let i = 0; i < 3; i++) {
        await fireEvent.press(screen.getByTestId("fill-up-time-earlier"));
      }
      expect(screen.getByTestId("fill-up-time-label")).not.toHaveTextContent("Now");

      await fireEvent.press(screen.getByTestId("seal-fill-up"));

      await waitFor(() => {
        expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
      });
      const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
      const daysBack = (Date.now() - Date.parse(saved!.loggedAt)) / 86_400_000;
      expect(Math.round(daysBack)).toBe(3);
    });

    it("keeps the form and explains when the Fill-Up cannot be saved", async () => {
      const storage = createMemoryStorageAdapter({
        vehicles: [CRETA],
        fillUps: [PREVIOUS],
      });
      storage.upsertFillUp = jest.fn(async () => {
        throw new Error("Disk full");
      });
      await renderLogFillUp({ vehicles: [CRETA], fillUps: [PREVIOUS] }, storage);
      await fillValidInputs();

      await fireEvent.press(screen.getByTestId("seal-fill-up"));

      await waitFor(() => {
        expect(screen.getByTestId("fill-up-save-error")).toHaveTextContent("Disk full");
      });
      expect(screen.queryByTestId("peak-end-verdict")).toBeNull();
      expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    });
  });

  describe("Tank full toggle", () => {
    function tankFull() {
      return screen.getByTestId("fill-up-tank-full").props.accessibilityState;
    }

    async function typeAmounts(fuel: string, cost: string) {
      await fireEvent.changeText(screen.getByTestId("fill-up-input-fuel"), fuel);
      await fireEvent.changeText(screen.getByTestId("fill-up-input-cost"), cost);
    }

    async function sealAt(odometer: string) {
      await fireEvent.changeText(screen.getByTestId("fill-up-input-odometer"), odometer);
      await fireEvent.press(screen.getByTestId("seal-fill-up"));
      await waitFor(() => {
        expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
      });
    }

    it("follows the typed amounts live and saves what it showed", async () => {
      const storage = await renderLogFillUp();
      expect(tankFull()).toMatchObject({ checked: false });

      await typeAmounts("4.73", "487.23");
      expect(tankFull()).toMatchObject({ checked: true });

      await fireEvent.changeText(screen.getByTestId("fill-up-input-cost"), "200");
      expect(tankFull()).toMatchObject({ checked: false });

      await fireEvent.changeText(screen.getByTestId("fill-up-input-cost"), "487.23");
      await sealAt("18520");
      const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
      expect(saved?.fullFill).toBe("full");
    });

    it("keeps the rider's tap over the guess as the amounts change", async () => {
      const storage = await renderLogFillUp();
      await typeAmounts("4.73", "487.23");

      await fireEvent.press(screen.getByTestId("fill-up-tank-full"));
      expect(tankFull()).toMatchObject({ checked: false });

      await fireEvent.changeText(screen.getByTestId("fill-up-input-cost"), "487.24");
      expect(tankFull()).toMatchObject({ checked: false });

      await sealAt("18520");
      const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
      expect(saved?.fullFill).toBe("partial");
    });
  });

  describe("gauge row", () => {
    const BARS: Vehicle = { ...CRETA, gauge: { type: "bars", barCount: 5 } };

    it("shows one mark per bar and a Reserve chip", async () => {
      await renderLogFillUp({ vehicles: [BARS], fillUps: [PREVIOUS] });

      const row = within(screen.getByTestId("fill-up-gauge-row"));
      expect(row.getAllByTestId(/^fill-up-gauge-mark-\d+$/)).toHaveLength(5);
      expect(row.getByTestId("fill-up-gauge-reserve")).toBeTruthy();
    });

    it("shows eighths for a needle gauge", async () => {
      await renderLogFillUp({
        vehicles: [{ ...CRETA, gauge: { type: "needle" } }],
        fillUps: [PREVIOUS],
      });

      const row = within(screen.getByTestId("fill-up-gauge-row"));
      expect(row.getAllByTestId(/^fill-up-gauge-mark-\d+$/)).toHaveLength(8);
    });

    it("is hidden when the Vehicle has no gauge", async () => {
      await renderLogFillUp();
      expect(screen.queryByTestId("fill-up-gauge-row")).toBeNull();
    });

    async function fillAndSeal() {
      await fireEvent.changeText(screen.getByTestId("fill-up-input-fuel"), "40");
      await fireEvent.changeText(screen.getByTestId("fill-up-input-cost"), "3800");
      await fireEvent.changeText(screen.getByTestId("fill-up-input-odometer"), "18520");
      await fireEvent.press(screen.getByTestId("seal-fill-up"));
      await waitFor(() => {
        expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
      });
    }

    it("saves no Gauge Reading when left blank", async () => {
      const storage = await renderLogFillUp({ vehicles: [BARS], fillUps: [PREVIOUS] });
      await fillAndSeal();

      const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
      expect(saved?.gaugeReading ?? null).toBeNull();
    });

    it("saves the marks tapped as the Gauge Reading", async () => {
      const storage = await renderLogFillUp({ vehicles: [BARS], fillUps: [PREVIOUS] });

      await fireEvent.press(screen.getByTestId("fill-up-gauge-mark-2"));
      expect(
        screen.getByTestId("fill-up-gauge-mark-2").props.accessibilityState
      ).toMatchObject({ selected: true });
      await fillAndSeal();

      const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
      expect(saved?.gaugeReading).toBe(2);
    });

    it("saves Reserve, and a second tap clears the reading", async () => {
      const storage = await renderLogFillUp({ vehicles: [BARS], fillUps: [PREVIOUS] });

      await fireEvent.press(screen.getByTestId("fill-up-gauge-mark-4"));
      await fireEvent.press(screen.getByTestId("fill-up-gauge-mark-4"));
      expect(
        screen.getByTestId("fill-up-gauge-mark-4").props.accessibilityState
      ).toMatchObject({ selected: false });
      await fireEvent.press(screen.getByTestId("fill-up-gauge-reserve"));
      await fillAndSeal();

      const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
      expect(saved?.gaugeReading).toBe("reserve");
    });
  });

  it("asks for a Vehicle first when the garage is empty", async () => {
    await renderLogFillUp({ vehicles: [], fillUps: [] });

    await fireEvent.press(await screen.findByRole("button", { name: "Add Vehicle" }));
    expect(router.replace).toHaveBeenCalledWith("/add-vehicle");
  });

  describe("Scan", () => {
    const SEED = { vehicles: [CRETA], fillUps: [PREVIOUS] };
    // Bengaluru normal petrol in the test Rate Sheet is ₹111.68/L.
    const STEADY_PUMP = [1, 2, 3].map(() =>
      pumpFrame({ amount: "500.00", volume: "4.48", rate: "111.68" })
    );

    async function renderWithScan(scanPort: ScanPort) {
      const storage = createMemoryStorageAdapter(SEED);
      await renderLogFillUp(SEED, storage, scanPort);
      // The Local Benchmark Price the Scan Reader checks against.
      await waitFor(() => {
        expect(readout("readout-benchmark").getByText(/\/L$/)).toBeTruthy();
      });
      return storage;
    }

    async function scanPump() {
      await fireEvent.press(screen.getByTestId("scan-slot-pump"));
      await waitFor(() => {
        expect(screen.queryByTestId("scan-viewfinder")).toBeNull();
        expect(screen.getByTestId("scan-slot-pump-thumbnail")).toBeTruthy();
      });
    }

    function tag(field: "fuel" | "cost" | "odometer") {
      return screen.queryByTestId(`fill-up-input-${field}-tag`);
    }

    function focusedInputs(): string[] {
      const focus = TextInput.prototype.focus as unknown as jest.Mock;
      return (focus.mock.contexts as { props: { testID?: string } }[]).map(
        (input) => input.props.testID ?? ""
      );
    }

    it("opens with the Dashboard and Pump slots above the inputs and no keyboard", async () => {
      await renderWithScan(createFakeScanPort());

      expect(screen.getByTestId("scan-slot-dashboard")).toHaveTextContent(/1 · Dashboard/);
      expect(screen.getByTestId("scan-slot-pump")).toHaveTextContent(/2 · Pump/);
      for (const field of ["fuel", "cost", "odometer"]) {
        expect(screen.getByTestId(`fill-up-input-${field}`).props.autoFocus).toBeFalsy();
      }
      expect(focusedInputs()).toEqual([]);
    });

    it("highlights the 1 · Dashboard slot until it has its photo, then the Pump slot", async () => {
      const dashboard = [1, 2, 3].map(() => dashboardFrame(["ODO", "18520", "km"]));
      await renderWithScan(createFakeScanPort({ sessions: [dashboard] }));

      expect(within(screen.getByTestId("scan-slot-dashboard")).getByText("Next")).toBeTruthy();
      expect(within(screen.getByTestId("scan-slot-pump")).queryByText("Next")).toBeNull();

      await fireEvent.press(screen.getByTestId("scan-slot-dashboard"));
      await screen.findByTestId("scan-slot-dashboard-thumbnail");

      expect(within(screen.getByTestId("scan-slot-dashboard")).queryByText("Next")).toBeNull();
      expect(within(screen.getByTestId("scan-slot-pump")).getByText("Next")).toBeTruthy();
    });

    it("shows each photo's thumbnail with the values read from it", async () => {
      const dashboard = [1, 2, 3].map(() => dashboardFrame(["ODO", "18520", "km"]));
      await renderWithScan(createFakeScanPort({ sessions: [dashboard, STEADY_PUMP] }));

      await fireEvent.press(screen.getByTestId("scan-slot-dashboard"));
      await screen.findByTestId("scan-slot-dashboard-thumbnail");
      await scanPump();

      expect(screen.getByTestId("scan-slot-dashboard")).toHaveTextContent(/18,520 km/);
      expect(screen.getByTestId("scan-slot-pump")).toHaveTextContent(/4\.48 L · ₹500\.00/);
    });

    it("has no slots where Scan can't run, like the web app", async () => {
      await renderWithScan(createFakeScanPort({ available: false }));
      expect(screen.queryByTestId("scan-slot-pump")).toBeNull();
      expect(screen.queryByTestId("scan-slot-dashboard")).toBeNull();
    });

    it("asks for the camera only when a slot is tapped", async () => {
      const port = createFakeScanPort({ status: "unasked", frames: [] });
      await renderWithScan(port);
      expect(port.permissionRequests()).toBe(0);

      await fireEvent.press(screen.getByTestId("scan-slot-pump"));
      await waitFor(() => {
        expect(screen.getByTestId("scan-viewfinder")).toBeTruthy();
      });
      expect(port.permissionRequests()).toBe(1);
      expect(screen.getByText("Wait until the pump stops")).toBeTruthy();
    });

    it("says the camera is off and offers Settings when permission is denied, and typing still works", async () => {
      const port = createFakeScanPort({ status: "unasked", requestResult: "denied" });
      await renderWithScan(port);

      await fireEvent.press(screen.getByTestId("scan-slot-pump"));
      await waitFor(() => {
        expect(screen.getByTestId("scan-camera-denied")).toHaveTextContent(/camera is off/i);
      });
      expect(screen.queryByTestId("scan-viewfinder")).toBeNull();

      await fireEvent.press(screen.getByTestId("scan-open-settings"));
      expect(port.settingsOpened()).toBe(1);

      await fireEvent.changeText(screen.getByTestId("fill-up-input-fuel"), "40");
      expect(screen.getByTestId("fill-up-input-fuel").props.value).toBe("40");
    });

    it("snaps by itself once the pump values are steady, with a haptic tick, and fills Fuel and Cost as Scanned", async () => {
      await renderWithScan(createFakeScanPort({ frames: STEADY_PUMP }));
      await scanPump();

      expect(Haptics.selectionAsync).toHaveBeenCalled();
      expect(screen.getByTestId("fill-up-input-fuel").props.value).toBe("4.48");
      expect(screen.getByTestId("fill-up-input-cost").props.value).toBe("500.00");
      expect(tag("fuel")).toHaveTextContent("Scanned");
      expect(tag("cost")).toHaveTextContent("Scanned");
      // The pump's price per unit only checked the amounts: no field takes it.
      expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("");
      expect(focusedInputs()).toEqual([]);
    });

    it("keeps the camera open until the values are steady or the shutter is pressed", async () => {
      const port = createFakeScanPort({
        frames: [pumpFrame({ amount: "500.00", volume: "4.48", rate: "111.68" })],
      });
      await renderWithScan(port);
      await fireEvent.press(screen.getByTestId("scan-slot-pump"));
      await waitFor(() => {
        expect(screen.getByTestId("scan-viewfinder")).toBeTruthy();
      });

      await fireEvent.press(screen.getByTestId("scan-torch"));
      expect(screen.getByTestId("scan-viewfinder").props.accessibilityState).toMatchObject({
        checked: true,
      });

      await fireEvent.press(screen.getByTestId("scan-shutter"));
      await waitFor(() => {
        expect(screen.queryByTestId("scan-viewfinder")).toBeNull();
      });
      expect(tag("cost")).toHaveTextContent("Scanned");
    });

    it("offers no torch on a camera without one, and still scans", async () => {
      // A camera with no flash threw "No flash unit" when told to turn its torch off (0.4.0).
      const port = createFakeScanPort({
        hasTorch: false,
        frames: [pumpFrame({ amount: "500.00", volume: "4.48", rate: "111.68" })],
      });
      await renderWithScan(port);
      await fireEvent.press(screen.getByTestId("scan-slot-pump"));
      await waitFor(() => {
        expect(screen.getByTestId("scan-viewfinder")).toBeTruthy();
      });

      expect(screen.queryByTestId("scan-torch")).toBeNull();
      await fireEvent.press(screen.getByTestId("scan-shutter"));
      await waitFor(() => {
        expect(screen.queryByTestId("scan-viewfinder")).toBeNull();
      });
      expect(tag("cost")).toHaveTextContent("Scanned");
    });

    it("marks a value that failed the checks Check this and focuses it, and leaves an unread one empty", async () => {
      const port = createFakeScanPort({
        frames: [pumpFrame({ amount: "500.00", rate: "111.68" })],
      });
      await renderWithScan(port);
      await fireEvent.press(screen.getByTestId("scan-slot-pump"));
      await waitFor(() => {
        expect(screen.getByTestId("scan-shutter")).toBeTruthy();
      });
      await fireEvent.press(screen.getByTestId("scan-shutter"));
      await waitFor(() => {
        expect(tag("cost")).toHaveTextContent("Check this");
      });

      expect(screen.getByTestId("fill-up-input-cost").props.value).toBe("500.00");
      expect(screen.getByTestId("fill-up-input-fuel").props.value).toBe("");
      expect(tag("fuel")).toHaveTextContent("Couldn't read");
      await waitFor(() => {
        expect(focusedInputs()).toEqual(["fill-up-input-cost"]);
      });
    });

    it("drops a field's Scanned tag once the rider edits it", async () => {
      await renderWithScan(createFakeScanPort({ frames: STEADY_PUMP }));
      await scanPump();

      await fireEvent.changeText(screen.getByTestId("fill-up-input-fuel"), "4.5");
      expect(tag("fuel")).toBeNull();
      expect(tag("cost")).toHaveTextContent("Scanned");
    });

    it("guesses Full Fill from the scanned amounts", async () => {
      // ₹487.23 and 4.36 L are neither round: the pump ran until the tank was full.
      const full = [1, 2, 3].map(() =>
        pumpFrame({ amount: "487.23", volume: "4.36", rate: "111.68" })
      );
      await renderWithScan(createFakeScanPort({ frames: full }));
      await scanPump();

      expect(screen.getByTestId("fill-up-tank-full").props.accessibilityState).toMatchObject({
        checked: true,
      });
    });

    it("seals the scanned values through the same checks as typed ones, then deletes the photo", async () => {
      const port = createFakeScanPort({ frames: STEADY_PUMP });
      const storage = await renderWithScan(port);
      await scanPump();
      expect(port.livePhotos()).toHaveLength(1);

      await fireEvent.press(screen.getByTestId("seal-fill-up"));
      expect(screen.getByTestId("fill-up-input-odometer-error")).toHaveTextContent("Required");

      await fireEvent.changeText(screen.getByTestId("fill-up-input-odometer"), "18520");
      await fireEvent.press(screen.getByTestId("seal-fill-up"));
      await waitFor(() => {
        expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
      });

      const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
      expect(saved).toMatchObject({
        fuelAmount: 4.48,
        totalCost: 500,
        odometer: 18520,
        // ₹500 is a round, asked-for amount.
        fullFill: "partial",
      });
      expect(port.livePhotos()).toEqual([]);
    });

    it("deletes a photo taken again in the same slot", async () => {
      const port = createFakeScanPort({ frames: STEADY_PUMP });
      await renderWithScan(port);
      await scanPump();
      await scanPump();
      await waitFor(() => {
        expect(port.livePhotos()).toHaveLength(1);
      });
    });

    describe("Fill-Up Draft", () => {
      /** The sheet goes away (swiped down, app killed) and Log Fill-Up opens again. */
      async function reopen(storage: OctaneStorageAdapter, port: ScanPort) {
        await screen.unmount();
        await renderLogFillUp(SEED, storage, port);
      }

      it("keeps the form across a reopen once the first photo is read", async () => {
        const port = createFakeScanPort({ frames: STEADY_PUMP });
        const storage = await renderWithScan(port);
        await scanPump();
        await fireEvent.changeText(screen.getByTestId("fill-up-input-odometer"), "18520");

        await reopen(storage, port);

        expect(screen.getByTestId("fill-up-input-fuel").props.value).toBe("4.48");
        expect(screen.getByTestId("fill-up-input-cost").props.value).toBe("500.00");
        expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("18520");
        expect(tag("fuel")).toHaveTextContent("Scanned");
        expect(screen.getByTestId("scan-slot-pump-thumbnail")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Discard Fill-Up Draft" })).toBeTruthy();
        expect(port.livePhotos()).toHaveLength(1);
      });

      it("carries the Dashboard Photo across the fuelling to the Pump Photo, then seals both", async () => {
        const dashboard = [1, 2, 3].map(() => dashboardFrame(["ODO", "18520", "km"]));
        const port = createFakeScanPort({ sessions: [dashboard, STEADY_PUMP] });
        const storage = await renderWithScan(port);
        await fireEvent.press(screen.getByTestId("scan-slot-dashboard"));
        await screen.findByTestId("scan-slot-dashboard-thumbnail");

        // The app is killed while the rider fuels.
        await reopen(storage, port);
        expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("18520");
        expect(tag("odometer")).toHaveTextContent("Scanned");
        await scanPump();
        await fireEvent.press(screen.getByTestId("seal-fill-up"));
        await waitFor(() => {
          expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
        });

        const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
        expect(saved).toMatchObject({ fuelAmount: 4.48, totalCost: 500, odometer: 18520 });
        await waitFor(() => {
          expect(port.livePhotos()).toEqual([]);
        });
      });

      it("keeps the draft and its photo when the sheet is closed", async () => {
        const port = createFakeScanPort({ frames: STEADY_PUMP });
        const storage = await renderWithScan(port);
        await scanPump();

        await fireEvent.press(screen.getByTestId("close-log-fill-up"));
        await reopen(storage, port);

        expect(screen.getByTestId("fill-up-input-cost").props.value).toBe("500.00");
        expect(port.livePhotos()).toHaveLength(1);
      });

      it("starts over on Discard Fill-Up Draft, deleting its photo", async () => {
        const port = createFakeScanPort({ frames: STEADY_PUMP });
        const storage = await renderWithScan(port);
        await scanPump();

        await fireEvent.press(screen.getByRole("button", { name: "Discard Fill-Up Draft" }));

        expect(screen.getByTestId("fill-up-input-cost").props.value).toBe("");
        expect(tag("cost")).toBeNull();
        expect(screen.queryByTestId("scan-slot-pump-thumbnail")).toBeNull();
        expect(screen.queryByRole("button", { name: "Discard Fill-Up Draft" })).toBeNull();
        await waitFor(() => {
          expect(port.livePhotos()).toEqual([]);
        });

        await reopen(storage, port);
        expect(screen.getByTestId("fill-up-input-cost").props.value).toBe("");
      });

      it("expires 3 hours after it started, deleting its photo", async () => {
        const port = createFakeScanPort({ frames: STEADY_PUMP });
        const storage = await renderWithScan(port);
        await scanPump();
        await screen.unmount();

        const startedAt = Date.now();
        const clock = jest.spyOn(Date, "now");
        try {
          clock.mockReturnValue(startedAt + 2 * HOUR_MS);
          await renderLogFillUp(SEED, storage, port);
          expect(screen.getByTestId("fill-up-input-cost").props.value).toBe("500.00");
          await screen.unmount();

          clock.mockReturnValue(startedAt + 3 * HOUR_MS + 60_000);
          await renderLogFillUp(SEED, storage, port);
          expect(screen.getByTestId("fill-up-input-cost").props.value).toBe("");
          expect(screen.queryByRole("button", { name: "Discard Fill-Up Draft" })).toBeNull();
          await waitFor(() => {
            expect(port.livePhotos()).toEqual([]);
          });
        } finally {
          clock.mockRestore();
        }
      });

      it("ends when the Fill-Up is sealed", async () => {
        const port = createFakeScanPort({ frames: STEADY_PUMP });
        const storage = await renderWithScan(port);
        await scanPump();
        await fireEvent.changeText(screen.getByTestId("fill-up-input-odometer"), "18520");

        await fireEvent.press(screen.getByTestId("seal-fill-up"));
        await waitFor(() => {
          expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
        });
        await waitFor(() => {
          expect(port.livePhotos()).toEqual([]);
        });

        await reopen(storage, port);
        expect(screen.getByTestId("fill-up-input-cost").props.value).toBe("");
        expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("");
        expect(screen.queryByRole("button", { name: "Discard Fill-Up Draft" })).toBeNull();
      });

      describe("its Vehicle", () => {
        const ACTIVA: Vehicle = {
          ...CRETA,
          id: "veh-2",
          name: "Activa",
          makeModel: "Honda Activa",
        };
        const TWO = { vehicles: [CRETA, ACTIVA], fillUps: [PREVIOUS] };

        async function renderTwo(port: ScanPort, storage = createMemoryStorageAdapter(TWO)) {
          await renderLogFillUp(TWO, storage, port);
          return storage;
        }

        function selectedVehicle() {
          return ["veh-1", "veh-2"].find(
            (id) => screen.getByTestId(`fill-up-vehicle-${id}`).props.accessibilityState?.selected
          );
        }

        it("follows the rider's Vehicle switch: still the one draft, now for that Vehicle", async () => {
          const port = createFakeScanPort({ frames: STEADY_PUMP });
          const storage = await renderTwo(port);
          await scanPump();

          await fireEvent.press(screen.getByTestId("fill-up-vehicle-veh-2"));
          await screen.unmount();
          await renderTwo(port, storage);

          expect(selectedVehicle()).toBe("veh-2");
          expect(screen.getByTestId("fill-up-input-cost").props.value).toBe("500.00");
          expect(screen.getByRole("button", { name: "Discard Fill-Up Draft" })).toBeTruthy();
          expect(port.livePhotos()).toHaveLength(1);
        });

        it("ends with its Vehicle when that Vehicle is archived, photos and all", async () => {
          const port = createFakeScanPort({ frames: STEADY_PUMP });
          const storage = await renderTwo(port);
          await scanPump();
          await screen.unmount();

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
                scanPort={port}
              >
                <GarageScreen />
              </OctaneStoreProvider>
            </SafeAreaProvider>
          );
          const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
          await fireEvent.press(await screen.findByRole("button", { name: "Archive Daily Creta" }));
          const buttons = alert.mock.calls[alert.mock.calls.length - 1]?.[2] as AlertButton[];
          await act(async () => {
            buttons.find((b) => b.text === "Archive")?.onPress?.();
          });
          await waitFor(() => {
            expect(port.livePhotos()).toEqual([]);
          });
          alert.mockRestore();
          await screen.unmount();

          await renderTwo(port, storage);
          expect(screen.getByTestId("fill-up-input-cost").props.value).toBe("");
          expect(screen.queryByRole("button", { name: "Discard Fill-Up Draft" })).toBeNull();
        });

        it("stays for the Vehicle the other Vehicle is archived beside", async () => {
          const port = createFakeScanPort({ frames: STEADY_PUMP });
          const storage = await renderTwo(port);
          await scanPump();
          await screen.unmount();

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
                scanPort={port}
              >
                <GarageScreen />
              </OctaneStoreProvider>
            </SafeAreaProvider>
          );
          const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
          await fireEvent.press(await screen.findByRole("button", { name: "Archive Activa" }));
          const buttons = alert.mock.calls[alert.mock.calls.length - 1]?.[2] as AlertButton[];
          await act(async () => {
            buttons.find((b) => b.text === "Archive")?.onPress?.();
          });
          await waitFor(() => {
            expect(screen.queryByTestId("vault-pass-veh-2")).toBeNull();
          });
          alert.mockRestore();
          expect(port.livePhotos()).toHaveLength(1);
        });
      });

      it("is not started by typing alone", async () => {
        const port = createFakeScanPort({ frames: STEADY_PUMP });
        const storage = await renderWithScan(port);
        await fireEvent.changeText(screen.getByTestId("fill-up-input-fuel"), "40");

        await reopen(storage, port);

        expect(screen.getByTestId("fill-up-input-fuel").props.value).toBe("");
        expect(screen.queryByRole("button", { name: "Discard Fill-Up Draft" })).toBeNull();
      });
    });

    it("opens the photo full screen from its thumbnail", async () => {
      await renderWithScan(createFakeScanPort({ frames: STEADY_PUMP }));
      await scanPump();

      await fireEvent.press(screen.getByTestId("scan-slot-pump-thumbnail"));
      expect(screen.getByTestId("scan-photo-full")).toBeTruthy();
      await fireEvent.press(screen.getByTestId("scan-photo-full-close"));
      expect(screen.queryByTestId("scan-photo-full")).toBeNull();
    });

    describe("Dashboard Photo", () => {
      // The Creta was last filled at 18,000 km.
      const STEADY_DASHBOARD = [1, 2, 3].map(() =>
        dashboardFrame(["10:45", "28°C"], ["TRIP", "A", "520.4"], ["ODO", "18520", "km"])
      );

      async function scanInto(slot: "dashboard" | "pump", photoSlot: "dashboard" | "pump" = slot) {
        await fireEvent.press(screen.getByTestId(`scan-slot-${slot}`));
        await waitFor(() => {
          expect(screen.queryByTestId("scan-viewfinder")).toBeNull();
          expect(screen.getByTestId(`scan-slot-${photoSlot}-thumbnail`)).toBeTruthy();
        });
      }

      it("fills the Odometer as Scanned and closes the camera so the rider can pocket the phone", async () => {
        const port = createFakeScanPort({ frames: STEADY_DASHBOARD });
        await renderWithScan(port);

        await fireEvent.press(screen.getByTestId("scan-slot-dashboard"));
        await waitFor(() => {
          expect(screen.queryByTestId("scan-viewfinder")).toBeNull();
        });
        expect(Haptics.selectionAsync).toHaveBeenCalled();
        expect(screen.getByTestId("scan-slot-dashboard-thumbnail")).toBeTruthy();
        expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("18520");
        expect(tag("odometer")).toHaveTextContent("Scanned");
        // The dashboard has no pump values: Fuel and Cost are left as they were.
        expect(screen.getByTestId("fill-up-input-fuel").props.value).toBe("");
        expect(tag("fuel")).toBeNull();
        expect(tag("cost")).toBeNull();
        expect(focusedInputs()).toEqual([]);
      });

      it("shows the ignition framing guide on the dashboard camera", async () => {
        await renderWithScan(createFakeScanPort({ frames: [] }));
        await fireEvent.press(screen.getByTestId("scan-slot-dashboard"));
        await waitFor(() => {
          expect(screen.getByTestId("scan-viewfinder")).toBeTruthy();
        });
        expect(screen.getByText("Ignition on, before fuelling")).toBeTruthy();
      });

      it("uses a pump photo taken in the dashboard slot as the Pump Photo", async () => {
        const port = createFakeScanPort({ frames: STEADY_PUMP });
        await renderWithScan(port);
        await scanInto("dashboard", "pump");

        expect(screen.queryByTestId("scan-slot-dashboard-thumbnail")).toBeNull();
        expect(screen.getByTestId("fill-up-input-fuel").props.value).toBe("4.48");
        expect(screen.getByTestId("fill-up-input-cost").props.value).toBe("500.00");
        expect(tag("cost")).toHaveTextContent("Scanned");
        expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("");
        expect(tag("odometer")).toBeNull();
      });

      it("uses a dashboard photo taken in the pump slot as the Dashboard Photo", async () => {
        const port = createFakeScanPort({ frames: STEADY_DASHBOARD });
        await renderWithScan(port);
        await scanInto("pump", "dashboard");

        expect(screen.queryByTestId("scan-slot-pump-thumbnail")).toBeNull();
        expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("18520");
        expect(tag("odometer")).toHaveTextContent("Scanned");
        expect(tag("fuel")).toBeNull();
        expect(tag("cost")).toBeNull();
      });

      it("takes both photos one after the other and seals what they read", async () => {
        const port = createFakeScanPort({ sessions: [STEADY_DASHBOARD, STEADY_PUMP] });
        const storage = await renderWithScan(port);
        await scanInto("dashboard");
        await scanInto("pump");
        expect(port.livePhotos()).toHaveLength(2);

        await fireEvent.press(screen.getByTestId("seal-fill-up"));
        await waitFor(() => {
          expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
        });
        const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
        expect(saved).toMatchObject({ fuelAmount: 4.48, totalCost: 500, odometer: 18520 });
        expect(port.livePhotos()).toEqual([]);
      });

      it("marks an odometer that failed the checks Check this and focuses it", async () => {
        // Below the last odometer: a misread, or the wrong Vehicle.
        const below = dashboardFrame(["ODO", "17520"]);
        await renderWithScan(createFakeScanPort({ frames: [below] }));
        await fireEvent.press(screen.getByTestId("scan-slot-dashboard"));
        await waitFor(() => {
          expect(screen.getByTestId("scan-shutter")).toBeTruthy();
        });
        await fireEvent.press(screen.getByTestId("scan-shutter"));
        await waitFor(() => {
          expect(tag("odometer")).toHaveTextContent("Check this");
        });
        expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("17520");
        await waitFor(() => {
          expect(focusedInputs()).toEqual(["fill-up-input-odometer"]);
        });
      });

      it("skips the Pump Photo: the rider types Fuel and Cost and seals as today", async () => {
        const port = createFakeScanPort({ frames: STEADY_DASHBOARD });
        const storage = await renderWithScan(port);
        await scanInto("dashboard");

        await fireEvent.changeText(screen.getByTestId("fill-up-input-fuel"), "4.2");
        await fireEvent.changeText(screen.getByTestId("fill-up-input-cost"), "469.06");
        await fireEvent.press(screen.getByTestId("seal-fill-up"));
        await waitFor(() => {
          expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
        });
        const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
        expect(saved).toMatchObject({ fuelAmount: 4.2, totalCost: 469.06, odometer: 18520 });
      });

      describe("Gauge Reading", () => {
        const BARS: Vehicle = { ...CRETA, gauge: { type: "bars", barCount: 5 } };

        /** A steady dashboard whose cluster looks like `luma`. */
        function dashboardShowing(luma: ScanLumaPlane): ScanFrame[] {
          return [1, 2, 3].map(() => ({
            ...dashboardFrame(["ODO", "18520", "km"]),
            luma,
          }));
        }

        async function renderScanningGauge(
          vehicle: Vehicle,
          frames: readonly ScanFrame[]
        ) {
          const seed = { vehicles: [vehicle], fillUps: [PREVIOUS] };
          const storage = createMemoryStorageAdapter(seed);
          await renderLogFillUp(seed, storage, createFakeScanPort({ frames }));
          await scanInto("dashboard");
          return storage;
        }

        function gaugeTag() {
          return within(screen.getByTestId("fill-up-gauge-row")).queryByTestId("fill-up-gauge-tag");
        }

        async function sealTyped() {
          await fireEvent.changeText(screen.getByTestId("fill-up-input-fuel"), "4.2");
          await fireEvent.changeText(screen.getByTestId("fill-up-input-cost"), "469.06");
          await fireEvent.press(screen.getByTestId("seal-fill-up"));
          await waitFor(() => {
            expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
          });
        }

        it("presets the picker from the Dashboard Photo, tagged Scanned, beside the photo", async () => {
          await renderScanningGauge(BARS, dashboardShowing(barGaugeLuma({ barCount: 5, lit: 3 })));

          const row = within(screen.getByTestId("fill-up-gauge-row"));
          expect(row.getByTestId("fill-up-gauge-mark-3").props.accessibilityState).toMatchObject({
            selected: true,
          });
          expect(gaugeTag()).toHaveTextContent("Scanned");
          expect(row.getByTestId("fill-up-gauge-photo")).toBeTruthy();
        });

        it("opens the Dashboard Photo full screen from beside the picker", async () => {
          await renderScanningGauge(BARS, dashboardShowing(barGaugeLuma({ barCount: 5, lit: 3 })));

          await fireEvent.press(screen.getByTestId("fill-up-gauge-photo"));
          expect(screen.getByTestId("scan-photo-full")).toBeTruthy();
        });

        it("saves the suggestion when the rider seals it unchanged", async () => {
          const storage = await renderScanningGauge(
            BARS,
            dashboardShowing(barGaugeLuma({ barCount: 5, lit: 3 }))
          );
          await sealTyped();

          const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
          expect(saved?.gaugeReading).toBe(3);
        });

        it("saves the one-tap correction instead, and drops the tag", async () => {
          const storage = await renderScanningGauge(
            BARS,
            dashboardShowing(barGaugeLuma({ barCount: 5, lit: 3 }))
          );
          await fireEvent.press(screen.getByTestId("fill-up-gauge-mark-4"));
          expect(gaugeTag()).toBeNull();
          await sealTyped();

          const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
          expect(saved?.gaugeReading).toBe(4);
        });

        it("suggests Reserve from a blinking last bar, saved as Reserve", async () => {
          const on = {
            ...dashboardFrame(["ODO", "18520", "km"]),
            luma: barGaugeLuma({ barCount: 5, lit: 1 }),
          };
          const off = {
            ...dashboardFrame(["ODO", "18520", "km"]),
            luma: barGaugeLuma({ barCount: 5, lit: 0 }),
          };
          // Watched long enough to see it blink, at the camera's cadence: lit half a second, dark half.
          const blinking = Array.from(
            { length: GAUGE_WATCH_MS / SCAN_FRAME_INTERVAL_MS + 1 },
            (_, i) => (Math.floor((i * SCAN_FRAME_INTERVAL_MS) / 500) % 2 ? off : on)
          );
          const storage = await renderScanningGauge(BARS, blinking);

          expect(
            screen.getByTestId("fill-up-gauge-reserve").props.accessibilityState
          ).toMatchObject({
            selected: true,
          });
          await sealTyped();
          const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
          expect(saved?.gaugeReading).toBe("reserve");
        });

        it("shows an empty gauge as an Empty mark, saved as 0", async () => {
          const storage = await renderScanningGauge(
            { ...CRETA, gauge: { type: "needle" } },
            dashboardShowing(needleGaugeLuma({ eighths: 0 }))
          );

          expect(screen.getByTestId("fill-up-gauge-empty").props.accessibilityState).toMatchObject({
            selected: true,
          });
          await sealTyped();
          const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
          expect(saved?.gaugeReading).toBe(0);
        });

        it("marks a doubtful reading Check this, taken with the shutter", async () => {
          const frames = [2, 3, 4].map((lit) => ({
            ...dashboardFrame(["ODO", "18520", "km"]),
            luma: barGaugeLuma({ barCount: 5, lit }),
          }));
          const seed = { vehicles: [BARS], fillUps: [PREVIOUS] };
          await renderLogFillUp(seed, createMemoryStorageAdapter(seed), createFakeScanPort({ frames }));
          await fireEvent.press(screen.getByTestId("scan-slot-dashboard"));
          // The gauge disagrees from frame to frame: the camera never snaps by itself.
          await fireEvent.press(await screen.findByTestId("scan-shutter"));
          await waitFor(() => {
            expect(screen.getByTestId("scan-slot-dashboard-thumbnail")).toBeTruthy();
          });
          expect(gaugeTag()).toHaveTextContent("Check this");
        });

        it("says when it couldn't read the gauge, leaving the picker blank", async () => {
          await renderScanningGauge(BARS, STEADY_DASHBOARD);
          expect(gaugeTag()).toHaveTextContent("Couldn't read");
          expect(screen.getByTestId("fill-up-gauge-mark-1").props.accessibilityState).toMatchObject(
            { selected: false }
          );
        });

        it("suggests nothing for a Vehicle with no gauge set", async () => {
          const storage = await renderScanningGauge(
            CRETA,
            dashboardShowing(barGaugeLuma({ barCount: 5, lit: 3 }))
          );
          expect(screen.queryByTestId("fill-up-gauge-row")).toBeNull();
          await sealTyped();
          const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
          expect(saved?.gaugeReading ?? null).toBeNull();
        });

        describe("asked inline when the Vehicle has no gauge", () => {
          const THREE_OF_FIVE = dashboardShowing(barGaugeLuma({ barCount: 5, lit: 3 }));

          function question() {
            return within(screen.getByTestId("fill-up-gauge-question"));
          }

          it("asks with the Dashboard Photo, and only once one is taken", async () => {
            const seed = { vehicles: [CRETA], fillUps: [PREVIOUS] };
            await renderLogFillUp(
              seed,
              createMemoryStorageAdapter(seed),
              createFakeScanPort({ frames: THREE_OF_FIVE })
            );
            expect(screen.queryByTestId("fill-up-gauge-question")).toBeNull();

            await scanInto("dashboard");
            expect(question().getByText("What gauge does this Vehicle have?")).toBeTruthy();
            expect(question().getByTestId("fill-up-gauge-question-photo")).toBeTruthy();
            // The odometer is read either way.
            expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("18520");
          });

          async function renderAsking(frames: readonly ScanFrame[]) {
            const seed = { vehicles: [CRETA], fillUps: [PREVIOUS] };
            const storage = createMemoryStorageAdapter(seed);
            await renderLogFillUp(seed, storage, createFakeScanPort({ frames }));
            await scanInto("dashboard");
            return storage;
          }

          async function savedGauge(storage: OctaneStorageAdapter) {
            const vehicles = await storage.loadAllVehicles();
            return vehicles.find((v) => v.id === CRETA.id)?.gauge ?? null;
          }

          it("saves bars and their count to the Vehicle, then suggests the reading from the same photo", async () => {
            const storage = await renderAsking(THREE_OF_FIVE);

            await fireEvent.press(question().getByTestId("fill-up-gauge-question-type-bars"));
            await fireEvent.press(question().getByTestId("fill-up-gauge-question-bars-5"));

            await waitFor(() => {
              expect(screen.getByTestId("fill-up-gauge-row")).toBeTruthy();
            });
            expect(screen.queryByTestId("fill-up-gauge-question")).toBeNull();
            expect(await savedGauge(storage)).toEqual({ type: "bars", barCount: 5 });
            expect(
              screen.getByTestId("fill-up-gauge-mark-3").props.accessibilityState
            ).toMatchObject({ selected: true });
            expect(gaugeTag()).toHaveTextContent("Scanned");

            await sealTyped();
            const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
            expect(saved).toMatchObject({ odometer: 18520, gaugeReading: 3 });
          });

          it("saves a needle to the Vehicle and reads it in eighths from the same photo", async () => {
            const storage = await renderAsking(
              dashboardShowing(needleGaugeLuma({ eighths: 6 }))
            );

            await fireEvent.press(question().getByTestId("fill-up-gauge-question-type-needle"));

            await waitFor(() => {
              expect(screen.getByTestId("fill-up-gauge-row")).toBeTruthy();
            });
            expect(await savedGauge(storage)).toEqual({ type: "needle" });
            expect(
              screen.getByTestId("fill-up-gauge-mark-6").props.accessibilityState
            ).toMatchObject({ selected: true });
          });

          it("keeps the Capacity Nudge from asking for the gauge again, but not for the Tank Capacity", async () => {
            const storage = await renderAsking(THREE_OF_FIVE);
            await fireEvent.press(question().getByTestId("fill-up-gauge-question-type-needle"));
            await waitFor(() => {
              expect(screen.getByTestId("fill-up-gauge-row")).toBeTruthy();
            });
            await screen.unmount();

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
                >
                  <GarageScreen />
                </OctaneStoreProvider>
              </SafeAreaProvider>
            );
            // The Creta still has no Tank Capacity, so the nudge asks for that alone.
            const nudge = within(await screen.findByTestId("capacity-nudge"));
            expect(nudge.getByText(/Daily Creta/)).toBeTruthy();
            expect(nudge.getByText(/Tank Capacity/)).toBeTruthy();
            expect(nudge.queryByText(/gauge/i)).toBeNull();
          });

          it("leaves the gauge unset when skipped, and the form still seals", async () => {
            const storage = await renderAsking(THREE_OF_FIVE);

            await fireEvent.press(question().getByTestId("fill-up-gauge-question-skip"));
            expect(screen.queryByTestId("fill-up-gauge-question")).toBeNull();
            expect(screen.queryByTestId("fill-up-gauge-row")).toBeNull();

            await sealTyped();
            expect(await savedGauge(storage)).toBeNull();
            const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
            expect(saved).toMatchObject({ odometer: 18520 });
            expect(saved?.gaugeReading ?? null).toBeNull();
          });

          describe("in a Fill-Up Draft reopened later", () => {
            async function renderAskingThenReopen() {
              const seed = { vehicles: [CRETA], fillUps: [PREVIOUS] };
              const storage = createMemoryStorageAdapter(seed);
              const port = createFakeScanPort({ frames: THREE_OF_FIVE });
              await renderLogFillUp(seed, storage, port);
              await scanInto("dashboard");
              return {
                storage,
                port,
                reopen: async () => {
                  // The app was killed: only the Fill-Up Draft and its cached photo are left.
                  await screen.unmount();
                  await renderLogFillUp(seed, storage, port);
                },
              };
            }

            it("reads the gauge from the cached Dashboard Photo once answered", async () => {
              const { storage, reopen } = await renderAskingThenReopen();
              await reopen();

              await fireEvent.press(question().getByTestId("fill-up-gauge-question-type-bars"));
              await fireEvent.press(question().getByTestId("fill-up-gauge-question-bars-5"));

              await waitFor(() => {
                expect(
                  screen.getByTestId("fill-up-gauge-mark-3").props.accessibilityState
                ).toMatchObject({ selected: true });
              });
              expect(gaugeTag()).toHaveTextContent("Scanned");
              expect(await savedGauge(storage)).toEqual({ type: "bars", barCount: 5 });
            });

            it("stays skipped once skipped", async () => {
              const { reopen } = await renderAskingThenReopen();
              await fireEvent.press(question().getByTestId("fill-up-gauge-question-skip"));

              await reopen();

              expect(screen.getByTestId("scan-slot-dashboard-thumbnail")).toBeTruthy();
              expect(screen.queryByTestId("fill-up-gauge-question")).toBeNull();
            });
          });

          it("still seals when left unanswered", async () => {
            const storage = await renderAsking(THREE_OF_FIVE);
            await sealTyped();
            expect(await savedGauge(storage)).toBeNull();
          });

          it("never asks for a Vehicle that has a gauge", async () => {
            await renderScanningGauge(BARS, THREE_OF_FIVE);
            expect(screen.queryByTestId("fill-up-gauge-question")).toBeNull();
          });
        });
      });

      it("skips the Dashboard Photo: the rider types the Odometer and seals as today", async () => {
        const port = createFakeScanPort({ frames: STEADY_PUMP });
        const storage = await renderWithScan(port);
        await scanInto("pump");
        expect(screen.queryByTestId("scan-slot-dashboard-thumbnail")).toBeNull();
        expect(tag("odometer")).toBeNull();

        await fireEvent.changeText(screen.getByTestId("fill-up-input-odometer"), "18520");
        await fireEvent.press(screen.getByTestId("seal-fill-up"));
        await waitFor(() => {
          expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
        });
        const saved = (await storage.loadAllFillUps()).find((f) => f.id !== "fill-1");
        expect(saved).toMatchObject({ fuelAmount: 4.48, totalCost: 500, odometer: 18520 });
      });
    });

    describe("Dashboard Layout", () => {
      const LAYOUT_KEY = "scan:dashboard_layout:veh-1";
      const BARS: Vehicle = { ...CRETA, gauge: { type: "bars", barCount: 5 } };
      // The Creta was last filled at 18,000 km; the odometer is on the third line.
      const STEADY_DASHBOARD = [1, 2, 3].map(() =>
        dashboardFrame(["10:45", "28°C"], ["TRIP", "A", "520.4"], ["ODO", "18520", "km"])
      );
      /** Where `frameOf` draws "18520", after "ODO" on the third line, as fractions of its frame. */
      const ODOMETER_BOX = { x: 0.13, y: 0.24, width: 0.15, height: 0.06 };

      async function scanDashboardOf(
        vehicle: Vehicle,
        frames: readonly ScanFrame[],
        meta: Record<string, string> = {}
      ) {
        const seed = { vehicles: [vehicle], fillUps: [PREVIOUS], meta };
        const storage = createMemoryStorageAdapter(seed);
        await renderLogFillUp(seed, storage, createFakeScanPort({ frames }));
        await fireEvent.press(screen.getByTestId("scan-slot-dashboard"));
        // Steady frames snap by themselves; others wait for the shutter.
        await waitFor(() => {
          expect(
            screen.queryByTestId("scan-shutter") ??
              screen.queryByTestId("scan-slot-dashboard-thumbnail")
          ).toBeTruthy();
        });
        const shutter = screen.queryByTestId("scan-shutter");
        if (shutter) await fireEvent.press(shutter);
        await waitFor(() => {
          expect(screen.queryByTestId("scan-viewfinder")).toBeNull();
          expect(screen.getByTestId("scan-slot-dashboard-thumbnail")).toBeTruthy();
        });
        return storage;
      }

      async function sealWithPumpValues() {
        await fireEvent.changeText(screen.getByTestId("fill-up-input-fuel"), "4.2");
        await fireEvent.changeText(screen.getByTestId("fill-up-input-cost"), "469.06");
        await fireEvent.press(screen.getByTestId("seal-fill-up"));
        await waitFor(() => {
          expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
        });
      }

      async function storedLayout(storage: OctaneStorageAdapter) {
        const raw = await storage.getMetaValue(LAYOUT_KEY);
        return raw ? JSON.parse(raw) : null;
      }

      it("learns where the odometer sits from a Scan sealed unchanged, on this phone only", async () => {
        const storage = await scanDashboardOf(CRETA, STEADY_DASHBOARD);
        await sealWithPumpValues();

        await waitFor(async () => {
          expect(await storedLayout(storage)).toEqual({ odometer: ODOMETER_BOX });
        });
        // Kept beside the Vehicle, never on it: the Vehicle record is what syncs.
        expect(await storage.loadAllVehicles()).toEqual([CRETA]);
      });

      it("learns nothing from a Scan whose odometer the rider corrected", async () => {
        const storage = await scanDashboardOf(CRETA, STEADY_DASHBOARD);
        await fireEvent.changeText(screen.getByTestId("fill-up-input-odometer"), "18521");
        await sealWithPumpValues();

        expect(await storedLayout(storage)).toBeNull();
      });

      it("learns the gauge too, when its Gauge Reading is sealed unchanged", async () => {
        const frames = [1, 2, 3].map(() => ({
          ...dashboardFrame(["ODO", "18520", "km"]),
          luma: barGaugeLuma({ barCount: 5, lit: 3 }),
        }));
        const storage = await scanDashboardOf(BARS, frames);
        await sealWithPumpValues();

        await waitFor(async () => {
          expect(await storedLayout(storage)).toMatchObject({
            odometer: { x: 0.13, y: 0, width: 0.15, height: 0.06 },
            gauge: { box: expect.any(Object), lit: expect.any(Number), unlit: expect.any(Number) },
          });
        });
      });

      it("learns nothing from a Scan whose Gauge Reading the rider corrected", async () => {
        const frames = [1, 2, 3].map(() => ({
          ...dashboardFrame(["ODO", "18520", "km"]),
          luma: barGaugeLuma({ barCount: 5, lit: 3 }),
        }));
        const storage = await scanDashboardOf(BARS, frames);
        await fireEvent.press(screen.getByTestId("fill-up-gauge-mark-4"));
        await sealWithPumpValues();

        expect(await storedLayout(storage)).toBeNull();
      });

      it("reads the next Scan where the learned layout says the odometer sits", async () => {
        // The odometer (18620) and an unlabelled trip meter (18100) both fit above 18,000.
        const frames = [1, 2, 3].map(() =>
          dashboardFrame(["10:45"], ["18620", "km"], ["18100"])
        );
        const learned = JSON.stringify({ odometer: { x: 0, y: 0.12, width: 0.15, height: 0.06 } });

        await scanDashboardOf(CRETA, frames, { [LAYOUT_KEY]: learned });
        expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("18620");
        expect(tag("odometer")).toHaveTextContent("Scanned");
      });

      it("can't tell the same odometer apart before a layout is learned", async () => {
        const frames = [1, 2, 3].map(() =>
          dashboardFrame(["10:45"], ["18620", "km"], ["18100"])
        );
        await scanDashboardOf(CRETA, frames);
        expect(tag("odometer")).toHaveTextContent("Check this");
      });
    });

    describe("the odometer picks the Vehicle", () => {
      // The Creta (selected) was last filled at 18,000 km, the Activa at 4,200 km.
      const ACTIVA: Vehicle = {
        ...CRETA,
        id: "veh-2",
        name: "Activa",
        makeModel: "Honda Activa",
        defaultFuelVariant: "petrol_xp95",
        gauge: { type: "bars", barCount: 6 },
      };
      const ACTIVA_PREVIOUS: FillUp = {
        ...PREVIOUS,
        id: "fill-2",
        vehicleId: "veh-2",
        fuelAmount: 4,
        totalCost: 400,
        odometer: 4200,
      };
      const GARAGE_SEED = {
        vehicles: [{ ...CRETA, gauge: { type: "needle" } as const }, ACTIVA],
        fillUps: [PREVIOUS, ACTIVA_PREVIOUS],
      };

      async function scanDashboard(...frames: ScanFrame[]) {
        const storage = createMemoryStorageAdapter(GARAGE_SEED);
        await renderLogFillUp(GARAGE_SEED, storage, createFakeScanPort({ frames }));
        expect(screen.getByTestId("fill-up-vehicle-veh-1").props.accessibilityState).toMatchObject({
          selected: true,
        });
        await fireEvent.press(screen.getByTestId("fuel-variant-pill-diesel_normal"));
        await fireEvent.press(screen.getByTestId("fill-up-gauge-mark-4"));
        await fireEvent.press(screen.getByTestId("scan-slot-dashboard"));
        await waitFor(() => {
          expect(screen.getByTestId("scan-shutter")).toBeTruthy();
        });
        await fireEvent.press(screen.getByTestId("scan-shutter"));
        await waitFor(() => {
          expect(screen.getByTestId("scan-slot-dashboard-thumbnail")).toBeTruthy();
        });
        return storage;
      }

      function selectedVehicle(): string | undefined {
        return ["veh-1", "veh-2"].find(
          (id) => screen.getByTestId(`fill-up-vehicle-${id}`).props.accessibilityState?.selected
        );
      }

      it("switches to the one other Vehicle the odometer fits, says so, and follows the Vehicle-select rules", async () => {
        const storage = await scanDashboard(dashboardFrame(["ODO", "4350", "km"]));

        expect(selectedVehicle()).toBe("veh-2");
        expect(screen.getByTestId("fill-up-vehicle-switched")).toHaveTextContent(
          "Switched to Activa: odometer matches"
        );
        expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("4350");
        expect(tag("odometer")).toHaveTextContent("Scanned");
        // The Fill-Up Draft the photo started is for the Activa.
        await waitFor(async () => {
          const draft = JSON.parse((await storage.getMetaValue(FILL_UP_DRAFT_META_KEY)) ?? "{}");
          expect(draft.form).toMatchObject({ vehicleId: "veh-2", fuelVariantOverride: null });
        });
        // The Fuel Variant goes back to the Activa's own, and the Gauge Reading resets.
        expect(
          screen.getByTestId("fuel-variant-pill-petrol_xp95").props.accessibilityState
        ).toMatchObject({ selected: true });
        expect(screen.getByTestId("fill-up-gauge-mark-6")).toBeTruthy();
        expect(
          screen.getByTestId("fill-up-gauge-mark-4").props.accessibilityState?.selected
        ).toBeFalsy();

        await fireEvent.changeText(screen.getByTestId("fill-up-input-fuel"), "4.2");
        await fireEvent.changeText(screen.getByTestId("fill-up-input-cost"), "469.06");
        await fireEvent.press(screen.getByTestId("seal-fill-up"));
        await waitFor(() => {
          expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
        });
        const saved = (await storage.loadAllFillUps()).find(
          (f) => f.id !== "fill-1" && f.id !== "fill-2"
        );
        expect(saved).toMatchObject({ vehicleId: "veh-2", odometer: 4350 });
      });

      it("reads the gauge of the Vehicle it switched to, and keeps the suggestion through the switch", async () => {
        const storage = await scanDashboard({
          ...dashboardFrame(["ODO", "4350", "km"]),
          luma: barGaugeLuma({ barCount: 6, lit: 2 }),
        });

        expect(selectedVehicle()).toBe("veh-2");
        expect(
          screen.getByTestId("fill-up-gauge-mark-2").props.accessibilityState
        ).toMatchObject({ selected: true });
        expect(
          within(screen.getByTestId("fill-up-gauge-row")).getByTestId("fill-up-gauge-tag")
        ).toHaveTextContent("Scanned");

        await fireEvent.changeText(screen.getByTestId("fill-up-input-fuel"), "4.2");
        await fireEvent.changeText(screen.getByTestId("fill-up-input-cost"), "469.06");
        await fireEvent.press(screen.getByTestId("seal-fill-up"));
        await waitFor(() => {
          expect(screen.getByTestId("peak-end-verdict")).toBeTruthy();
        });
        const saved = (await storage.loadAllFillUps()).find(
          (f) => f.id !== "fill-1" && f.id !== "fill-2"
        );
        expect(saved).toMatchObject({ vehicleId: "veh-2", gaugeReading: 2 });
      });

      it("leaves the selection alone when the odometer fits no Vehicle", async () => {
        await scanDashboard(dashboardFrame(["ODO", "95000", "km"]));

        expect(selectedVehicle()).toBe("veh-1");
        expect(screen.queryByTestId("fill-up-vehicle-switched")).toBeNull();
        expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("95000");
        expect(tag("odometer")).toHaveTextContent("Check this");
        expect(
          screen.getByTestId("fuel-variant-pill-diesel_normal").props.accessibilityState
        ).toMatchObject({ selected: true });
      });

      it("leaves the selection alone when the odometer fits several Vehicles", async () => {
        // Two unlabelled numbers, one fitting each Vehicle: the photo can't say which it is.
        await scanDashboard(dashboardFrame(["4350"], ["18520"]));

        expect(selectedVehicle()).toBe("veh-1");
        expect(screen.queryByTestId("fill-up-vehicle-switched")).toBeNull();
      });

      it("leaves the selection alone when the odometer fits the selected Vehicle", async () => {
        await scanDashboard(dashboardFrame(["ODO", "18520", "km"]));

        expect(selectedVehicle()).toBe("veh-1");
        expect(screen.queryByTestId("fill-up-vehicle-switched")).toBeNull();
        expect(screen.getByTestId("fill-up-input-odometer").props.value).toBe("18520");
      });
    });
  });
});
