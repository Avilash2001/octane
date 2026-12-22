import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { Vehicle } from "@octane/core";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { DeviceEventEmitter, Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AddFillUpScreen from "../app/add-fillup";
import AddVehicleScreen from "../app/add-vehicle";
import SyncProfileScreen from "../app/sync-profile";
import { createFixedLocationPort } from "../services/location-port";
import { createMemoryStorageAdapter } from "../services/storage-shared";
import { OctaneStoreProvider } from "../state/octane-store";

const VEHICLE: Vehicle = {
  id: "veh-1",
  name: "Daily Creta",
  makeModel: "Hyundai Creta",
  distanceUnit: "km",
  volumeUnit: "L",
  currency: "INR",
  defaultFuelVariant: "petrol_normal",
  accentColor: "#DFC07C",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const SCREEN_HEIGHT = 844;
const STATUS_BAR = 47;
const KEYBOARD_TOP = 500;

/** The sheet, laid out as on Android: under the status bar, down to the screen's bottom. */
async function openSheet(ui: React.ReactElement, childTestID: string) {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: SCREEN_HEIGHT },
        insets: { top: STATUS_BAR, left: 0, right: 0, bottom: 34 },
      }}
    >
      <OctaneStoreProvider
        storage={createMemoryStorageAdapter({ vehicles: [VEHICLE] })}
        supabaseClient={null}
        supabaseConfigured={false}
        locationPort={createFixedLocationPort({ status: "granted" })}
      >
        {ui}
      </OctaneStoreProvider>
    </SafeAreaProvider>
  );
  const content = (await screen.findByTestId(childTestID)).parent!;
  // Android lays a sheet out at the whole screen's height first, then at its own.
  // `y` is within the sheet, so it leaves out the status bar above it.
  for (const height of [SCREEN_HEIGHT, SCREEN_HEIGHT - STATUS_BAR]) {
    await fireEvent(content, "layout", {
      persist: () => {},
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
    });
  }
  return content;
}

describe("A sheet with fields on Android", () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, "OS", "android");
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    ["Log Fill-Up", <AddFillUpScreen key="fill-up" />, "fill-up-footer"],
    ["Add Vehicle", <AddVehicleScreen key="vehicle" />, "add-vehicle-footer"],
    ["Sync Profile", <SyncProfileScreen key="sync" />, "sync-profile-scroll"],
  ])("ends where the keyboard starts: %s", async (_name, ui, childTestID) => {
    const content = await openSheet(ui, childTestID);

    await act(async () => {
      DeviceEventEmitter.emit("keyboardDidShow", {
        duration: 0,
        easing: "keyboard",
        endCoordinates: {
          screenX: 0,
          screenY: KEYBOARD_TOP,
          width: 390,
          height: SCREEN_HEIGHT - KEYBOARD_TOP,
        },
      });
    });

    // At once: a second resize would leave the focused field hidden.
    expect(content).toHaveStyle({ paddingBottom: SCREEN_HEIGHT - KEYBOARD_TOP });
  });
});
