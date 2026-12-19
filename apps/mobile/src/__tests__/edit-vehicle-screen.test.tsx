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
import { router, useLocalSearchParams } from "expo-router";
import React from "react";
import { Alert, type AlertButton } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import GarageScreen from "../app/(tabs)/garage";
import EditVehicleScreen from "../app/edit-vehicle";
import { createFixedLocationPort } from "../services/location-port";
import { createMemoryStorageAdapter } from "../services/storage-shared";
import { OctaneStoreProvider } from "../state/octane-store";
import { resolveMetallicFinish } from "../theme/metallic-finishes";

const CREATED = "2026-01-01T00:00:00.000Z";

const DAILY_CRETA: Vehicle = {
  id: "veh-1",
  name: "Daily Creta",
  makeModel: "Hyundai Creta",
  year: 2024,
  licensePlate: "KA 01 AB 1234",
  distanceUnit: "km",
  volumeUnit: "L",
  currency: "INR",
  defaultFuelVariant: "petrol_xp95",
  tankCapacity: 50,
  accentColor: "#DFC07C",
  createdAt: CREATED,
  updatedAt: CREATED,
};

const HIMALAYAN: Vehicle = {
  ...DAILY_CRETA,
  id: "veh-2",
  name: "Himalayan 450",
  makeModel: "Royal Enfield",
  licensePlate: undefined,
  tankCapacity: undefined,
};

function fill(id: string, vehicleId: string, overrides: Partial<FillUp>): FillUp {
  return {
    id,
    vehicleId,
    fuelAmount: 35,
    totalCost: 3600,
    odometer: 18000,
    fuelVariant: "petrol_normal",
    loggedAt: "2026-01-10T10:00:00.000Z",
    createdAt: "2026-01-10T10:00:00.000Z",
    updatedAt: "2026-01-10T10:00:00.000Z",
    ...overrides,
  };
}

const FILL_UPS: FillUp[] = [
  fill("fill-1", "veh-1", { localBenchmarkPrice: 102 }),
  fill("fill-2", "veh-1", {
    fuelAmount: 40,
    totalCost: 4000,
    odometer: 18520,
    loggedAt: "2026-01-20T10:00:00.000Z",
    createdAt: "2026-01-20T10:00:00.000Z",
    updatedAt: "2026-01-20T10:00:00.000Z",
  }),
  fill("fill-other", "veh-2", { odometer: 4200 }),
  fill("fill-deleted", "veh-1", { odometer: 17000, deletedAt: "2026-01-15T00:00:00.000Z" }),
];

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

async function renderEditVehicle(
  vehicleId = "veh-1",
  storage = createMemoryStorageAdapter({
    vehicles: [DAILY_CRETA, HIMALAYAN],
    fillUps: FILL_UPS,
  })
) {
  jest.mocked(useLocalSearchParams).mockReturnValue({ vehicleId });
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
        <EditVehicleScreen />
      </OctaneStoreProvider>
    </SafeAreaProvider>
  );
  return storage;
}

async function renderLoaded(vehicleId = "veh-1") {
  const storage = await renderEditVehicle(vehicleId);
  await waitFor(() => {
    expect(screen.getByTestId("add-vehicle-name")).toBeTruthy();
  });
  return storage;
}

type MemoryStorage = ReturnType<typeof createMemoryStorageAdapter>;

async function storedVehicle(storage: MemoryStorage, id = "veh-1") {
  return (await storage.loadAllVehicles()).find((v) => v.id === id)!;
}

async function storedFillUp(storage: MemoryStorage, id: string) {
  return (await storage.loadAllFillUps()).find((f) => f.id === id)!;
}

function isSelected(testID: string) {
  return screen.getByTestId(testID).props.accessibilityState?.selected === true;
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

async function save() {
  await fireEvent.press(screen.getByTestId("save-vehicle"));
}

describe("Edit Vehicle", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_OS = "ios";
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });

  it("opens with every detail the Vehicle was added with", async () => {
    await renderLoaded();

    expect(screen.getByRole("header", { name: "Edit Vehicle" })).toBeTruthy();
    expect(screen.getByTestId("add-vehicle-name").props.value).toBe("Daily Creta");
    expect(screen.getByTestId("add-vehicle-make-model").props.value).toBe("Hyundai Creta");
    expect(screen.getByTestId("add-vehicle-year").props.value).toBe("2024");
    expect(isSelected("unit-preset-metric")).toBe(true);
    expect(isSelected("currency-INR")).toBe(true);
    expect(isSelected("fuel-variant-pill-petrol_xp95")).toBe(true);
    expect(isSelected("finish-swatch-obsidian-brass")).toBe(true);
    expect(screen.getByTestId("save-vehicle")).toHaveTextContent("Save Changes");
  });

  it("previews the pass with the Vehicle's own stats", async () => {
    await renderLoaded();
    const preview = within(screen.getByTestId("add-vehicle-preview"));
    // Two ₹ top-ups into the Vehicle's 50 L tank: the overview's Economy Range.
    expect(preview.getByText("10–21")).toBeTruthy();
    expect(preview.getByText("km/L")).toBeTruthy();
    expect(preview.getByText("2 Fill-Ups")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("unit-preset-imperial"));

    // The same drive in miles and gallons.
    expect(preview.getByText("MPG")).toBeTruthy();
    expect(preview.getByText("2 Fill-Ups")).toBeTruthy();
  });

  it("saves every edited detail, marked as changed on this phone", async () => {
    const storage = await renderLoaded();

    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "  Weekend Creta ");
    await fireEvent.changeText(screen.getByTestId("add-vehicle-make-model"), "Hyundai Creta N Line");
    await fireEvent.changeText(screen.getByTestId("add-vehicle-year"), "");
    await fireEvent.press(screen.getByTestId("fuel-variant-pill-diesel_normal"));
    await fireEvent.press(screen.getByTestId("finish-swatch-crimson-satin"));
    await save();

    await waitFor(() => {
      expect(router.back).toHaveBeenCalledTimes(1);
    });
    const saved = await storedVehicle(storage);
    expect(saved).toMatchObject({
      name: "Weekend Creta",
      makeModel: "Hyundai Creta N Line",
      year: undefined,
      defaultFuelVariant: "diesel_normal",
      distanceUnit: "km",
      volumeUnit: "L",
      currency: "INR",
      // Details the form doesn't show are kept.
      licensePlate: "KA 01 AB 1234",
      tankCapacity: 50,
      createdAt: CREATED,
    });
    expect(resolveMetallicFinish(saved.accentColor).id).toBe("crimson-satin");
    expect(Date.parse(saved.updatedAt)).toBeGreaterThan(Date.parse(CREATED));
    expect(saved.localChangedAt).toBe(saved.updatedAt);
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success
    );

    // Its Fill-Ups are untouched: a Fuel Variant default only applies to new ones.
    expect(await storedFillUp(storage, "fill-1")).toEqual(FILL_UPS[0]);
    expect(await storedFillUp(storage, "fill-2")).toEqual(FILL_UPS[1]);
  });

  it("asks before converting past Fill-Ups to new units, and saves nothing if cancelled", async () => {
    const storage = await renderLoaded();

    await fireEvent.press(screen.getByTestId("unit-preset-imperial"));
    await save();

    expect(Alert.alert).toHaveBeenCalledTimes(1);
    const [title, message, buttons] = jest.mocked(Alert.alert).mock.calls[0]!;
    expect(title).toBe("Update 2 Fill-Ups?");
    expect(message).toMatch(/converted to mi and gal/);
    expect((buttons as AlertButton[]).map((b) => [b.text, b.style])).toEqual([
      ["Cancel", "cancel"],
      ["Save Changes", "destructive"],
    ]);

    await pressAlertButton("Cancel");

    expect(router.back).not.toHaveBeenCalled();
    expect(await storedVehicle(storage)).toEqual(DAILY_CRETA);
    expect(await storedFillUp(storage, "fill-1")).toEqual(FILL_UPS[0]);
  });

  it("converts past Fill-Ups with the units so their stats stay true", async () => {
    const storage = await renderLoaded();

    await fireEvent.press(screen.getByTestId("unit-preset-imperial"));
    await save();
    await pressAlertButton("Save Changes");

    await waitFor(() => {
      expect(router.back).toHaveBeenCalledTimes(1);
    });
    const saved = await storedVehicle(storage);
    expect(saved).toMatchObject({ distanceUnit: "mi", volumeUnit: "gal" });
    expect(saved.tankCapacity).toBeCloseTo(50 / 3.785411784, 9);

    const first = await storedFillUp(storage, "fill-1");
    expect(first.odometer).toBeCloseTo(18000 / 1.609344, 9);
    expect(first.fuelAmount).toBeCloseTo(35 / 3.785411784, 9);
    expect(first.localBenchmarkPrice).toBeCloseTo(102 * 3.785411784, 9);
    expect(first.totalCost).toBe(3600);
    // Rewritten Fill-Ups sync like any other change made on this phone.
    expect(first.updatedAt).toBe(saved.updatedAt);
    expect(first.localChangedAt).toBe(saved.updatedAt);
    expect((await storedFillUp(storage, "fill-2")).odometer).toBeCloseTo(18520 / 1.609344, 9);

    // Another Vehicle's Fill-Ups and deleted ones stay as they were.
    expect(await storedFillUp(storage, "fill-other")).toEqual(FILL_UPS[2]);
    expect(await storedFillUp(storage, "fill-deleted")).toEqual(FILL_UPS[3]);
  });

  it("relabels past costs in a new currency only after saying so", async () => {
    const storage = await renderLoaded();

    await fireEvent.press(screen.getByTestId("currency-USD"));
    await save();

    const [title, message] = jest.mocked(Alert.alert).mock.calls[0]!;
    expect(title).toBe("Update 2 Fill-Ups?");
    expect(message).toMatch(/show in USD/);
    expect(message).toMatch(/doesn't convert between currencies/);

    await pressAlertButton("Save Changes");

    await waitFor(() => {
      expect(router.back).toHaveBeenCalledTimes(1);
    });
    expect((await storedVehicle(storage)).currency).toBe("USD");
    expect(await storedFillUp(storage, "fill-1")).toEqual(FILL_UPS[0]);
  });

  it("changes units without asking when the Vehicle has no Fill-Ups", async () => {
    const storage = createMemoryStorageAdapter({ vehicles: [{ ...HIMALAYAN, id: "veh-3" }] });
    await renderEditVehicle("veh-3", storage);
    await waitFor(() => {
      expect(screen.getByTestId("add-vehicle-name")).toBeTruthy();
    });

    await fireEvent.press(screen.getByTestId("unit-preset-imperial"));
    await save();

    await waitFor(() => {
      expect(router.back).toHaveBeenCalledTimes(1);
    });
    expect(Alert.alert).not.toHaveBeenCalled();
    expect((await storedVehicle(storage, "veh-3")).distanceUnit).toBe("mi");
  });

  it("writes nothing when saved without changes", async () => {
    const storage = await renderLoaded();
    await save();
    await waitFor(() => {
      expect(router.back).toHaveBeenCalledTimes(1);
    });
    expect(await storedVehicle(storage)).toEqual(DAILY_CRETA);
  });

  it("keeps a legacy accent when the finish isn't changed", async () => {
    const storage = createMemoryStorageAdapter({
      vehicles: [{ ...HIMALAYAN, accentColor: "#10B981" }],
    });
    await renderEditVehicle("veh-2", storage);
    await waitFor(() => {
      expect(screen.getByTestId("add-vehicle-name")).toBeTruthy();
    });
    expect(isSelected("finish-swatch-racing-emerald")).toBe(true);

    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "Himalayan");
    await save();

    await waitFor(() => {
      expect(router.back).toHaveBeenCalledTimes(1);
    });
    expect(await storedVehicle(storage, "veh-2")).toMatchObject({
      name: "Himalayan",
      accentColor: "#10B981",
    });
  });

  it("asks for a name before saving and stays open", async () => {
    const storage = await renderLoaded();
    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "  ");
    await save();

    expect(await screen.findByText(/Give this Vehicle a name/)).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
    expect(await storedVehicle(storage)).toEqual(DAILY_CRETA);
  });

  it("surfaces a storage failure without closing", async () => {
    const storage = createMemoryStorageAdapter({ vehicles: [DAILY_CRETA] });
    storage.upsertVehicleWithFillUps = async () => {
      throw new Error("Disk full");
    };
    await renderEditVehicle("veh-1", storage);
    await waitFor(() => {
      expect(screen.getByTestId("add-vehicle-name")).toBeTruthy();
    });

    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "Renamed");
    await save();

    expect(await screen.findByTestId("add-vehicle-save-error")).toHaveTextContent("Disk full");
    expect(router.back).not.toHaveBeenCalled();
  });

  it("offers the Vehicle's own currency when it isn't a preset", async () => {
    const storage = createMemoryStorageAdapter({
      vehicles: [{ ...DAILY_CRETA, currency: "JPY" }],
    });
    await renderEditVehicle("veh-1", storage);
    await waitFor(() => {
      expect(screen.getByTestId("add-vehicle-name")).toBeTruthy();
    });
    expect(isSelected("currency-JPY")).toBe(true);
  });

  it("says so when the Vehicle is no longer in the Garage", async () => {
    await renderEditVehicle("veh-gone");
    expect(await screen.findByText(/no longer in your Garage/)).toBeTruthy();
    expect(screen.queryByTestId("save-vehicle")).toBeNull();

    await fireEvent.press(screen.getByTestId("close-edit-vehicle"));
    expect(router.back).toHaveBeenCalledTimes(1);
  });
});

describe("Edit Vehicle — Tank Capacity and gauge", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_OS = "ios";
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });

  async function saveAndClose() {
    await fireEvent.press(screen.getByTestId("save-vehicle"));
    await waitFor(() => {
      expect(router.back).toHaveBeenCalledTimes(1);
    });
  }

  async function renderGarageWith(storage: MemoryStorage) {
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
        >
          <GarageScreen />
        </OctaneStoreProvider>
      </SafeAreaProvider>
    );
    await waitFor(() => {
      expect(screen.getByTestId("vehicle-pass-veh-1")).toBeTruthy();
    });
  }

  it("changes capacity and gauge, and the values persist", async () => {
    const storage = await renderLoaded();
    expect(screen.getByTestId("add-vehicle-tank-capacity").props.value).toBe("50");
    expect(isSelected("gauge-type-none")).toBe(true);

    await fireEvent.changeText(screen.getByTestId("add-vehicle-tank-capacity"), "45");
    await fireEvent.press(screen.getByTestId("gauge-type-needle"));
    await saveAndClose();

    const saved = await storedVehicle(storage);
    expect(saved).toMatchObject({ tankCapacity: 45, gauge: { type: "needle" } });
    expect(saved.localChangedAt).toBe(saved.updatedAt);
  });

  it("opens with a saved gauge and clears the capacity when emptied", async () => {
    const storage = createMemoryStorageAdapter({
      vehicles: [{ ...DAILY_CRETA, gauge: { type: "bars", barCount: 8 } }],
    });
    await renderEditVehicle("veh-1", storage);
    await waitFor(() => {
      expect(screen.getByTestId("add-vehicle-name")).toBeTruthy();
    });
    expect(isSelected("gauge-type-bars")).toBe(true);
    expect(isSelected("bar-count-8")).toBe(true);

    await fireEvent.changeText(screen.getByTestId("add-vehicle-tank-capacity"), "");
    await fireEvent.press(screen.getByTestId("gauge-type-none"));
    await saveAndClose();

    const saved = await storedVehicle(storage);
    expect(saved.tankCapacity).toBeUndefined();
    expect(saved.gauge).toBeNull();
  });

  it("completing the details retires the Garage nudge", async () => {
    const storage = await renderLoaded("veh-2");
    await fireEvent.changeText(screen.getByTestId("add-vehicle-tank-capacity"), "15");
    await saveAndClose();

    await renderGarageWith(storage);
    expect(screen.queryByTestId("capacity-nudge")).toBeNull();
  });

  it("saving without a capacity still answers the nudge for good", async () => {
    const storage = await renderLoaded("veh-2");
    await fireEvent.press(screen.getByTestId("gauge-type-needle"));
    await saveAndClose();
    expect((await storedVehicle(storage, "veh-2")).tankCapacity).toBeUndefined();

    await renderGarageWith(storage);
    expect(screen.queryByTestId("capacity-nudge")).toBeNull();
  });
});

describe("Edit Vehicle — Dashboard Layout", () => {
  const LAYOUT_KEY = "scan:dashboard_layout:veh-1";
  const LAYOUT = JSON.stringify({
    odometer: { x: 130, y: 240, width: 150, height: 60 },
    gauge: { box: { x: 0.1, y: 0.6, width: 0.4, height: 0.15 }, lit: 1, unlit: 0.2 },
  });

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_OS = "ios";
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });

  async function editWith(vehicle: Vehicle) {
    const storage = createMemoryStorageAdapter({
      vehicles: [vehicle],
      meta: { [LAYOUT_KEY]: LAYOUT },
    });
    await renderEditVehicle("veh-1", storage);
    await waitFor(() => {
      expect(screen.getByTestId("add-vehicle-name")).toBeTruthy();
    });
    return storage;
  }

  async function saveAndClose() {
    await fireEvent.press(screen.getByTestId("save-vehicle"));
    await waitFor(() => {
      expect(router.back).toHaveBeenCalledTimes(1);
    });
  }

  it("is reset when the gauge is edited", async () => {
    const storage = await editWith({ ...DAILY_CRETA, gauge: { type: "bars", barCount: 8 } });
    await fireEvent.press(screen.getByTestId("bar-count-6"));
    await saveAndClose();

    expect((await storedVehicle(storage)).gauge).toEqual({ type: "bars", barCount: 6 });
    expect(await storage.getMetaValue(LAYOUT_KEY)).toBeFalsy();
  });

  it("is reset when the gauge is removed", async () => {
    const storage = await editWith({ ...DAILY_CRETA, gauge: { type: "needle" } });
    await fireEvent.press(screen.getByTestId("gauge-type-none"));
    await saveAndClose();

    expect(await storage.getMetaValue(LAYOUT_KEY)).toBeFalsy();
  });

  it("is kept when other details change", async () => {
    const storage = await editWith({ ...DAILY_CRETA, gauge: { type: "bars", barCount: 8 } });
    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "Weekend Creta");
    await saveAndClose();

    expect((await storedVehicle(storage)).name).toBe("Weekend Creta");
    expect(await storage.getMetaValue(LAYOUT_KEY)).toBe(LAYOUT);
  });

  it("is kept when a Vehicle with no gauge gets its first one", async () => {
    const storage = await editWith(DAILY_CRETA);
    await fireEvent.press(screen.getByTestId("gauge-type-needle"));
    await saveAndClose();

    expect((await storedVehicle(storage)).gauge).toEqual({ type: "needle" });
    expect(await storage.getMetaValue(LAYOUT_KEY)).toBe(LAYOUT);
  });
});
