import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { Vehicle } from "@octane/core";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import GarageScreen from "../app/(tabs)/garage";
import SettingsScreen from "../app/settings";
import { createFixedLocationPort } from "../services/location-port";
import { createMemoryStorageAdapter } from "../services/storage-shared";
import { OctaneStoreProvider } from "../state/octane-store";

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { version: "0.3.0" }, nativeAppVersion: null },
}));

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

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 780 },
  insets: { top: 24, left: 0, right: 0, bottom: 16 },
};

function fakeSignedInSupabase(email: string) {
  return {
    auth: {
      getSession: jest.fn(async () => ({
        data: { session: { user: { id: "user-123", email } } },
      })),
      onAuthStateChange: jest.fn(() => ({
        data: { subscription: { unsubscribe: jest.fn() } },
      })),
    },
  };
}

async function renderWithStore(
  ui: React.ReactElement,
  { signedInAs, city = "Pune" }: { signedInAs?: string; city?: string } = {}
) {
  await render(
    <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
      <OctaneStoreProvider
        storage={createMemoryStorageAdapter({ vehicles: [VEHICLE] })}
        supabaseClient={signedInAs ? (fakeSignedInSupabase(signedInAs) as never) : null}
        supabaseConfigured={Boolean(signedInAs)}
        locationPort={createFixedLocationPort({
          location: { countryCode: "IN", regionLabel: `${city}, IN` },
        })}
      >
        {ui}
      </OctaneStoreProvider>
    </SafeAreaProvider>
  );
}

function row(testID: string) {
  return within(screen.getByTestId(testID));
}

describe("Settings", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_OS = "ios";
  });

  describe("from the Garage header", () => {
    it("opens Settings from a gear in the Garage header", async () => {
      await renderWithStore(<GarageScreen />);
      const gear = await screen.findByRole("button", { name: "Open Settings" });

      await fireEvent.press(gear);

      expect(router.push).toHaveBeenCalledWith("/settings");
    });

    it("keeps the title, summary and status pills alongside the gear", async () => {
      await renderWithStore(<GarageScreen />);
      await screen.findByRole("button", { name: "Open Settings" });

      expect(screen.getByRole("header", { name: "Garage" })).toBeTruthy();
      expect(screen.getByTestId("garage-summary")).toHaveTextContent(
        "Collector Vault • 1 Vehicle • 0 Fill-Ups"
      );
      expect(screen.getByRole("button", { name: /Open Benchmark Selector/ })).toBeTruthy();
      expect(screen.getByRole("button", { name: /Open Sync Profile/ })).toBeTruthy();
    });
  });

  describe("the sheet", () => {
    it("opens with the shared sheet header and closes back to the Garage", async () => {
      await renderWithStore(<SettingsScreen />);

      expect(screen.getByRole("header", { name: "Settings" })).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Close Settings" }));
      expect(router.back).toHaveBeenCalledTimes(1);
    });

    it("labels each section", async () => {
      await renderWithStore(<SettingsScreen />);

      for (const label of ["Benchmark City", "Sync Profile", "App"]) {
        expect(screen.getByRole("header", { name: label })).toBeTruthy();
      }
    });

    describe.each([
      { state: "signed out", signedInAs: undefined },
      { state: "signed in", signedInAs: "driver@octane.app" },
    ])("when $state", ({ signedInAs }) => {
      it("shows the current Benchmark City and opens the Benchmark Selector", async () => {
        await renderWithStore(<SettingsScreen />, { signedInAs, city: "Pune" });

        await waitFor(() => {
          expect(row("settings-benchmark-city").getByText("Pune, IN")).toBeTruthy();
        });

        await fireEvent.press(
          screen.getByRole("button", { name: /Benchmark City: Pune, IN/ })
        );
        expect(router.push).toHaveBeenCalledWith("/benchmark-selector");
      });

      it("shows the app version", async () => {
        await renderWithStore(<SettingsScreen />, { signedInAs });
        expect(row("settings-app-version").getByText("Version")).toBeTruthy();
        expect(row("settings-app-version").getByText("0.3.0")).toBeTruthy();
      });
    });

    describe("Sync Profile row", () => {
      it("shows signed-out status and opens the Sync Profile sheet", async () => {
        await renderWithStore(<SettingsScreen />);

        expect(row("settings-sync-profile").getByText("Signed out")).toBeTruthy();
        expect(
          row("settings-sync-profile").getByText("Vehicles and Fill-Ups stay on this phone")
        ).toBeTruthy();

        await fireEvent.press(
          screen.getByRole("button", { name: /Sync Profile: Signed out/ })
        );
        expect(router.push).toHaveBeenCalledWith("/sync-profile");
      });

      it("shows signed-in status with the email and opens the Sync Profile sheet", async () => {
        await renderWithStore(<SettingsScreen />, { signedInAs: "driver@octane.app" });

        await waitFor(() => {
          expect(row("settings-sync-profile").getByText("Signed in")).toBeTruthy();
        });
        expect(row("settings-sync-profile").getByText("driver@octane.app")).toBeTruthy();
        expect(row("settings-sync-profile").queryByText("Signed out")).toBeNull();

        await fireEvent.press(
          screen.getByRole("button", { name: /Sync Profile: Signed in/ })
        );
        expect(router.push).toHaveBeenCalledWith("/sync-profile");
      });
    });
  });
});
