import {
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import type { FillUp, Vehicle } from "@octane/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React from "react";
import { StyleSheet } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";
import SyncProfileScreen from "../app/sync-profile";
import {
  FloatingTabDock,
  type FloatingTabBarProps,
} from "../components/floating-tab-dock";
import { NeoPopButton } from "../components/neo-pop-button";
import { TopStatusPills } from "../components/top-status-pills";
import { createFixedLocationPort } from "../services/location-port";
import { createMemoryStorageAdapter } from "../services/storage-shared";
import {
  OctaneStoreProvider,
  type SyncAccountState,
} from "../state/octane-store";

const SAMPLE_VEHICLES: Vehicle[] = [
  {
    id: "veh-1",
    name: "Daily Creta",
    makeModel: "Hyundai Creta",
    year: 2024,
    distanceUnit: "km",
    volumeUnit: "L",
    currency: "INR",
    defaultFuelVariant: "petrol_normal",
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

const SAMPLE_FILLUPS: FillUp[] = [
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
    fuelAmount: 36,
    totalCost: 3700,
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

function getFaceStyle(testId = "neo-pop-face") {
  return StyleSheet.flatten(screen.getByTestId(testId).props.style);
}

function createMockTabProps(activeIndex = 0) {
  const routes = [
    { key: "index-1", name: "index", params: undefined },
    { key: "analytics-1", name: "analytics", params: undefined },
    { key: "garage-1", name: "garage", params: undefined },
  ];
  const navigateToTab = jest.fn<FloatingTabBarProps["navigateToTab"]>();
  const emit = jest.fn((_event: { type: string; target?: string }) => ({
    defaultPrevented: false,
  }));
  const props: FloatingTabBarProps = {
    state: { index: activeIndex, routes },
    descriptors: {} as FloatingTabBarProps["descriptors"],
    emitter: { emit } as unknown as FloatingTabBarProps["emitter"],
    navigateToTab,
    insets: { top: 0, right: 0, bottom: 20, left: 0 },
  };
  return { props, navigateToTab, emit };
}

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

describe("Obsidian Foundation UI & Navigation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_OS = "ios";
    jest.mocked(useReducedMotion).mockReturnValue(false);
  });

  describe("NeoPopButton", () => {
    it("enforces >=44x44pt touch target, triggers causal haptics, and calls onPress", async () => {
      const onPress = jest.fn();
      await render(<NeoPopButton label="Log Fill-Up" onPress={onPress} compact />);

      const button = screen.getByRole("button", { name: "Log Fill-Up" });
      const faceStyle = getFaceStyle();
      expect(faceStyle.minHeight).toBeGreaterThanOrEqual(44);
      expect(faceStyle.minWidth).toBeGreaterThanOrEqual(44);

      await fireEvent(button, "pressIn");
      expect(Haptics.impactAsync).toHaveBeenCalledWith(
        Haptics.ImpactFeedbackStyle.Light
      );

      await fireEvent.press(button);
      expect(Haptics.impactAsync).toHaveBeenCalledWith(
        Haptics.ImpactFeedbackStyle.Medium
      );
      expect(onPress).toHaveBeenCalledTimes(1);
    });

    it("depresses physically on press when motion is allowed", async () => {
      await render(<NeoPopButton label="Continue" onPress={jest.fn()} />);

      await fireEvent(screen.getByRole("button", { name: "Continue" }), "pressIn");

      expect(getFaceStyle().transform).toEqual([
        { translateX: 4 },
        { translateY: 4 },
      ]);
    });

    it("drops physical translation when OS Reduced Motion is enabled", async () => {
      jest.mocked(useReducedMotion).mockReturnValue(true);
      const onPress = jest.fn();
      await render(<NeoPopButton label="Continue" onPress={onPress} />);

      const button = screen.getByRole("button", { name: "Continue" });
      await fireEvent(button, "pressIn");

      const faceStyle = getFaceStyle();
      expect(faceStyle.transform).toEqual([
        { translateX: 0 },
        { translateY: 0 },
      ]);
      // Press feedback degrades to an opacity change instead of translation.
      expect(faceStyle.opacity).toBeLessThan(1);

      await fireEvent.press(button);
      expect(onPress).toHaveBeenCalledTimes(1);
    });
  });

  describe("FloatingTabDock", () => {
    it("renders the 3 streamlined tabs and tactile + Log Fill-Up trigger", async () => {
      const { props, navigateToTab, emit } = createMockTabProps(0);
      await render(<FloatingTabDock {...props} />);

      expect(screen.getAllByRole("tab")).toHaveLength(3);
      expect(screen.getByRole("tab", { name: "Overview" })).toBeTruthy();
      expect(screen.getByRole("tab", { name: "Insights" })).toBeTruthy();
      expect(screen.getByRole("tab", { name: "Garage" })).toBeTruthy();
      expect(screen.queryByText("Cloud")).toBeNull();
      expect(screen.queryByText("Sync")).toBeNull();

      await fireEvent.press(screen.getByRole("tab", { name: "Insights" }));
      expect(emit).toHaveBeenCalledWith(
        expect.objectContaining({ type: "tabPress", target: "analytics-1" })
      );
      expect(navigateToTab).toHaveBeenCalledWith("analytics-1");

      await fireEvent.press(screen.getByRole("tab", { name: "Garage" }));
      expect(navigateToTab).toHaveBeenCalledWith("garage-1");

      await fireEvent.press(screen.getByRole("button", { name: "Log Fill-Up" }));
      expect(router.push).toHaveBeenCalledWith("/add-fillup");
    });

    it("does not re-navigate when pressing the focused tab", async () => {
      const { props, navigateToTab } = createMockTabProps(1);
      await render(<FloatingTabDock {...props} />);

      await fireEvent.press(screen.getByRole("tab", { name: "Insights" }));
      expect(navigateToTab).not.toHaveBeenCalled();
    });
  });

  describe("TopStatusPills & SyncProfileScreen", () => {
    it("opens the Sync Profile sheet from the top-right status pill", async () => {
      const syncState: SyncAccountState = {
        isConfigured: false,
        userId: null,
        userEmail: null,
        lastSyncedAt: null,
        isSyncing: false,
        error: null,
        notice: null,
      };
      await render(
        <TopStatusPills locationLabel="Bengaluru, IN" syncState={syncState} />
      );

      expect(screen.getByText("Local")).toBeTruthy();
      expect(screen.getByText("Bengaluru")).toBeTruthy();

      await fireEvent.press(
        screen.getByRole("button", { name: /Open Sync Profile/i })
      );
      expect(router.push).toHaveBeenCalledWith("/sync-profile");

      await fireEvent.press(
        screen.getByRole("button", { name: /Open Benchmark Selector/i })
      );
      expect(router.push).toHaveBeenCalledWith("/benchmark-selector");
    });

    it("preserves ADR 0001 local-first status when signed out", async () => {
      const storage = createMemoryStorageAdapter({
        vehicles: SAMPLE_VEHICLES,
        fillUps: SAMPLE_FILLUPS,
      });

      await render(
        <OctaneStoreProvider
          storage={storage}
          supabaseClient={null}
          supabaseConfigured={false}
          locationPort={createFixedLocationPort({
            location: { countryCode: "IN", regionLabel: "Bengaluru, IN" },
          })}
        >
          <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
            <SyncProfileScreen />
          </SafeAreaProvider>
        </OctaneStoreProvider>
      );

      await waitFor(() => {
        expect(screen.getByText("2 Vehicles • 3 Fill-Ups")).toBeTruthy();
      });

      expect(screen.getByText("Sync Profile")).toBeTruthy();
      expect(
        screen.getByText(
          "All Octane features work 100% locally without signing in."
        )
      ).toBeTruthy();
      expect(screen.getByText("Local Mode Active")).toBeTruthy();
    });

    it("displays linked email, last sync timestamp, and Sync Now controls when signed in", async () => {
      const storage = createMemoryStorageAdapter({
        vehicles: SAMPLE_VEHICLES,
        fillUps: SAMPLE_FILLUPS,
        meta: { "last_synced_at:user-123": "2026-02-01T12:00:00.000Z" },
      });

      const fakeSupabase = {
        auth: {
          getSession: jest.fn(async () => ({
            data: {
              session: {
                user: { id: "user-123", email: "driver@octane.app" },
              },
            },
          })),
          onAuthStateChange: jest.fn(() => ({
            data: { subscription: { unsubscribe: jest.fn() } },
          })),
          signOut: jest.fn(async () => ({ error: null })),
        },
      };

      const syncRunner = jest.fn(async () => ({
        pushedVehicles: 2,
        pushedFillUps: 3,
        pulledVehicles: 0,
        pulledFillUps: 0,
        syncedAt: "2026-02-02T14:30:00.000Z",
        eraseApplied: false,
        erasePoint: null,
      }));

      await render(
        <OctaneStoreProvider
          storage={storage}
          supabaseClient={fakeSupabase as never}
          supabaseConfigured={true}
          syncRunner={syncRunner}
          locationPort={createFixedLocationPort({
            location: { countryCode: "IN", regionLabel: "Bengaluru, IN" },
          })}
        >
          <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
            <SyncProfileScreen />
          </SafeAreaProvider>
        </OctaneStoreProvider>
      );

      await waitFor(() => {
        expect(screen.getByText("Cloud Sync Connected")).toBeTruthy();
      });

      expect(screen.getByText("driver@octane.app")).toBeTruthy();
      expect(screen.getByText(/^Last synced: /).props.children).not.toContain(
        "Not synced yet"
      );

      await fireEvent.press(screen.getByRole("button", { name: "Sync Now" }));

      await waitFor(() => {
        expect(syncRunner).toHaveBeenCalledTimes(1);
      });
    });
  });
});
