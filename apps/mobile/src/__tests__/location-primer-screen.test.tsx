import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { Vehicle } from "@octane/core";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import OverviewScreen from "../app/(tabs)/index";
import BenchmarkSelectorScreen from "../app/benchmark-selector";
import {
  createFixedLocationPort,
  type LocationPermissionStatus,
  type LocationPort,
} from "../services/location-port";
import { createMemoryStorageAdapter } from "../services/storage-shared";
import type { OctaneStorageAdapter } from "../services/storage-shared";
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

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const PRIMER_TITLE = "Prices for your city";
const CLUB_WELCOME_HEADLINE = "Every drop, measured in precision.";

/** A fake location port that records permission requests. */
function fakeLocationPort(options: {
  status: LocationPermissionStatus;
  requestResult?: LocationPermissionStatus;
}): LocationPort & { requestPermission: jest.Mock<LocationPort["requestPermission"]> } {
  const port = createFixedLocationPort({
    ...options,
    location: { countryCode: "IN", regionLabel: "Mumbai, IN" },
  });
  return { ...port, requestPermission: jest.fn(port.requestPermission) };
}

/**
 * Overview with the Benchmark Selector stacked on top when it is pushed, so a
 * test can walk the "Choose my city" path the way a user does.
 */
function OverviewWithSelector() {
  const [selectorOpen, setSelectorOpen] = React.useState(false);
  React.useEffect(() => {
    jest.mocked(router.push).mockImplementation((href) => {
      if (href === "/benchmark-selector") setSelectorOpen(true);
    });
    jest.mocked(router.back).mockImplementation(() => setSelectorOpen(false));
  }, []);
  return selectorOpen ? <BenchmarkSelectorScreen /> : <OverviewScreen />;
}

/** One launch of the app on `storage`; unmount and call again to restart. */
async function launch(storage: OctaneStorageAdapter, locationPort: LocationPort) {
  return render(
    <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
      <OctaneStoreProvider
        storage={storage}
        supabaseClient={null}
        supabaseConfigured={false}
        locationPort={locationPort}
      >
        <OverviewWithSelector />
      </OctaneStoreProvider>
    </SafeAreaProvider>
  );
}

async function relaunch(
  previous: Awaited<ReturnType<typeof launch>>,
  storage: OctaneStorageAdapter,
  locationPort: LocationPort
) {
  await previous.unmount();
  return launch(storage, locationPort);
}

async function expectPrimer() {
  expect(await screen.findByText(PRIMER_TITLE)).toBeTruthy();
}

async function expectClubWelcome() {
  expect(await screen.findByText(CLUB_WELCOME_HEADLINE)).toBeTruthy();
  expect(screen.queryByText(PRIMER_TITLE)).toBeNull();
}

async function expectBenchmark(label: string) {
  await waitFor(() => {
    expect(screen.getByTestId("location-benchmark-pill").props.accessibilityLabel).toBe(
      `Open Benchmark Selector — ${label}`
    );
  });
}

describe("Location Primer", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_OS = "ios";
  });

  it("shows on first launch, with no permission and no saved city, in place of the Overview content", async () => {
    await launch(createMemoryStorageAdapter(), fakeLocationPort({ status: "unasked" }));

    await expectPrimer();
    expect(screen.getByRole("button", { name: "Use approximate location" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Choose my city" })).toBeTruthy();
    expect(screen.queryByText(CLUB_WELCOME_HEADLINE)).toBeNull();
  });

  it("asks for location through the port, prices the detected city, and lands on Club Welcome", async () => {
    const storage = createMemoryStorageAdapter();
    const port = fakeLocationPort({ status: "unasked", requestResult: "granted" });
    const first = await launch(storage, port);

    await fireEvent.press(
      await screen.findByRole("button", { name: "Use approximate location" })
    );

    expect(port.requestPermission).toHaveBeenCalledTimes(1);
    await expectClubWelcome();
    await expectBenchmark("Mumbai, IN");

    await relaunch(first, storage, port);
    await expectClubWelcome();
    await expectBenchmark("Mumbai, IN");
  });

  it("stays up behind the OS prompt until the user answers it", async () => {
    let answerPrompt: (status: LocationPermissionStatus) => void = () => {};
    const port = fakeLocationPort({ status: "unasked" });
    port.requestPermission.mockImplementation(
      () => new Promise((resolve) => (answerPrompt = resolve))
    );
    await launch(createMemoryStorageAdapter(), port);

    await fireEvent.press(
      await screen.findByRole("button", { name: "Use approximate location" })
    );

    expect(screen.getByText(PRIMER_TITLE)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Use approximate location" }).props.accessibilityState
    ).toEqual(expect.objectContaining({ busy: true }));

    await act(async () => answerPrompt("denied"));
    await expectClubWelcome();
    await expectBenchmark("India (Avg)");
  });

  it("counts a dismissed OS prompt as an answer and falls back to the India average", async () => {
    const storage = createMemoryStorageAdapter();
    const port = fakeLocationPort({ status: "unasked", requestResult: "denied" });
    const first = await launch(storage, port);

    await fireEvent.press(
      await screen.findByRole("button", { name: "Use approximate location" })
    );

    await expectClubWelcome();
    await expectBenchmark("India (Avg)");

    await relaunch(first, storage, port);
    await expectClubWelcome();
    expect(port.requestPermission).toHaveBeenCalledTimes(1);
  });

  it("opens the Benchmark Selector from 'Choose my city' and saves the picked city", async () => {
    const storage = createMemoryStorageAdapter();
    const port = fakeLocationPort({ status: "denied" });
    const first = await launch(storage, port);

    await fireEvent.press(await screen.findByRole("button", { name: "Choose my city" }));

    expect(router.push).toHaveBeenCalledWith("/benchmark-selector");
    await fireEvent.press(await screen.findByTestId("benchmark-city-Pune"));

    await expectClubWelcome();
    await expectBenchmark("Pune, IN");
    expect(port.requestPermission).not.toHaveBeenCalled();

    await relaunch(first, storage, port);
    await expectClubWelcome();
    await expectBenchmark("Pune, IN");
  });

  it("counts a dismissed Benchmark Selector as an answer", async () => {
    const storage = createMemoryStorageAdapter();
    const port = fakeLocationPort({ status: "denied" });
    const first = await launch(storage, port);

    await fireEvent.press(await screen.findByRole("button", { name: "Choose my city" }));
    await fireEvent.press(await screen.findByTestId("close-benchmark-selector"));

    await expectClubWelcome();
    await expectBenchmark("India (Avg)");

    await relaunch(first, storage, port);
    await expectClubWelcome();
  });

  it("shows once to a user with existing data but no permission and no saved city", async () => {
    const storage = createMemoryStorageAdapter({ vehicles: [VEHICLE] });
    const port = fakeLocationPort({ status: "denied", requestResult: "denied" });
    const first = await launch(storage, port);

    await expectPrimer();
    expect(screen.queryByTestId("vehicle-pass-veh-1")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Use approximate location" }));
    expect(await screen.findByTestId("vehicle-pass-veh-1")).toBeTruthy();
    expect(screen.queryByText(PRIMER_TITLE)).toBeNull();

    await relaunch(first, storage, port);
    expect(await screen.findByTestId("vehicle-pass-veh-1")).toBeTruthy();
    expect(screen.queryByText(PRIMER_TITLE)).toBeNull();
  });

  it("never shows to a user who already granted location", async () => {
    const port = fakeLocationPort({ status: "granted" });
    await launch(createMemoryStorageAdapter({ vehicles: [VEHICLE] }), port);

    expect(await screen.findByTestId("vehicle-pass-veh-1")).toBeTruthy();
    expect(screen.queryByText(PRIMER_TITLE)).toBeNull();
    expect(port.requestPermission).not.toHaveBeenCalled();
  });

  it("never shows to a user who already saved a Benchmark City", async () => {
    await launch(
      createMemoryStorageAdapter({ meta: { benchmark_city: "Chennai" } }),
      fakeLocationPort({ status: "denied" })
    );

    await expectClubWelcome();
    await expectBenchmark("Chennai, IN");
  });
});
