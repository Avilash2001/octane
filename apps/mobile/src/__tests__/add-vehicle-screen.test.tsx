import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { Vehicle } from "@octane/core";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React from "react";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import GarageScreen from "../app/(tabs)/garage";
import AddVehicleScreen from "../app/add-vehicle";
import { createFixedLocationPort } from "../services/location-port";
import { createMemoryStorageAdapter } from "../services/storage-shared";
import { OctaneStoreProvider } from "../state/octane-store";
import { METALLIC_FINISHES, resolveMetallicFinish } from "../theme/metallic-finishes";

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

async function renderAddVehicle(
  storage = createMemoryStorageAdapter(),
  options: { failSave?: boolean } = {}
) {
  if (options.failSave) {
    storage.upsertVehicle = async () => {
      throw new Error("Disk full");
    };
  }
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
        <AddVehicleScreen />
      </OctaneStoreProvider>
    </SafeAreaProvider>
  );
  await waitFor(() => {
    expect(screen.getByTestId("add-vehicle-name")).toBeTruthy();
  });
  return storage;
}

function swatch(finishId: string) {
  return screen.getByTestId(`finish-swatch-${finishId}`);
}

async function savedVehicles(storage: ReturnType<typeof createMemoryStorageAdapter>) {
  return (await storage.loadAllVehicles()).filter((v: Vehicle) => !v.deletedAt);
}

describe("Add Vehicle — metallic finish flow", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_OS = "ios";
  });

  it("offers the 5 curated metallic finishes, Obsidian Brass first and selected", async () => {
    await renderAddVehicle();

    for (const finish of METALLIC_FINISHES) {
      expect(screen.getByRole("button", { name: finish.label })).toBeTruthy();
    }
    expect(swatch("obsidian-brass").props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(screen.getByTestId("finish-selected-label")).toHaveTextContent(
      "Obsidian Brass"
    );
  });

  it("gives live feedback when a finish is chosen", async () => {
    await renderAddVehicle();

    await fireEvent.press(swatch("cobalt-carbon"));

    expect(swatch("cobalt-carbon").props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(swatch("obsidian-brass").props.accessibilityState).toMatchObject({
      selected: false,
    });
    expect(screen.getByTestId("finish-selected-label")).toHaveTextContent(
      "Cobalt Carbon"
    );
    expect(
      within(screen.getByTestId("add-vehicle-preview")).getByText("Cobalt Carbon")
    ).toBeTruthy();
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it("previews the pass with the typed name and preset units", async () => {
    await renderAddVehicle();
    const preview = () => within(screen.getByTestId("add-vehicle-preview"));
    expect(preview().getByText("Your Vehicle")).toBeTruthy();
    expect(preview().getByText("km/L")).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "Weekend Mustang");
    await fireEvent.press(screen.getByTestId("unit-preset-imperial"));

    expect(preview().getByText("Weekend Mustang")).toBeTruthy();
    expect(preview().getByText("MPG")).toBeTruthy();
  });

  it("saves the Vehicle with its chosen finish, presets and Fuel Variant", async () => {
    const storage = await renderAddVehicle();

    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "  Weekend Mustang ");
    await fireEvent.changeText(screen.getByTestId("add-vehicle-make-model"), "Ford Mustang");
    await fireEvent.changeText(screen.getByTestId("add-vehicle-year"), "2021");
    await fireEvent.press(screen.getByTestId("unit-preset-imperial"));
    await fireEvent.press(screen.getByTestId("currency-USD"));
    await fireEvent.press(screen.getByTestId("fuel-variant-pill-petrol_xp100"));
    await fireEvent.press(swatch("crimson-satin"));
    await fireEvent.press(screen.getByTestId("save-vehicle"));

    await waitFor(() => {
      expect(router.back).toHaveBeenCalledTimes(1);
    });
    const [saved] = await savedVehicles(storage);
    expect(saved).toMatchObject({
      name: "Weekend Mustang",
      makeModel: "Ford Mustang",
      year: 2021,
      distanceUnit: "mi",
      volumeUnit: "gal",
      currency: "USD",
      defaultFuelVariant: "petrol_xp100",
    });
    expect(resolveMetallicFinish(saved!.accentColor).id).toBe("crimson-satin");
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success
    );
  });

  it("defaults to metric, INR, Petrol and Obsidian Brass", async () => {
    const storage = await renderAddVehicle();
    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "Daily Creta");
    await fireEvent.press(screen.getByTestId("save-vehicle"));

    await waitFor(() => {
      expect(router.back).toHaveBeenCalled();
    });
    const [saved] = await savedVehicles(storage);
    expect(saved).toMatchObject({
      distanceUnit: "km",
      volumeUnit: "L",
      currency: "INR",
      defaultFuelVariant: "petrol_normal",
    });
    expect(resolveMetallicFinish(saved!.accentColor).id).toBe("obsidian-brass");
  });

  it("asks for a name before saving and stays open", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    const storage = await renderAddVehicle();
    expect(screen.queryByTestId("add-vehicle-name-error")).toBeNull();

    await fireEvent.press(screen.getByTestId("save-vehicle"));

    expect(screen.getByTestId("add-vehicle-name-error")).toHaveTextContent(/name/i);
    // VoiceOver has no live regions, so the error is announced explicitly.
    expect(announce).toHaveBeenCalledWith(expect.stringMatching(/name/i));
    expect(router.back).not.toHaveBeenCalled();
    expect(await savedVehicles(storage)).toHaveLength(0);
  });

  it("rejects an implausible model year", async () => {
    await renderAddVehicle();
    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "Daily Creta");
    await fireEvent.changeText(screen.getByTestId("add-vehicle-year"), "1850");
    await fireEvent.press(screen.getByTestId("save-vehicle"));

    expect(screen.getByTestId("add-vehicle-year-error")).toHaveTextContent(/year/i);
    expect(router.back).not.toHaveBeenCalled();
  });

  it("surfaces a storage failure without closing", async () => {
    await renderAddVehicle(createMemoryStorageAdapter(), { failSave: true });
    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "Daily Creta");
    await fireEvent.press(screen.getByTestId("save-vehicle"));

    await waitFor(() => {
      expect(screen.getByTestId("add-vehicle-save-error")).toHaveTextContent("Disk full");
    });
    expect(router.back).not.toHaveBeenCalled();
  });

  it("uses GLOSSARY terms for its sections", async () => {
    await renderAddVehicle();
    expect(screen.getByText("Default Fuel Variant")).toBeTruthy();
    expect(screen.getByText("Metallic Finish")).toBeTruthy();
    expect(screen.queryByText(/fuel grade/i)).toBeNull();
  });

  it("keeps the inputs reachable above the keyboard", async () => {
    await renderAddVehicle();

    const scroll = screen.getByTestId("add-vehicle-scroll");
    expect(scroll.props.keyboardShouldPersistTaps).toBe("handled");
    // The save CTA sits outside the scroll view, so it rides above the keyboard.
    expect(within(scroll).queryByTestId("save-vehicle")).toBeNull();

    const name = screen.getByTestId("add-vehicle-name");
    expect(name.props.returnKeyType).toBe("next");
    expect(name.props.keyboardAppearance).toBe("dark");
    const year = screen.getByTestId("add-vehicle-year");
    expect(year.props.keyboardType).toBe("number-pad");
    expect(year.props.maxLength).toBe(4);
  });

  it("gives swatches and pills at least a 44pt touch target", async () => {
    await renderAddVehicle();
    for (const finish of METALLIC_FINISHES) {
      const style = StyleSheet.flatten(swatch(finish.id).props.style);
      expect(style.width).toBeGreaterThanOrEqual(44);
      expect(style.height).toBeGreaterThanOrEqual(44);
    }
    const pill = StyleSheet.flatten(screen.getByTestId("currency-INR").props.style);
    expect(pill.minHeight).toBeGreaterThanOrEqual(44);
  });
});

function isSelected(testID: string) {
  return screen.getByTestId(testID).props.accessibilityState?.selected === true;
}

async function saveAndClose() {
  await fireEvent.press(screen.getByTestId("save-vehicle"));
  await waitFor(() => {
    expect(router.back).toHaveBeenCalledTimes(1);
  });
}

describe("Add Vehicle — Tank Capacity, gauge and Model Profiles", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_OS = "ios";
  });

  it("autocompletes the make and model and prefills the Jupiter's capacity and gauge", async () => {
    const storage = await renderAddVehicle();
    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "Daily Jupiter");
    expect(screen.queryByTestId("model-suggestions")).toBeNull();

    await fireEvent.changeText(screen.getByTestId("add-vehicle-make-model"), "jupiter 1");
    await fireEvent.press(screen.getByRole("button", { name: "TVS Jupiter 125" }));

    expect(screen.getByTestId("add-vehicle-make-model").props.value).toBe("TVS Jupiter 125");
    expect(screen.queryByTestId("model-suggestions")).toBeNull();
    expect(screen.getByTestId("add-vehicle-tank-capacity").props.value).toBe("5.1");
    expect(isSelected("gauge-type-bars")).toBe(true);
    expect(isSelected("bar-count-5")).toBe(true);

    await saveAndClose();
    const [saved] = await savedVehicles(storage);
    expect(saved).toMatchObject({
      makeModel: "TVS Jupiter 125",
      tankCapacity: 5.1,
      gauge: { type: "bars", barCount: 5 },
    });
  });

  it("lets the rider change what the Model Profile prefilled", async () => {
    const storage = await renderAddVehicle();
    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "Daily Jupiter");
    await fireEvent.changeText(screen.getByTestId("add-vehicle-make-model"), "TVS Jup");
    await fireEvent.press(screen.getByRole("button", { name: "TVS Jupiter 125" }));
    await fireEvent.changeText(screen.getByTestId("add-vehicle-tank-capacity"), "5.3");
    await fireEvent.press(screen.getByTestId("bar-count-6"));

    await saveAndClose();
    const [saved] = await savedVehicles(storage);
    expect(saved).toMatchObject({ tankCapacity: 5.3, gauge: { type: "bars", barCount: 6 } });
  });

  it("saves free-text make and model with nothing prefilled", async () => {
    const storage = await renderAddVehicle();
    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "Electric");
    await fireEvent.changeText(screen.getByTestId("add-vehicle-make-model"), "Ola S1 Pro");
    expect(screen.queryByTestId("model-suggestions")).toBeNull();
    expect(screen.getByTestId("add-vehicle-tank-capacity").props.value).toBe("");
    expect(isSelected("gauge-type-none")).toBe(true);

    await saveAndClose();
    const [saved] = await savedVehicles(storage);
    expect(saved?.makeModel).toBe("Ola S1 Pro");
    expect(saved?.tankCapacity).toBeUndefined();
    expect(saved?.gauge).toBeNull();
  });

  it("asks for capacity in gallons for an imperial Vehicle", async () => {
    const storage = await renderAddVehicle();
    expect(screen.getByText("Tank Capacity (L)")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("unit-preset-imperial"));
    expect(screen.getByText("Tank Capacity (gal)")).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "Weekend Swift");
    await fireEvent.changeText(screen.getByTestId("add-vehicle-make-model"), "swift");
    await fireEvent.press(screen.getByRole("button", { name: "Maruti Suzuki Swift" }));
    expect(screen.getByTestId("add-vehicle-tank-capacity").props.value).toBe("9.774");
    expect(isSelected("gauge-type-needle")).toBe(true);
    expect(screen.queryByTestId("bar-count-5")).toBeNull();

    await saveAndClose();
    const [saved] = await savedVehicles(storage);
    expect(saved).toMatchObject({ volumeUnit: "gal", tankCapacity: 9.774, gauge: { type: "needle" } });
  });

  it("sets a bar gauge by hand", async () => {
    const storage = await renderAddVehicle();
    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "Daily Creta");
    await fireEvent.changeText(screen.getByTestId("add-vehicle-tank-capacity"), "50");
    await fireEvent.press(screen.getByTestId("gauge-type-bars"));
    await fireEvent.press(screen.getByTestId("bar-count-8"));

    await saveAndClose();
    const [saved] = await savedVehicles(storage);
    expect(saved).toMatchObject({ tankCapacity: 50, gauge: { type: "bars", barCount: 8 } });
  });

  it("flags an unreadable capacity", async () => {
    await renderAddVehicle();
    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "Daily Creta");
    await fireEvent.changeText(screen.getByTestId("add-vehicle-tank-capacity"), "0");
    await fireEvent.press(screen.getByTestId("save-vehicle"));

    expect(screen.getByTestId("add-vehicle-tank-capacity-error")).toHaveTextContent(/blank/i);
    expect(router.back).not.toHaveBeenCalled();
  });

  it("never blocks saving on a bar gauge without a count: it saves no gauge", async () => {
    const storage = await renderAddVehicle();
    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "Daily Creta");
    await fireEvent.press(screen.getByTestId("gauge-type-bars"));
    expect(screen.getByTestId("bar-count-hint")).toHaveTextContent(/bars/i);

    await saveAndClose();
    const [saved] = await savedVehicles(storage);
    expect(saved?.gauge).toBeNull();
  });

  it("prefills from a model typed out in full once it is picked", async () => {
    const storage = await renderAddVehicle();
    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "Daily Jupiter");
    await fireEvent.changeText(screen.getByTestId("add-vehicle-make-model"), "TVS Jupiter 125");
    await fireEvent.press(screen.getByRole("button", { name: "TVS Jupiter 125" }));

    await saveAndClose();
    const [saved] = await savedVehicles(storage);
    expect(saved).toMatchObject({ tankCapacity: 5.1, gauge: { type: "bars", barCount: 5 } });
  });

  it("never nudges a Vehicle added here for its capacity later", async () => {
    const storage = await renderAddVehicle();
    await fireEvent.changeText(screen.getByTestId("add-vehicle-name"), "Daily Creta");
    await saveAndClose();
    const [saved] = await savedVehicles(storage);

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
      expect(screen.getByTestId(`vehicle-pass-${saved!.id}`)).toBeTruthy();
    });
    expect(screen.queryByTestId("capacity-nudge")).toBeNull();
  });
});
