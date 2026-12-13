import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { FillUp, Vehicle } from "@octane/core";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React from "react";
import { StyleSheet, type ViewStyle } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { createGestureController } from "react-native-gesture-handler/jest-utils";
import { useReducedMotion } from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";
import InsightsScreen from "../app/(tabs)/analytics";
import BenchmarkSelectorScreen from "../app/benchmark-selector";
import type { DetectedLocation } from "../services/location-fuel";
import { createMemoryStorageAdapter } from "../services/storage-shared";
import { OctaneStoreProvider } from "../state/octane-store";

const CRETA: Vehicle = {
  id: "veh-1",
  name: "Daily Creta",
  distanceUnit: "km",
  volumeUnit: "L",
  currency: "INR",
  defaultFuelVariant: "petrol_normal",
  accentColor: "#F59E0B",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const HIMALAYAN: Vehicle = {
  ...CRETA,
  id: "veh-2",
  name: "Himalayan 450",
  defaultFuelVariant: "petrol_xp95",
  createdAt: "2026-01-02T00:00:00.000Z",
};

function fill(partial: Partial<FillUp> & Pick<FillUp, "id" | "odometer" | "loggedAt">): FillUp {
  return {
    vehicleId: "veh-1",
    fuelAmount: 40,
    totalCost: 4000,
    fuelVariant: "petrol_normal",
    createdAt: partial.loggedAt,
    updatedAt: partial.loggedAt,
    ...partial,
  };
}

const FILL_UPS: FillUp[] = [
  fill({ id: "f1", odometer: 18000, loggedAt: "2026-01-10T10:00:00.000Z", localBenchmarkPrice: 100 }),
  fill({ id: "f2", odometer: 18500, loggedAt: "2026-01-20T10:00:00.000Z", totalCost: 3960, localBenchmarkPrice: 100 }),
  fill({ id: "f3", odometer: 19100, loggedAt: "2026-02-05T10:00:00.000Z", fuelAmount: 30, totalCost: 3300, fuelVariant: "petrol_xp95" }),
  fill({ id: "h1", vehicleId: "veh-2", odometer: 4200, loggedAt: "2026-01-22T10:00:00.000Z", fuelAmount: 12, totalCost: 1320, fuelVariant: "petrol_xp95" }),
];

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const BENGALURU: DetectedLocation = {
  countryCode: "IN",
  regionLabel: "Bengaluru, IN",
  permissionStatus: "unasked",
};

async function renderWithStore(
  ui: React.ReactElement,
  seed: { vehicles?: Vehicle[]; fillUps?: FillUp[] } = { vehicles: [CRETA, HIMALAYAN], fillUps: FILL_UPS },
  detectLocation: (interactive: boolean) => Promise<DetectedLocation> = async () => BENGALURU
) {
  await render(
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
      <OctaneStoreProvider
        storage={createMemoryStorageAdapter(seed)}
        supabaseClient={null}
        supabaseConfigured={false}
        detectLocation={detectLocation}
      >
        {ui}
      </OctaneStoreProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

async function renderInsights() {
  await renderWithStore(<InsightsScreen />);
  await waitFor(() => expect(screen.getByTestId("economy-chart")).toBeTruthy());
  // Let the initial benchmark quote fetch settle.
  await waitFor(() => expect(screen.getByTestId("benchmark-quotes")).toBeTruthy());
}

function readoutOf(chart: "economy-chart" | "spend-chart") {
  return {
    value: screen.getByTestId(`${chart}-readout-value`),
    detail: screen.getByTestId(`${chart}-readout-detail`),
  };
}

function hairlineX(chart: string): number {
  const style = StyleSheet.flatten(screen.getByTestId(`${chart}-hairline`).props.style) as ViewStyle;
  const transform = style.transform as { translateX: number }[];
  return transform[0]!.translateX;
}

/** The Insights chart canvas is the jest window (750pt) minus the 20pt gutters. */
const CHART_WIDTH = 710;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useReducedMotion).mockReturnValue(false);
});

describe("Insights screen", () => {
  it("shows the cadence summary, both charts and the Fuel Variant breakdown", async () => {
    await renderInsights();

    expect(within(screen.getByTestId("summary-cadence")).getByText("13.0d")).toBeTruthy();
    expect(screen.getByTestId("summary-dailyBurn")).toBeTruthy();
    expect(screen.getByTestId("summary-sinceLastFillUp")).toBeTruthy();

    // The latest Interval and month are selected by default.
    expect(readoutOf("economy-chart").value).toHaveTextContent("20.0");
    expect(readoutOf("economy-chart").detail).toHaveTextContent(/5 Feb · \+600 km · 16d/);
    expect(readoutOf("spend-chart").value).toHaveTextContent("₹3,300");
    expect(readoutOf("spend-chart").detail).toHaveTextContent("Feb 2026 · 1 Fill-Up · 30.0 L");

    const petrol = screen.getByTestId("fuel-variant-petrol_normal");
    expect(within(petrol).getByText("Petrol")).toBeTruthy();
    expect(within(petrol).getByText("2 Fill-Ups · 80.0 L")).toBeTruthy();
    expect(within(petrol).getByText("₹99.50/L")).toBeTruthy();
    const xp95 = screen.getByTestId("fuel-variant-petrol_xp95");
    expect(within(xp95).getByText("1 Fill-Up · 30.0 L")).toBeTruthy();
    expect(within(xp95).getByText("₹110.00/L")).toBeTruthy();

    expect(within(screen.getByTestId("pump-vs-benchmark")).getByText("Saved ₹40.00")).toBeTruthy();
  });

  it("scrubs the Fuel Economy curve with one haptic tick per Interval change", async () => {
    await renderInsights();
    const pan = createGestureController("economy-chart-gesture");

    await act(async () => {
      pan.begin({ x: 700 });
      pan.activate({ x: 690 });
    });
    // Still on the latest Interval: no tick.
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    expect(hairlineX("economy-chart")).toBe(690);

    await act(async () => {
      pan.update({ x: 120 });
      pan.update({ x: 60 });
      pan.update({ x: -40 });
    });
    expect(readoutOf("economy-chart").value).toHaveTextContent("12.5");
    expect(readoutOf("economy-chart").detail).toHaveTextContent(/20 Jan · \+500 km · 10d/);
    // Three frames, one index change.
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    // The hairline follows the finger, clamped to the plot.
    expect(hairlineX("economy-chart")).toBe(10);

    await act(async () => {
      pan.end({ x: -40 });
    });
    expect(readoutOf("economy-chart").value).toHaveTextContent("12.5");
    expect(screen.getByTestId("economy-chart").props.accessibilityValue).toEqual({
      text: expect.stringContaining("12.5 km/L"),
    });
  });

  it("scrubs Monthly Spend bars by slot", async () => {
    await renderInsights();
    const pan = createGestureController("spend-chart-gesture");

    await act(async () => {
      pan.begin({ x: 600 });
      pan.activate({ x: 600 });
      pan.update({ x: 100 });
    });
    expect(readoutOf("spend-chart").value).toHaveTextContent("₹7,960");
    expect(readoutOf("spend-chart").detail).toHaveTextContent("Jan 2026 · 2 Fill-Ups · 80.0 L");
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it("snaps the hairline to Intervals under Reduced Motion", async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    await renderInsights();
    const pan = createGestureController("economy-chart-gesture");

    await act(async () => {
      pan.begin({ x: 200 });
      pan.activate({ x: 200 });
    });
    // Nearest of the two Intervals is the first, at the plot's left edge.
    expect(hairlineX("economy-chart")).toBe(10);
    expect(readoutOf("economy-chart").value).toHaveTextContent("12.5");

    await act(async () => {
      pan.update({ x: 500 });
    });
    expect(hairlineX("economy-chart")).toBe(CHART_WIDTH - 10);
    expect(readoutOf("economy-chart").value).toHaveTextContent("20.0");
  });

  it("steps through points with screen-reader adjust actions", async () => {
    await renderInsights();
    const chart = screen.getByTestId("spend-chart");

    await fireEvent(chart, "accessibilityAction", { nativeEvent: { actionName: "decrement" } });
    expect(readoutOf("spend-chart").value).toHaveTextContent("₹7,960");
    await fireEvent(chart, "accessibilityAction", { nativeEvent: { actionName: "decrement" } });
    expect(readoutOf("spend-chart").value).toHaveTextContent("₹7,960");
    await fireEvent(chart, "accessibilityAction", { nativeEvent: { actionName: "increment" } });
    expect(readoutOf("spend-chart").value).toHaveTextContent("₹3,300");
  });

  it("switches Vehicle from the pills and resets the charts", async () => {
    await renderInsights();
    await fireEvent.press(screen.getByTestId("insights-vehicle-veh-2"));

    await waitFor(() =>
      expect(screen.getByTestId("economy-chart-empty")).toBeTruthy()
    );
    expect(readoutOf("spend-chart").value).toHaveTextContent("₹1,320");
    expect(screen.queryByTestId("fuel-variant-petrol_normal")).toBeNull();
    expect(within(screen.getByTestId("fuel-variant-petrol_xp95")).getByText("1 Fill-Up · 12.0 L")).toBeTruthy();
  });

  it("opens the Benchmark Selector from the location pill instead of an inline city chip wall", async () => {
    await renderInsights();

    expect(screen.queryByText("Mumbai")).toBeNull();
    expect(screen.getByTestId("benchmark-quotes-petrol_normal")).toHaveTextContent(/₹102\.92\/L/);

    await fireEvent.press(screen.getByRole("button", { name: /Open Benchmark Selector — Bengaluru, IN/ }));
    expect(router.push).toHaveBeenCalledWith("/benchmark-selector");
  });

  it("invites an empty garage to add a Vehicle", async () => {
    await renderWithStore(<InsightsScreen />, {});
    await waitFor(() => expect(screen.getByTestId("insights-empty")).toBeTruthy());
    await fireEvent.press(screen.getByTestId("insights-add-vehicle-face"));
    expect(router.push).toHaveBeenCalledWith("/add-vehicle");
  });
});

describe("Benchmark Selector sheet", () => {
  it("switches the Indian city benchmark and closes", async () => {
    await renderWithStore(
      <>
        <BenchmarkSelectorScreen />
        <InsightsScreen />
      </>
    );
    await waitFor(() => expect(screen.getByTestId("selector-quotes")).toBeTruthy());

    expect(screen.getByTestId("benchmark-city-Bengaluru").props.accessibilityState).toEqual(
      expect.objectContaining({ selected: true })
    );

    await fireEvent.press(screen.getByTestId("benchmark-city-Mumbai"));

    expect(Haptics.selectionAsync).toHaveBeenCalled();
    expect(router.back).toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByTestId("benchmark-region-label")).toHaveTextContent("Mumbai, IN")
    );
    expect(screen.getByTestId("benchmark-city-Mumbai").props.accessibilityState).toEqual(
      expect.objectContaining({ selected: true })
    );
    // The Insights benchmark list re-prices for Mumbai.
    await waitFor(() =>
      expect(screen.getByTestId("benchmark-quotes-petrol_normal")).toHaveTextContent(/₹103\.50\/L/)
    );
  });

  it("refreshes the benchmark from GPS", async () => {
    const detect = jest.fn(async (interactive: boolean) =>
      interactive
        ? { countryCode: "IN", regionLabel: "Pune, Maharashtra", permissionStatus: "granted" as const }
        : BENGALURU
    );
    await renderWithStore(<BenchmarkSelectorScreen />, undefined, detect);
    await waitFor(() => expect(screen.getByTestId("selector-quotes")).toBeTruthy());

    await fireEvent.press(screen.getByTestId("benchmark-refresh-gps-face"));

    expect(detect).toHaveBeenLastCalledWith(true);
    await waitFor(() =>
      expect(screen.getByTestId("benchmark-region-label")).toHaveTextContent("Pune, Maharashtra")
    );
    expect(screen.getByTestId("benchmark-city-Pune").props.accessibilityState).toEqual(
      expect.objectContaining({ selected: true })
    );
  });

  it("points to the city list when location access is denied", async () => {
    await renderWithStore(<BenchmarkSelectorScreen />, undefined, async () => ({
      ...BENGALURU,
      permissionStatus: "denied",
    }));
    await waitFor(() => expect(screen.getByTestId("benchmark-gps-denied")).toBeTruthy());
  });
});
