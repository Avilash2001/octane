import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import {
  formatCurrency,
  resolveLocalFuelPriceQuote,
  type FillUp,
  type Vehicle,
} from "@octane/core";
import { RATE_SHEET_10_DEC } from "./rate-sheet-fixture";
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
import {
  createFixedLocationPort,
  type LocationPort,
} from "../services/location-port";
import {
  createMemoryStorageAdapter,
  type OctaneStorageAdapter,
} from "../services/storage-shared";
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
    // Full Fills, so every Interval's economy is exact and charted.
    fullFill: "full",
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

const BENGALURU = { countryCode: "IN", regionLabel: "Bengaluru, IN" };

const SEEDED_GARAGE = { vehicles: [CRETA, HIMALAYAN], fillUps: FILL_UPS };

async function renderWithStore(
  ui: React.ReactElement,
  storage: OctaneStorageAdapter = createMemoryStorageAdapter(SEEDED_GARAGE),
  locationPort: LocationPort = createFixedLocationPort({ location: BENGALURU })
) {
  return render(
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
      <OctaneStoreProvider
        storage={storage}
        supabaseClient={null}
        supabaseConfigured={false}
        locationPort={locationPort}
        bundledRateSheet={RATE_SHEET_10_DEC}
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

/** Matches the Normal Petrol Local Benchmark Price that core gives a Benchmark City, e.g. "₹102.12/L". */
function petrolBenchmark(regionLabel: string): RegExp {
  const { pricePerLiter } = resolveLocalFuelPriceQuote({
    variant: "petrol_normal",
    rateSheet: RATE_SHEET_10_DEC,
    countryCode: "IN",
    regionLabel,
    volumeUnit: "L",
  });
  const label = `${formatCurrency(pricePerLiter, "INR")}/L`;
  return new RegExp(label.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"));
}

describe("Insights screen", () => {
  it("shows the cadence summary, both charts and the Fuel Variant breakdown", async () => {
    await renderInsights();

    expect(within(screen.getByTestId("summary-cadence")).getByText("13.0d")).toBeTruthy();
    expect(screen.getByTestId("summary-dailyBurn")).toBeTruthy();
    expect(screen.getByTestId("summary-sinceLastFillUp")).toBeTruthy();

    // The same Economy Range as the overview: 1,100 km on 70 L between Full Fills.
    expect(screen.getByTestId("economy-range-readout").props.accessibilityLabel).toBe(
      "Economy Range 16 km/L ± 0.1"
    );

    // The Economy Range band: one step per Fill-Up once there is a range (none
    // after the first). The latest step and month are selected by default.
    expect(screen.getByTestId("economy-chart").props.accessibilityLabel).toBe(
      "Economy Range over time"
    );
    expect(screen.getByTestId("economy-chart-band-0")).toBeTruthy();
    expect(screen.getByTestId("economy-chart-selected-step")).toBeTruthy();
    expect(readoutOf("economy-chart").value).toHaveTextContent("16");
    expect(readoutOf("economy-chart").detail).toHaveTextContent("5 Feb · ± 0.1 · Full Fill");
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

  it("scrubs the Economy Range band with one haptic tick per step change", async () => {
    await renderInsights();
    const pan = createGestureController("economy-chart-gesture");

    await act(async () => {
      pan.begin({ x: 700 });
      pan.activate({ x: 690 });
    });
    // Still on the latest step: no tick.
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    expect(hairlineX("economy-chart")).toBe(690);

    await act(async () => {
      pan.update({ x: 120 });
      pan.update({ x: 60 });
      pan.update({ x: -40 });
    });
    expect(readoutOf("economy-chart").value).toHaveTextContent("13");
    expect(readoutOf("economy-chart").detail).toHaveTextContent("20 Jan · ± 0.1 · Full Fill");
    // Three frames, one index change.
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    // The hairline follows the finger, clamped to the plot.
    expect(hairlineX("economy-chart")).toBe(0);

    await act(async () => {
      pan.end({ x: -40 });
    });
    expect(readoutOf("economy-chart").value).toHaveTextContent("13");
    expect(screen.getByTestId("economy-chart").props.accessibilityValue).toEqual({
      text: "After the Fill-Up on 20 Jan, a Full Fill: Economy Range 13 km/L ± 0.1",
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

  it("snaps the hairline to band steps under Reduced Motion", async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    await renderInsights();
    const pan = createGestureController("economy-chart-gesture");

    await act(async () => {
      pan.begin({ x: 200 });
      pan.activate({ x: 200 });
    });
    // Two steps share the plot: the touch is in the first, centred on its slot.
    expect(hairlineX("economy-chart")).toBe(CHART_WIDTH / 4);
    expect(readoutOf("economy-chart").value).toHaveTextContent("13");

    await act(async () => {
      pan.update({ x: 500 });
    });
    expect(hairlineX("economy-chart")).toBe((CHART_WIDTH * 3) / 4);
    expect(readoutOf("economy-chart").value).toHaveTextContent("16");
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
    // One Fill-Up and no Model Profile: no Economy Range to show.
    expect(screen.getByTestId("economy-range-readout").props.accessibilityLabel).toBe(
      "No Economy Range yet"
    );
    expect(readoutOf("spend-chart").value).toHaveTextContent("₹1,320");
    expect(screen.queryByTestId("fuel-variant-petrol_normal")).toBeNull();
    expect(within(screen.getByTestId("fuel-variant-petrol_xp95")).getByText("1 Fill-Up · 12.0 L")).toBeTruthy();
  });

  it("opens the Benchmark Selector from the location pill instead of an inline city chip wall", async () => {
    await renderInsights();

    expect(screen.queryByText("Mumbai")).toBeNull();
    expect(screen.getByTestId("benchmark-quotes-petrol_normal")).toHaveTextContent(petrolBenchmark("Bengaluru, IN"));

    await fireEvent.press(screen.getByRole("button", { name: /Open Benchmark Selector — Bengaluru, IN/ }));
    expect(router.push).toHaveBeenCalledWith("/benchmark-selector");
  });

  it("flags Drift above the Fuel Economy section when economy has fallen", async () => {
    // A weekly full-filler: 10 L into a 12 L tank, 450 km a week, then 396 km
    // a week from mid-April: the window since 20 April runs 12% below the last.
    const pulsar: Vehicle = { ...CRETA, id: "veh-p", name: "Pulsar", tankCapacity: 12 };
    let odometer = 20000;
    const fills = Array.from({ length: 28 }, (_, week) => {
      if (week > 0) odometer += week < 16 ? 450 : 396;
      const loggedAt = new Date(Date.UTC(2026, 0, 5 + 7 * week, 8)).toISOString();
      return fill({ id: `p${week}`, vehicleId: "veh-p", odometer, loggedAt, fuelAmount: 10, totalCost: 1029.2 });
    });
    await renderWithStore(<InsightsScreen />, createMemoryStorageAdapter({ vehicles: [pulsar], fillUps: fills }));

    await waitFor(() => expect(screen.getByTestId("drift-note")).toBeTruthy());
    expect(screen.getAllByTestId("drift-note-warning").length).toBeGreaterThan(0);
    expect(
      screen.getByText("Economy down ~12% since April: tyre pressure, chain or air filter worth a look")
    ).toBeTruthy();
  });

  it("shows no Drift while economy holds steady", async () => {
    await renderInsights();
    expect(screen.queryByTestId("drift-note")).toBeNull();
  });

  it("shows the learned Gauge Curve and Riding Variation", async () => {
    // A 5-bar scooter filled to the brim every four days, each fill with a
    // Gauge Reading that matches the level before it, 50 km/L give or take 10%.
    const jupiter: Vehicle = {
      ...CRETA,
      id: "veh-j",
      name: "Jupiter",
      tankCapacity: 5,
      gauge: { type: "bars", barCount: 5 },
    };
    let odometer = 1000;
    const fills = [4, 4.5, 3.5, 2.5, 4.8, 4.4, 3.6, 2.6, 4.85, 4.5].map((fuelAmount, i) => {
      if (i > 0) odometer += Math.round(fuelAmount * 50 * (i % 2 ? 1.1 : 0.9));
      const level = 5 - fuelAmount;
      return fill({
        id: `j${i}`,
        vehicleId: "veh-j",
        odometer,
        loggedAt: new Date(Date.UTC(2026, 0, 1 + 4 * i, 8)).toISOString(),
        fuelAmount,
        totalCost: fuelAmount * 100,
        gaugeReading: level < 0.3 ? "reserve" : Math.floor(level) + 1,
      });
    });
    await renderWithStore(<InsightsScreen />, createMemoryStorageAdapter({ vehicles: [jupiter], fillUps: fills }));

    await waitFor(() => expect(screen.getByTestId("gauge-curve")).toBeTruthy());
    const curve = within(screen.getByTestId("gauge-curve"));
    expect(curve.getByText("Top bar")).toBeTruthy();
    expect(curve.getByText("Middle bar")).toBeTruthy();
    expect(curve.getByText("Bottom bar")).toBeTruthy();
    expect(curve.getByText("Reserve leaves")).toBeTruthy();
    expect(within(screen.getByTestId("gauge-curve-reserve")).getByText(/^≈ \d+\.\d L$/)).toBeTruthy();
    expect(screen.getByTestId("gauge-curve").props.accessibilityLabel).toMatch(/^Gauge Curve: top bar about/);

    expect(within(screen.getByTestId("riding-variation")).getByText("Your riding varies about ±11%")).toBeTruthy();
  });

  it("shows no Gauge Curve for a Vehicle without one", async () => {
    await renderInsights();
    expect(screen.queryByTestId("gauge-curve")).toBeNull();
  });

  it("invites an empty garage to add a Vehicle", async () => {
    await renderWithStore(<InsightsScreen />, createMemoryStorageAdapter());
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
      expect(screen.getByTestId("benchmark-quotes-petrol_normal")).toHaveTextContent(petrolBenchmark("Mumbai, IN"))
    );
  });

  it("remembers a city picked by hand across a restart, over detected location", async () => {
    const storage = createMemoryStorageAdapter(SEEDED_GARAGE);
    const view = await renderWithStore(<BenchmarkSelectorScreen />, storage);
    await waitFor(() =>
      expect(screen.getByTestId("benchmark-region-label")).toHaveTextContent("Bengaluru, IN")
    );

    await fireEvent.press(screen.getByTestId("benchmark-city-Mumbai"));
    await waitFor(() =>
      expect(screen.getByTestId("benchmark-region-label")).toHaveTextContent("Mumbai, IN")
    );

    await view.unmount();
    // Relaunch on the same phone: GPS still says Bengaluru, the hand-picked city wins.
    await renderWithStore(<BenchmarkSelectorScreen />, storage);
    await waitFor(() =>
      expect(screen.getByTestId("selector-quotes-petrol_normal")).toHaveTextContent(petrolBenchmark("Mumbai, IN"))
    );
    expect(screen.getByTestId("benchmark-region-label")).toHaveTextContent("Mumbai, IN");
    expect(screen.getByTestId("benchmark-city-Mumbai").props.accessibilityState).toEqual(
      expect.objectContaining({ selected: true })
    );
  });

  it("forgets the hand-picked city on Refresh GPS Location and uses the detected one", async () => {
    const storage = createMemoryStorageAdapter({ ...SEEDED_GARAGE, meta: { benchmark_city: "Mumbai" } });
    const pune = { countryCode: "IN", regionLabel: "Pune, Maharashtra" };
    const view = await renderWithStore(
      <BenchmarkSelectorScreen />,
      storage,
      createFixedLocationPort({ status: "unasked", requestResult: "granted", location: pune })
    );
    await waitFor(() =>
      expect(screen.getByTestId("selector-quotes-petrol_normal")).toHaveTextContent(petrolBenchmark("Mumbai, IN"))
    );
    expect(screen.getByTestId("benchmark-region-label")).toHaveTextContent("Mumbai, IN");

    await fireEvent.press(screen.getByTestId("benchmark-refresh-gps-face"));

    await waitFor(() =>
      expect(screen.getByTestId("benchmark-region-label")).toHaveTextContent("Pune, Maharashtra")
    );
    expect(screen.getByTestId("benchmark-city-Pune").props.accessibilityState).toEqual(
      expect.objectContaining({ selected: true })
    );

    await view.unmount();
    await renderWithStore(<BenchmarkSelectorScreen />, storage, createFixedLocationPort({ location: pune }));
    await waitFor(() =>
      expect(screen.getByTestId("selector-quotes-petrol_normal")).toHaveTextContent(petrolBenchmark("Pune, IN"))
    );
    expect(screen.getByTestId("benchmark-region-label")).toHaveTextContent("Pune, Maharashtra");
  });

  it("labels the benchmark India (Avg) with no permission and no picked city", async () => {
    await renderWithStore(
      <BenchmarkSelectorScreen />,
      undefined,
      createFixedLocationPort({ status: "unasked", location: BENGALURU })
    );
    await waitFor(() =>
      expect(screen.getByTestId("selector-quotes-petrol_normal")).toHaveTextContent(petrolBenchmark("India (Avg)"))
    );
    expect(screen.getByTestId("benchmark-region-label")).toHaveTextContent("India (Avg)");
    expect(screen.getByTestId("benchmark-city-Bengaluru").props.accessibilityState).toEqual(
      expect.objectContaining({ selected: false })
    );
  });

  it("starts at India (Avg) before location has been checked", async () => {
    const neverAnswers: LocationPort = {
      getPermissionStatus: () => new Promise(() => {}),
      requestPermission: () => new Promise(() => {}),
      detect: () => new Promise(() => {}),
    };
    await renderWithStore(<BenchmarkSelectorScreen />, undefined, neverAnswers);
    expect(screen.getByTestId("benchmark-region-label")).toHaveTextContent("India (Avg)");
  });

  it("keeps a city picked before the garage has loaded", async () => {
    let finishLoading: (() => void) | undefined;
    const memory = createMemoryStorageAdapter(SEEDED_GARAGE);
    const slowStorage: OctaneStorageAdapter = {
      ...memory,
      loadAllVehicles: () =>
        new Promise((resolve) => {
          finishLoading = () => void memory.loadAllVehicles().then(resolve);
        }),
    };
    await renderWithStore(<BenchmarkSelectorScreen />, slowStorage);
    await waitFor(() => expect(finishLoading).toBeDefined());

    await fireEvent.press(screen.getByTestId("benchmark-city-Mumbai"));
    await waitFor(() =>
      expect(screen.getByTestId("benchmark-region-label")).toHaveTextContent("Mumbai, IN")
    );
    await act(async () => finishLoading!());

    await waitFor(() =>
      expect(screen.getByTestId("selector-quotes-petrol_normal")).toHaveTextContent(petrolBenchmark("Mumbai, IN"))
    );
    expect(screen.getByTestId("benchmark-region-label")).toHaveTextContent("Mumbai, IN");
  });

  it("keeps a city picked while launch detection is still running", async () => {
    let finishDetect: (() => void) | undefined;
    const slowPort: LocationPort = {
      ...createFixedLocationPort({ location: BENGALURU }),
      detect: () =>
        new Promise((resolve) => {
          finishDetect = () => resolve({ ...BENGALURU, permissionStatus: "granted" });
        }),
    };
    await renderWithStore(<BenchmarkSelectorScreen />, undefined, slowPort);
    await waitFor(() => expect(finishDetect).toBeDefined());

    await fireEvent.press(screen.getByTestId("benchmark-city-Mumbai"));
    await waitFor(() =>
      expect(screen.getByTestId("benchmark-region-label")).toHaveTextContent("Mumbai, IN")
    );
    await act(async () => finishDetect!());

    expect(screen.getByTestId("benchmark-region-label")).toHaveTextContent("Mumbai, IN");
  });

  it("asks for location on Refresh GPS Location and points to the city list when denied", async () => {
    await renderWithStore(
      <BenchmarkSelectorScreen />,
      undefined,
      createFixedLocationPort({ status: "unasked", requestResult: "denied", location: BENGALURU })
    );
    await waitFor(() => expect(screen.getByTestId("selector-quotes")).toBeTruthy());
    expect(screen.queryByTestId("benchmark-gps-denied")).toBeNull();

    await fireEvent.press(screen.getByTestId("benchmark-refresh-gps-face"));

    await waitFor(() => expect(screen.getByTestId("benchmark-gps-denied")).toBeTruthy());
    expect(screen.getByTestId("benchmark-region-label")).toHaveTextContent("India (Avg)");
  });
});

/** Fakes only the clock, so the Rate Sheet's age is fixed while timers stay real. */
function fakeToday(iso: string) {
  jest.useFakeTimers({
    now: new Date(iso),
    doNotFake: [
      "hrtime",
      "nextTick",
      "performance",
      "queueMicrotask",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "requestIdleCallback",
      "cancelIdleCallback",
      "setImmediate",
      "clearImmediate",
      "setInterval",
      "clearInterval",
      "setTimeout",
      "clearTimeout",
    ],
  });
}

// The store bundles the 10 Dec 2026 test sheet, checked on 11 Dec 2026 (00:00 UTC).
const TWO_DAYS_AFTER_CHECK = "2026-12-13T09:00:00.000Z";
const EIGHT_DAYS_AFTER_CHECK = "2026-12-19T09:00:00.000Z";

const DELHI = { countryCode: "IN", regionLabel: "Delhi, IN" };

function sourceOf(list: "benchmark-quotes" | "selector-quotes", variant: string) {
  return screen.getByTestId(`${list}-${variant}-source`);
}

describe("Benchmark labels and the Prices checked line", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("labels each Insights row by where its price came from", async () => {
    fakeToday(TWO_DAYS_AFTER_CHECK);
    await renderWithStore(<InsightsScreen />, undefined, createFixedLocationPort({ location: DELHI }));
    await waitFor(() =>
      expect(screen.getByTestId("benchmark-quotes-petrol_normal")).toHaveTextContent(petrolBenchmark("Delhi, IN"))
    );

    expect(sourceOf("benchmark-quotes", "petrol_normal")).toHaveTextContent("PPAC");
    expect(sourceOf("benchmark-quotes", "diesel_normal")).toHaveTextContent("PPAC");
    for (const variant of ["petrol_xp95", "petrol_xp100", "diesel_premium", "e20"]) {
      expect(sourceOf("benchmark-quotes", variant)).toHaveTextContent("Estimated");
    }
    expect(sourceOf("benchmark-quotes", "cng")).toHaveTextContent("Checked by hand");
    expect(screen.queryByText("Regional estimate")).toBeNull();
    expect(screen.queryByText("Local Fill-Ups")).toBeNull();
  });

  it("labels the Benchmark Selector rows by each rate's kind", async () => {
    fakeToday(TWO_DAYS_AFTER_CHECK);
    await renderWithStore(
      <BenchmarkSelectorScreen />,
      undefined,
      createFixedLocationPort({ location: { countryCode: "IN", regionLabel: "Pune, IN" } })
    );
    await waitFor(() =>
      expect(screen.getByTestId("selector-quotes-petrol_normal")).toHaveTextContent(petrolBenchmark("Pune, IN"))
    );

    const pune = RATE_SHEET_10_DEC.cities.find((c) => c.city === "Pune")!;
    const kindLabel = { published: "PPAC", derived: "Estimated", manual: "Checked by hand" };
    expect(sourceOf("selector-quotes", "petrol_normal")).toHaveTextContent(kindLabel[pune.petrol.kind]);
    expect(sourceOf("selector-quotes", "cng")).toHaveTextContent("Checked by hand");
    expect(sourceOf("selector-quotes", "e20")).toHaveTextContent("Estimated");

    // Switching to Delhi relabels its petrol as PPAC.
    await fireEvent.press(screen.getByTestId("benchmark-city-Delhi"));
    await waitFor(() => expect(sourceOf("selector-quotes", "petrol_normal")).toHaveTextContent("PPAC"));
  });

  it("reads each label out with the row for screen readers", async () => {
    fakeToday(TWO_DAYS_AFTER_CHECK);
    await renderWithStore(<InsightsScreen />, undefined, createFixedLocationPort({ location: DELHI }));
    await waitFor(() => expect(screen.getByTestId("benchmark-quotes-cng")).toBeTruthy());

    expect(screen.getByTestId("benchmark-quotes-petrol_normal").props.accessibilityLabel).toMatch(
      /^Petrol Local Benchmark Price ₹[\d,.]+\/L, published by PPAC$/
    );
    expect(screen.getByTestId("benchmark-quotes-e20").props.accessibilityLabel).toMatch(/, estimated$/);
    expect(screen.getByTestId("benchmark-quotes-cng").props.accessibilityLabel).toMatch(/, checked by hand$/);
  });

  it("shows when the prices were checked and credits PPAC below the benchmark", async () => {
    fakeToday(TWO_DAYS_AFTER_CHECK);
    await renderInsights();

    const line = screen.getByTestId("prices-checked");
    expect(line).toHaveTextContent("Prices checked 11 Dec · Source: PPAC");
    expect(line.props.accessibilityRole).toBe("text");
    expect(line.props.accessibilityLabel).toMatch(/^Fuel prices checked 11 Dec\. Source: PPAC/);
    expect(screen.queryAllByTestId("prices-checked-warning")).toHaveLength(0);
  });

  it("warns once the prices are more than a week old, and still prices the benchmark", async () => {
    fakeToday(EIGHT_DAYS_AFTER_CHECK);
    await renderInsights();

    const line = screen.getByTestId("prices-checked");
    expect(line).toHaveTextContent("Prices last checked 11 Dec, may be out of date · Source: PPAC");
    expect(line.props.accessibilityRole).toBe("alert");
    expect(line.props.accessibilityLabel).toMatch(/^Warning: fuel prices last checked 11 Dec, may be out of date/);
    expect(screen.getAllByTestId("prices-checked-warning").length).toBeGreaterThan(0);
    expect(screen.getByTestId("benchmark-quotes-petrol_normal")).toHaveTextContent(petrolBenchmark("Bengaluru, IN"));
  });

  it("gives no PPAC credit outside India", async () => {
    fakeToday(EIGHT_DAYS_AFTER_CHECK);
    await renderWithStore(
      <InsightsScreen />,
      undefined,
      createFixedLocationPort({ location: { countryCode: "US", regionLabel: "Austin, US" } })
    );
    await waitFor(() =>
      expect(sourceOf("benchmark-quotes", "petrol_normal")).toHaveTextContent("Regional estimate")
    );

    expect(screen.queryByTestId("prices-checked")).toBeNull();
    expect(screen.queryByText(/PPAC/)).toBeNull();
  });
});
