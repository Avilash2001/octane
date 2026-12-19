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
import { Alert, StyleSheet, type AlertButton } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";
import OverviewScreen from "../app/(tabs)/index";
import { createFixedLocationPort } from "../services/location-port";
import { createMemoryStorageAdapter } from "../services/storage-shared";
import { OctaneStoreProvider } from "../state/octane-store";

const VEHICLES: Vehicle[] = [
  {
    id: "veh-1",
    name: "Daily Creta",
    makeModel: "Hyundai Creta",
    year: 2024,
    distanceUnit: "km",
    volumeUnit: "L",
    currency: "INR",
    defaultFuelVariant: "petrol_normal",
    tankCapacity: 50,
    accentColor: "#F59E0B",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "veh-2",
    name: "Himalayan 450",
    makeModel: "Royal Enfield",
    year: 2024,
    distanceUnit: "km",
    volumeUnit: "L",
    currency: "INR",
    defaultFuelVariant: "petrol_xp95",
    accentColor: "#10B981",
    createdAt: "2026-01-02T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
  },
];

const FILL_UPS: FillUp[] = [
  {
    id: "fill-1",
    vehicleId: "veh-1",
    fuelAmount: 35,
    totalCost: 3600,
    odometer: 18000,
    fuelVariant: "petrol_normal",
    loggedAt: "2026-01-10T10:00:00.000Z",
    createdAt: "2026-01-10T10:00:00.000Z",
    updatedAt: "2026-01-10T10:00:00.000Z",
  },
  {
    id: "fill-2",
    vehicleId: "veh-1",
    fuelAmount: 40,
    totalCost: 4000,
    odometer: 18520,
    fuelVariant: "petrol_normal",
    loggedAt: "2026-01-20T10:00:00.000Z",
    createdAt: "2026-01-20T10:00:00.000Z",
    updatedAt: "2026-01-20T10:00:00.000Z",
  },
  {
    id: "fill-3",
    vehicleId: "veh-2",
    fuelAmount: 12,
    totalCost: 1320,
    odometer: 4200,
    fuelVariant: "petrol_xp95",
    loggedAt: "2026-01-22T10:00:00.000Z",
    createdAt: "2026-01-22T10:00:00.000Z",
    updatedAt: "2026-01-22T10:00:00.000Z",
  },
];

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

async function renderOverview(
  seed?: { vehicles?: Vehicle[]; fillUps?: FillUp[] },
  storage = createMemoryStorageAdapter(seed)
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
      >
        <OverviewScreen />
      </OctaneStoreProvider>
    </SafeAreaProvider>
  );
}

async function renderPopulated() {
  await renderOverview({ vehicles: VEHICLES, fillUps: FILL_UPS });
  await waitFor(() => {
    expect(screen.getByTestId("vehicle-pass-veh-1")).toBeTruthy();
  });
}

function ledgerRowIds() {
  return screen
    .queryAllByTestId(/^fill-up-row-(?!.*-variant-bar$)/)
    .map((row) => String(row.props.testID).replace("fill-up-row-", ""));
}

function passStyle(vehicleId: string) {
  return StyleSheet.flatten(
    screen.getByTestId(`vehicle-pass-${vehicleId}-motion`).props.style
  );
}

describe("Overview — Vault Deck", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_OS = "ios";
    jest.mocked(useReducedMotion).mockReturnValue(false);
  });

  describe("Club Welcome (empty garage)", () => {
    it("renders the Club Welcome stage with the Add First Vehicle CTA", async () => {
      await renderOverview();

      await waitFor(() => {
        expect(screen.getByText("Every drop, measured in precision.")).toBeTruthy();
      });
      expect(screen.queryByTestId("vehicle-pass-carousel")).toBeNull();

      await fireEvent.press(
        screen.getByRole("button", { name: "Add First Vehicle" })
      );
      expect(router.push).toHaveBeenCalledWith("/add-vehicle");
    });

    it("populates Vehicles and Fill-Ups immediately from Preview Sample Garage", async () => {
      await renderOverview();

      await fireEvent.press(
        await screen.findByRole("button", { name: "Preview Sample Garage" })
      );

      await waitFor(() => {
        expect(screen.getByText("Daily Creta")).toBeTruthy();
      });
      expect(screen.getByText("Himalayan 450")).toBeTruthy();
      expect(ledgerRowIds().length).toBeGreaterThan(0);
      expect(screen.queryByText("Every drop, measured in precision.")).toBeNull();
    });

    it("reports a failed sample load instead of leaving an unhandled rejection", async () => {
      const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
      const storage = {
        ...createMemoryStorageAdapter(),
        upsertVehicle: jest.fn(async () => {
          throw new Error("disk full");
        }),
      };
      await renderOverview(undefined, storage);

      await fireEvent.press(
        await screen.findByRole("button", { name: "Preview Sample Garage" })
      );

      await waitFor(() => {
        expect(alertSpy).toHaveBeenCalledWith(
          "Sample Garage unavailable",
          expect.any(String)
        );
      });
      expect(screen.getByText("Every drop, measured in precision.")).toBeTruthy();
      expect(
        screen.getByRole("button", { name: "Preview Sample Garage" }).props
          .accessibilityState
      ).toEqual(expect.objectContaining({ disabled: false }));
      alertSpy.mockRestore();
    });
  });

  describe("Vehicle Pass carousel", () => {
    it("shows each Vehicle Pass with Fuel Variant, Economy Range and latest odometer", async () => {
      await renderPopulated();

      const creta = within(screen.getByTestId("vehicle-pass-veh-1"));
      expect(creta.getByText("Daily Creta")).toBeTruthy();
      expect(creta.getByText("Petrol")).toBeTruthy();
      // Two ₹ top-ups into a 50 L tank, 520 km apart: 25–50 L burned.
      expect(creta.getByText("10–21")).toBeTruthy();
      expect(creta.getByText("km/L")).toBeTruthy();
      expect(creta.getByText("learning · 2 fills")).toBeTruthy();

      // No Tank Capacity and a single Fill-Up: nothing honest to show yet.
      const himalayan = within(screen.getByTestId("vehicle-pass-veh-2"));
      expect(himalayan.getByText("—")).toBeTruthy();
      expect(creta.getByText("18,520 km")).toBeTruthy();
      expect(creta.getByText(/ ago$/)).toBeTruthy();
    });

    it("tapping a pass selects that Vehicle with a selection haptic and updates the strip and ledger", async () => {
      await renderPopulated();
      expect(ledgerRowIds()).toEqual(["fill-2", "fill-1"]);
      // The range covers the ₹4,000 for 40 L (₹100/L), 520 km on 25–50 L burned
      // (10.4–20.8 km/L): a span per km.
      expect(
        within(screen.getByTestId("telemetry-costPerDistance")).getByText(
          "₹4.81–₹9.62"
        )
      ).toBeTruthy();

      await fireEvent.press(
        screen.getByRole("button", { name: /Himalayan 450 Vehicle Pass/ })
      );

      await waitFor(() => {
        expect(ledgerRowIds()).toEqual(["fill-3"]);
      });
      expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
      expect(
        screen.getByRole("button", { name: /Himalayan 450 Vehicle Pass/ }).props
          .accessibilityState
      ).toEqual(expect.objectContaining({ selected: true }));
      expect(
        within(screen.getByTestId("telemetry-totalSpent")).getByText("₹1,320")
      ).toBeTruthy();
      expect(
        within(screen.getByTestId("telemetry-costPerDistance")).getByText("--")
      ).toBeTruthy();
    });

    it("tapping the already-active pass does not re-select or buzz", async () => {
      await renderPopulated();

      await fireEvent.press(
        screen.getByRole("button", { name: /Daily Creta Vehicle Pass/ })
      );

      expect(Haptics.selectionAsync).not.toHaveBeenCalled();
      expect(ledgerRowIds()).toEqual(["fill-2", "fill-1"]);
    });

    it("swiping to a pass selects it once the carousel settles", async () => {
      await renderPopulated();
      const carousel = screen.getByTestId("vehicle-pass-carousel");
      const interval = Number(carousel.props.snapToInterval);
      expect(interval).toBeGreaterThan(0);

      await fireEvent(carousel, "momentumScrollEnd", {
        nativeEvent: { contentOffset: { x: interval * 1.1, y: 0 } },
      });

      await waitFor(() => {
        expect(ledgerRowIds()).toEqual(["fill-3"]);
      });
      expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);

      // Overscrolling onto the trailing Add Vehicle stub keeps the last Vehicle.
      await fireEvent(carousel, "momentumScrollEnd", {
        nativeEvent: { contentOffset: { x: interval * 5, y: 0 } },
      });
      expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
      expect(ledgerRowIds()).toEqual(["fill-3"]);
    });

    it("recedes inactive passes with scale only when motion is allowed", async () => {
      await renderPopulated();
      expect(passStyle("veh-1").transform).toEqual([{ scale: 1 }]);
      expect(passStyle("veh-2").transform).toEqual([{ scale: 0.96 }]);
    });

    it("respects OS Reduced Motion by dropping the scale recede", async () => {
      jest.mocked(useReducedMotion).mockReturnValue(true);
      await renderPopulated();
      expect(passStyle("veh-2").transform).toEqual([{ scale: 1 }]);
      expect(passStyle("veh-2").opacity).toBeLessThan(1);
    });

    it("opens Add Vehicle from the trailing stub", async () => {
      await renderPopulated();
      await fireEvent.press(
        screen.getByRole("button", { name: "Add another Vehicle" })
      );
      expect(router.push).toHaveBeenCalledWith("/add-vehicle");
    });
  });

  describe("Telemetry strip & Log Fill-Up", () => {
    it("labels the strip with glossary terms", async () => {
      await renderPopulated();
      expect(screen.getByText("Total Spent")).toBeTruthy();
      // Shown shortened to fit one line; the full glossary term stays in the label.
      expect(screen.getByText("Local Benchmark")).toBeTruthy();
      expect(
        screen.getByTestId("telemetry-localBenchmarkPrice").props.accessibilityLabel
      ).toMatch(/^Local Benchmark Price: /);
      expect(screen.getByText("Cost / km")).toBeTruthy();
    });

    it("routes the NeoPOP Log Fill-Up CTA to the Fill-Up form", async () => {
      await renderPopulated();
      await fireEvent.press(screen.getByRole("button", { name: "Log Fill-Up" }));
      expect(router.push).toHaveBeenCalledWith("/add-fillup");
    });
  });

  describe("Fuel Left", () => {
    const SCOOTER: Vehicle = { ...VEHICLES[0]!, id: "veh-scooter", name: "Scooter", tankCapacity: 5 };
    const scooterFill = (fill: Partial<FillUp> & Pick<FillUp, "id">): FillUp => ({
      ...FILL_UPS[0]!,
      vehicleId: SCOOTER.id,
      ...fill,
    });

    it("words Fuel Left from the last fill, in the Vehicle's units", async () => {
      await renderOverview({
        vehicles: [SCOOTER],
        fillUps: [
          scooterFill({ id: "w1", fuelAmount: 4.2, totalCost: 432.26, fullFill: "full", odometer: 1000 }),
          scooterFill({ id: "w2", fuelAmount: 3, totalCost: 308.76, fullFill: "partial", odometer: 1150, loggedAt: "2026-01-13T10:00:00.000Z" }),
        ],
      });

      const note = await screen.findByTestId("overview-fuel-left");
      expect(within(note).getByText("After your last fill")).toBeTruthy();
      expect(
        within(note).getByText(/^3\.0–5\.0 L, good for about 90–260 km, until 1,240–1,410 on the odometer, around /)
      ).toBeTruthy();
      expect(note.props.accessibilityLabel).toMatch(/^After your last fill: 3\.0–5\.0 L, /);
    });

    it("shows no Fuel Left for a Vehicle without a Tank Capacity", async () => {
      await renderOverview({ vehicles: [VEHICLES[1]!], fillUps: FILL_UPS });
      await waitFor(() => {
        expect(screen.getByTestId("vehicle-pass-veh-2")).toBeTruthy();
      });

      expect(screen.queryByTestId("overview-fuel-left")).toBeNull();
    });
  });

  describe("Fill-Up ledger", () => {
    it("shows Fuel Variant bar, volume, Pump Unit Price, odometer and distance since the last fill", async () => {
      await renderPopulated();

      const latest = within(screen.getByTestId("fill-up-row-fill-2"));
      expect(screen.getByTestId("fill-up-row-fill-2-variant-bar")).toBeTruthy();
      expect(latest.getByText("40.0 L")).toBeTruthy();
      expect(latest.getByText("PETROL")).toBeTruthy();
      expect(latest.getByText("18,520 km • ₹100.00/L")).toBeTruthy();
      expect(latest.getByText("₹4,000")).toBeTruthy();
      // Two ₹ top-ups, neither a Full Fill: the distance, never a per-fill economy.
      expect(latest.getByText("+520 km")).toBeTruthy();
      expect(latest.queryByText(/km\/L/)).toBeNull();

      // Every row carries its date stamp; the first Fill-Up has no Interval yet.
      const first = within(screen.getByTestId("fill-up-row-fill-1"));
      expect(first.getByText("10")).toBeTruthy();
      expect(first.getByText("Jan")).toBeTruthy();
      expect(first.getByText("First Fill-Up")).toBeTruthy();
    });

    it("labels a Fill-Up the Economy Range can't fit with a quiet hint, and no pop-up", async () => {
      const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
      const scooter: Vehicle = { ...VEHICLES[0]!, id: "veh-s", name: "Jupiter", tankCapacity: 5 };
      const scooterFill = (id: string, day: number, odometer: number, fuelAmount: number, fullFill: "full" | "partial"): FillUp => ({
        ...FILL_UPS[0]!,
        id,
        vehicleId: scooter.id,
        odometer,
        fuelAmount,
        totalCost: fuelAmount * 100,
        fullFill,
        loggedAt: `2026-01-${String(day).padStart(2, "0")}T10:00:00.000Z`,
      });
      // Back at the last odometer with 3.4 L more: more added than there was room for.
      await renderOverview({
        vehicles: [scooter],
        fillUps: [
          scooterFill("s1", 1, 1000, 4.2, "full"),
          scooterFill("s2", 4, 1150, 3, "partial"),
          scooterFill("s3", 8, 1150, 3.4, "full"),
        ],
      });
      await waitFor(() => {
        expect(screen.getByTestId("fill-up-row-s3")).toBeTruthy();
      });

      expect(screen.getByTestId("fill-up-conflict-s3").props.children).toBe("The odometer looks too low");
      expect(screen.queryByTestId("fill-up-conflict-s2")).toBeNull();
      expect(
        within(screen.getByTestId("fill-up-row-s3")).getByRole("button", {
          name: /^Edit Fill-Up: .*, Conflict: The odometer looks too low$/,
        })
      ).toBeTruthy();
      expect(alertSpy).not.toHaveBeenCalled();
      alertSpy.mockRestore();
    });

    it("opens a Fill-Up for editing when its row is tapped", async () => {
      await renderPopulated();

      await fireEvent.press(
        within(screen.getByTestId("fill-up-row-fill-2")).getByRole("button", {
          name: /^Edit Fill-Up: /,
        })
      );

      expect(router.push).toHaveBeenCalledWith({
        pathname: "/edit-fillup",
        params: { fillUpId: "fill-2" },
      });
    });

    it("asks for native confirmation before deleting a Fill-Up", async () => {
      const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
      await renderPopulated();

      await fireEvent.press(
        within(screen.getByTestId("fill-up-row-fill-2")).getByRole("button", {
          name: "Delete Fill-Up",
        })
      );

      expect(alertSpy).toHaveBeenCalledTimes(1);
      expect(ledgerRowIds()).toEqual(["fill-2", "fill-1"]);
      const [title, , buttons] = alertSpy.mock.calls[0]!;
      expect(title).toBe("Delete Fill-Up?");

      const cancel = (buttons as AlertButton[]).find((b) => b.style === "cancel");
      expect(cancel).toBeTruthy();
      const destructive = (buttons as AlertButton[]).find(
        (b) => b.style === "destructive"
      );
      await act(async () => {
        await destructive!.onPress?.();
      });

      await waitFor(() => {
        expect(ledgerRowIds()).toEqual(["fill-1"]);
      });
      alertSpy.mockRestore();
    });
  });
});
