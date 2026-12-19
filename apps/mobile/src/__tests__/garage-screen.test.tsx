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
import { Alert, type AlertButton } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import GarageScreen from "../app/(tabs)/garage";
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
    accentColor: "#DFC07C",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "veh-2",
    name: "Himalayan 450",
    makeModel: "Royal Enfield",
    distanceUnit: "km",
    volumeUnit: "L",
    currency: "INR",
    defaultFuelVariant: "petrol_xp95",
    // Legacy bright-dot hex from before curated finishes.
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

async function renderGarage(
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
        <GarageScreen />
      </OctaneStoreProvider>
    </SafeAreaProvider>
  );
  return storage;
}

async function renderPopulated(vehicles: Vehicle[] = VEHICLES) {
  const storage = await renderGarage({ vehicles, fillUps: FILL_UPS });
  await waitFor(() => {
    expect(screen.getByTestId("vehicle-pass-veh-1")).toBeTruthy();
  });
  return storage;
}

function pass(vehicleId: string) {
  return within(screen.getByTestId(`vault-pass-${vehicleId}`));
}

/** Presses the button with this label in the latest native Alert. */
async function pressAlertButton(text: string) {
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] as
    | AlertButton[]
    | undefined;
  const button = buttons?.find((b) => b.text === text);
  expect(button).toBeTruthy();
  await act(async () => {
    button?.onPress?.();
  });
}

describe("Garage — Collector Vault", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_OS = "ios";
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });

  it("shows every Vehicle as a metallic pass with lifetime stats", async () => {
    await renderPopulated();

    expect(pass("veh-1").getByTestId("vehicle-pass-veh-1-finish")).toHaveTextContent(
      "Obsidian Brass"
    );
    expect(pass("veh-1").getByText("10–21")).toBeTruthy();
    expect(pass("veh-1").getByText("km/L")).toBeTruthy();
    expect(pass("veh-1").getByTestId("vehicle-pass-veh-1-odometer")).toHaveTextContent(
      "18,520 km"
    );
    expect(
      pass("veh-1").getByTestId("vehicle-pass-veh-1-fill-up-count")
    ).toHaveTextContent("2 Fill-Ups");

    expect(pass("veh-2").getByText("Himalayan 450")).toBeTruthy();
    expect(
      pass("veh-2").getByTestId("vehicle-pass-veh-2-fill-up-count")
    ).toHaveTextContent("1 Fill-Up");
  });

  it("falls back from a legacy accent hex to its curated finish", async () => {
    await renderPopulated();
    expect(pass("veh-2").getByTestId("vehicle-pass-veh-2-finish")).toHaveTextContent(
      "British Racing"
    );
  });

  it("summarises the vault in the header", async () => {
    await renderPopulated();
    expect(screen.getByRole("header", { name: "Garage" })).toBeTruthy();
    expect(screen.getByTestId("garage-summary")).toHaveTextContent(/2 Vehicles/);
  });

  it("badges only the active Vehicle", async () => {
    await renderPopulated();
    expect(screen.getByTestId("vehicle-pass-veh-1-active-badge")).toBeTruthy();
    expect(screen.queryByTestId("vehicle-pass-veh-2-active-badge")).toBeNull();
  });

  it("sets a Vehicle active when its pass is tapped, with a selection haptic", async () => {
    await renderPopulated();

    await fireEvent.press(screen.getByTestId("vehicle-pass-veh-2"));

    await waitFor(() => {
      expect(screen.getByTestId("vehicle-pass-veh-2-active-badge")).toBeTruthy();
    });
    expect(screen.queryByTestId("vehicle-pass-veh-1-active-badge")).toBeNull();
    expect(
      screen.getByTestId("vehicle-pass-veh-2").props.accessibilityState
    ).toMatchObject({ selected: true });
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("does nothing when the active pass is tapped again", async () => {
    await renderPopulated();
    await fireEvent.press(screen.getByTestId("vehicle-pass-veh-1"));
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    expect(screen.getByTestId("vehicle-pass-veh-1-active-badge")).toBeTruthy();
  });

  it("archives a Vehicle only after native confirmation", async () => {
    const storage = await renderPopulated();

    await fireEvent.press(screen.getByRole("button", { name: "Archive Himalayan 450" }));

    expect(Alert.alert).toHaveBeenCalledTimes(1);
    const [title, , buttons] = jest.mocked(Alert.alert).mock.calls[0]!;
    expect(title).toBe("Archive Himalayan 450?");
    expect((buttons as AlertButton[]).map((b) => b.style)).toEqual([
      "cancel",
      "destructive",
    ]);
    expect(screen.getByTestId("vault-pass-veh-2")).toBeTruthy();

    await pressAlertButton("Archive");

    await waitFor(() => {
      expect(screen.queryByTestId("vault-pass-veh-2")).toBeNull();
    });
    const stored = await storage.loadAllVehicles();
    expect(stored.find((v) => v.id === "veh-2")?.deletedAt).toBeTruthy();
  });

  it("removes an archived Vehicle's Dashboard Layout, and keeps the others'", async () => {
    const layout = JSON.stringify({ odometer: { x: 0.13, y: 0.24, width: 0.15, height: 0.06 } });
    const storage = createMemoryStorageAdapter({
      vehicles: VEHICLES,
      meta: {
        "scan:dashboard_layout:veh-1": layout,
        "scan:dashboard_layout:veh-2": layout,
      },
    });
    await renderGarage(undefined, storage);
    await waitFor(() => {
      expect(screen.getByTestId("vault-pass-veh-2")).toBeTruthy();
    });

    await fireEvent.press(screen.getByRole("button", { name: "Archive Himalayan 450" }));
    await pressAlertButton("Archive");

    await waitFor(() => {
      expect(screen.queryByTestId("vault-pass-veh-2")).toBeNull();
    });
    await waitFor(async () => {
      expect(await storage.getMetaValue("scan:dashboard_layout:veh-2")).toBeFalsy();
    });
    expect(await storage.getMetaValue("scan:dashboard_layout:veh-1")).toBe(layout);
  });

  it("keeps the Vehicle when the archive is cancelled", async () => {
    await renderPopulated();
    await fireEvent.press(screen.getByRole("button", { name: "Archive Daily Creta" }));
    await pressAlertButton("Cancel");
    expect(screen.getByTestId("vault-pass-veh-1")).toBeTruthy();
  });

  it("moves the active badge on when the active Vehicle is archived", async () => {
    await renderPopulated();
    await fireEvent.press(screen.getByRole("button", { name: "Archive Daily Creta" }));
    await pressAlertButton("Archive");
    await waitFor(() => {
      expect(screen.getByTestId("vehicle-pass-veh-2-active-badge")).toBeTruthy();
    });
  });

  it("alerts when an archive cannot be saved", async () => {
    const storage = createMemoryStorageAdapter({ vehicles: VEHICLES, fillUps: FILL_UPS });
    storage.upsertVehicle = async () => {
      throw new Error("Disk full");
    };
    await renderGarage(undefined, storage);
    await waitFor(() => {
      expect(screen.getByTestId("vault-pass-veh-2")).toBeTruthy();
    });

    await fireEvent.press(screen.getByRole("button", { name: "Archive Himalayan 450" }));
    await pressAlertButton("Archive");

    await waitFor(() => {
      expect(Alert.alert).toHaveBeenLastCalledWith("Couldn't archive Vehicle", "Disk full");
    });
    expect(screen.getByTestId("vault-pass-veh-2")).toBeTruthy();
  });

  it("gives every archive control a 44pt touch target", async () => {
    await renderPopulated();
    const archive = screen.getByRole("button", { name: "Archive Daily Creta" });
    expect(archive.props.style).toMatchObject({ width: 44, height: 44 });
  });

  it("opens a Vehicle's details for editing from its pass", async () => {
    await renderPopulated();

    await fireEvent.press(screen.getByRole("button", { name: "Edit Himalayan 450" }));

    expect(router.push).toHaveBeenCalledWith({
      pathname: "/edit-vehicle",
      params: { vehicleId: "veh-2" },
    });
    // Editing doesn't change which Vehicle is active.
    expect(screen.getByTestId("vehicle-pass-veh-1-active-badge")).toBeTruthy();
  });

  it("gives every edit control a 44pt touch target", async () => {
    await renderPopulated();
    const edit = screen.getByRole("button", { name: "Edit Daily Creta" });
    expect(edit.props.style).toMatchObject({ width: 44, height: 44 });
  });

  it("opens Add Vehicle from the vault", async () => {
    await renderPopulated();
    await fireEvent.press(screen.getByTestId("garage-add-vehicle"));
    expect(router.push).toHaveBeenCalledWith("/add-vehicle");
  });

  describe("empty vault", () => {
    it("renders an atmospheric prompt with a NeoPOP Add Vehicle CTA", async () => {
      await renderGarage();
      await waitFor(() => {
        expect(screen.getByTestId("garage-empty-vault")).toBeTruthy();
      });
      expect(screen.queryByTestId(/^vault-pass-/)).toBeNull();
      expect(screen.getByTestId("garage-add-vehicle-face")).toBeTruthy();

      await fireEvent.press(screen.getByTestId("garage-add-vehicle"));
      expect(router.push).toHaveBeenCalledWith("/add-vehicle");
    });
  });
});

describe("Garage — Tank Capacity nudge", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_OS = "ios";
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });

  function nudge() {
    return within(screen.getByTestId("capacity-nudge"));
  }

  /** Every Vehicle as saved before Octane asked for a Tank Capacity. */
  const UNCAPPED = VEHICLES.map(({ tankCapacity: _capacity, ...v }) => v);

  it("asks a Vehicle saved before Octane asked for its capacity and gauge", async () => {
    await renderPopulated(UNCAPPED);
    expect(nudge().getByText(/Daily Creta/)).toBeTruthy();
    expect(nudge().getByText(/Tank Capacity and fuel gauge/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId("capacity-nudge-add"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/edit-vehicle",
      params: { vehicleId: "veh-1" },
    });
  });

  it("asks only for the Tank Capacity once the Vehicle has a gauge", async () => {
    // Named on a Dashboard Photo, which answers only the nudge's gauge question.
    await renderPopulated(
      UNCAPPED.map((v) => (v.id === "veh-1" ? { ...v, gauge: { type: "needle" } } : v))
    );
    expect(nudge().getByText(/Daily Creta/)).toBeTruthy();
    expect(nudge().getByText(/Tank Capacity/)).toBeTruthy();
    expect(nudge().queryByText(/gauge/i)).toBeNull();
  });

  it("never returns for a Vehicle once dismissed", async () => {
    const storage = await renderPopulated(UNCAPPED);
    await fireEvent.press(screen.getByTestId("capacity-nudge-dismiss"));
    // The next Vehicle without a capacity gets its own one-time nudge.
    expect(nudge().getByText(/Himalayan 450/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("capacity-nudge-dismiss"));
    expect(screen.queryByTestId("capacity-nudge")).toBeNull();

    await screen.unmount();
    await renderGarage(undefined, storage);
    await waitFor(() => {
      expect(screen.getByTestId("vehicle-pass-veh-1")).toBeTruthy();
    });
    expect(screen.queryByTestId("capacity-nudge")).toBeNull();
  });

  it("doesn't nudge Vehicles that have a capacity", async () => {
    await renderGarage({
      vehicles: VEHICLES.map((v) => ({ ...v, tankCapacity: 40 })),
      fillUps: FILL_UPS,
    });
    await waitFor(() => {
      expect(screen.getByTestId("vehicle-pass-veh-1")).toBeTruthy();
    });
    expect(screen.queryByTestId("capacity-nudge")).toBeNull();
  });
});
