import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { Vehicle } from "@octane/core";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import * as SplashScreen from "expo-splash-screen";
import React from "react";
import { StyleSheet } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";
import OverviewScreen from "../app/(tabs)/index";
import {
  LAUNCH_HANDOFF_MS,
  LaunchHandoff,
  resetLaunchHandoffForTesting,
  SPLASH_MAX_HOLD_MS,
} from "../components/launch-handoff";
import {
  createMemoryStorageAdapter,
  type OctaneStorageAdapter,
} from "../services/storage-shared";
import { createFixedLocationPort } from "../services/location-port";
import { OctaneStoreProvider } from "../state/octane-store";

const VEHICLE: Vehicle = {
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
};

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

/** Memory storage whose first load waits until the test lets it through. */
function gatedStorage(): {
  storage: OctaneStorageAdapter;
  finishHydrating: () => Promise<void>;
} {
  const inner = createMemoryStorageAdapter({ vehicles: [VEHICLE] });
  let open: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    open = resolve;
  });
  return {
    storage: {
      ...inner,
      loadAllVehicles: async () => {
        await gate;
        return inner.loadAllVehicles();
      },
    },
    finishHydrating: async () => {
      await act(async () => {
        open();
      });
    },
  };
}

async function launch(storage: OctaneStorageAdapter) {
  return render(
    <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
      <OctaneStoreProvider
        storage={storage}
        supabaseClient={null}
        supabaseConfigured={false}
        // Permission granted: the Location Primer stays out of the handoff.
        locationPort={createFixedLocationPort({ status: "granted" })}
      >
        <OverviewScreen />
        <LaunchHandoff />
      </OctaneStoreProvider>
    </SafeAreaProvider>
  );
}

// The cover is hidden from screen readers, so queries must opt in to see it.
const HIDDEN = { includeHiddenElements: true } as const;

function handoffCover() {
  return screen.queryByTestId("launch-handoff", HIDDEN);
}

function markStyle() {
  return StyleSheet.flatten(
    screen.getByTestId("launch-handoff-mark", HIDDEN).props.style
  );
}

/** Anything Overview itself draws while hydrating (the old logo + spinner). */
function overviewLoadingChrome() {
  return JSON.stringify(screen.toJSON()).match(/ActivityIndicator|RNSVG/g) ?? [];
}

/** The copy of the native splash finishes drawing its mark. */
async function markDraws() {
  await fireEvent(screen.getByTestId("launch-handoff-image", HIDDEN), "load");
}

function firstScreenIsShown() {
  return screen.queryByTestId("vehicle-pass-veh-1") !== null;
}

describe("Launch splash handoff", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetLaunchHandoffForTesting();
    jest.mocked(useReducedMotion).mockReturnValue(false);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("keeps the native splash up until the store has hydrated", async () => {
    const { storage, finishHydrating } = gatedStorage();
    await launch(storage);
    await markDraws();

    expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
    expect(firstScreenIsShown()).toBe(false);

    await finishHydrating();

    await waitFor(() => {
      expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
    });
    expect(firstScreenIsShown()).toBe(true);
  });

  it("keeps the native splash up until its copy underneath has drawn", async () => {
    const { storage, finishHydrating } = gatedStorage();
    await launch(storage);
    await finishHydrating();

    expect(SplashScreen.hideAsync).not.toHaveBeenCalled();

    await markDraws();

    await waitFor(() => {
      expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
    });
  });

  it("hands off with one fade/scale of the mark lasting at most 400 ms", async () => {
    jest.useFakeTimers();
    const { storage, finishHydrating } = gatedStorage();
    await launch(storage);
    await markDraws();

    // Before hydration the cover is the static mark, as on the native splash.
    const before = markStyle();
    expect(before.opacity).toBe(1);
    expect(before.transform).toEqual([{ scale: 1 }]);

    await finishHydrating();
    await waitFor(() => {
      expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
    });

    // The mark animates towards faded-out and scaled-up.
    const after = markStyle();
    expect(after.opacity).toBe(0);
    expect(after.transform[0].scale).toBeGreaterThan(1);

    expect(LAUNCH_HANDOFF_MS).toBeLessThanOrEqual(400);
    await act(async () => {
      jest.advanceTimersByTime(LAUNCH_HANDOFF_MS);
    });
    expect(handoffCover()).toBeNull();
    expect(firstScreenIsShown()).toBe(true);
  });

  it("hard-cuts from splash to the first screen with Reduce Motion on", async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    const { storage, finishHydrating } = gatedStorage();
    await launch(storage);

    expect(handoffCover()).toBeNull();
    expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
    // Overview no longer draws its own logo and spinner while hydrating.
    expect(overviewLoadingChrome()).toEqual([]);

    await finishHydrating();

    await waitFor(() => {
      expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
    });
    expect(handoffCover()).toBeNull();
    expect(firstScreenIsShown()).toBe(true);
  });

  it("shows no second handoff when the app remounts without a cold start", async () => {
    const first = gatedStorage();
    const view = await launch(first.storage);
    await markDraws();
    await first.finishHydrating();
    await waitFor(() => {
      expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
    });
    await view.unmount();

    const second = gatedStorage();
    await launch(second.storage);

    expect(handoffCover()).toBeNull();

    await second.finishHydrating();
    await waitFor(() => {
      expect(firstScreenIsShown()).toBe(true);
    });
    expect(handoffCover()).toBeNull();
  });

  it("stops holding the native splash if the store never hydrates", async () => {
    jest.useFakeTimers();
    const { storage } = gatedStorage();
    await launch(storage);
    await markDraws();

    await act(async () => {
      jest.advanceTimersByTime(SPLASH_MAX_HOLD_MS - 1);
    });
    expect(SplashScreen.hideAsync).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  });
});
