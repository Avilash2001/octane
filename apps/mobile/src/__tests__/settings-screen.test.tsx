import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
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
import { Alert, type AlertButton, Linking } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import GarageScreen from "../app/(tabs)/garage";
import InsightsScreen from "../app/(tabs)/analytics";
import AddFillUpScreen from "../app/add-fillup";
import OverviewScreen from "../app/(tabs)/index";
import SettingsScreen from "../app/settings";
import SyncProfileScreen from "../app/sync-profile";
import {
  createFixedLocationPort,
  type LocationPort,
} from "../services/location-port";
import { createFakeScanPort, type ScanPort } from "../services/scan-port";
import {
  buildSampleGarage,
  createMemoryStorageAdapter,
  FILL_UP_DRAFT_META_KEY,
  type OctaneStorageAdapter,
} from "../services/storage-shared";
import { OctaneStoreProvider } from "../state/octane-store";
import { RATE_SHEET_10_DEC } from "./rate-sheet-fixture";
import { pumpFrame } from "./scan-frames";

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

/** The Erase Point the fake cloud stamps, in Postgres' own timestamp format. */
const ERASE_POINT = "2026-12-14T09:30:00.123456+00:00";

type RpcResult = { data: unknown; error: unknown };

function fakeSignedInSupabase(email: string) {
  return {
    rpc: jest.fn(
      async (_fn: string): Promise<RpcResult> => ({ data: ERASE_POINT, error: null })
    ),
    auth: {
      signOut: jest.fn(async () => ({ error: null })),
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
  {
    signedInAs,
    city = "Pune",
    storage = createMemoryStorageAdapter({ vehicles: [VEHICLE] }),
    supabase = signedInAs ? fakeSignedInSupabase(signedInAs) : null,
    locationPort = createFixedLocationPort({
      location: { countryCode: "IN", regionLabel: `${city}, IN` },
    }),
    scanPort,
  }: {
    signedInAs?: string;
    city?: string;
    storage?: OctaneStorageAdapter;
    supabase?: ReturnType<typeof fakeSignedInSupabase> | null;
    locationPort?: LocationPort;
    scanPort?: ScanPort;
  } = {}
) {
  return render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
        <OctaneStoreProvider
          storage={storage}
          supabaseClient={supabase as never}
          supabaseConfigured={Boolean(supabase)}
          locationPort={locationPort}
          bundledRateSheet={RATE_SHEET_10_DEC}
          scanPort={scanPort}
        >
          {ui}
        </OctaneStoreProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function fillUp(id: string, vehicleId: string, overrides: Partial<FillUp> = {}): FillUp {
  return {
    id,
    vehicleId,
    fuelAmount: 30,
    totalCost: 3000,
    odometer: 1000,
    fuelVariant: "petrol_normal",
    loggedAt: "2026-02-01T00:00:00.000Z",
    createdAt: "2026-02-01T00:00:00.000Z",
    updatedAt: "2026-02-01T00:00:00.000Z",
    ...overrides,
  };
}

/** Presses the button with this label in the latest native Alert. */
async function pressAlertButton(text: string) {
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] as
    | AlertButton[]
    | undefined;
  const button = buttons?.find((b) => b.text === text);
  if (!button) throw new Error(`No "${text}" button in the last Alert`);
  await act(async () => {
    button.onPress?.();
  });
}

function row(testID: string) {
  return within(screen.getByTestId(testID));
}

describe("Settings", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_OS = "ios";
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });

  describe("from the tab header", () => {
    const TABS: [string, () => React.ReactElement][] = [
      ["Overview", () => <OverviewScreen />],
      ["Insights", () => <InsightsScreen />],
      ["Garage", () => <GarageScreen />],
    ];

    it.each(TABS)(
      "opens Settings from the one gear in the %s header's top row, after the pills",
      async (_tab, tabScreen) => {
        await renderWithStore(tabScreen());
        const gear = await screen.findByRole("button", { name: "Open Settings" });

        expect(screen.getAllByRole("button", { name: "Open Settings" })).toHaveLength(1);
        const topRow = within(screen.getByTestId("tab-header-top-row"));
        const rowButtons = topRow.getAllByRole("button").map((b) => b.props.accessibilityLabel);
        expect(rowButtons).toEqual([
          expect.stringMatching(/^Open Benchmark Selector/),
          expect.stringMatching(/^Open Sync Profile/),
          "Open Settings",
        ]);

        await fireEvent.press(gear);

        expect(router.push).toHaveBeenCalledWith("/settings");
        expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
      }
    );

    it("keeps the Garage title, summary and status pills, with no gear by the title", async () => {
      await renderWithStore(<GarageScreen />);
      await screen.findByRole("button", { name: "Open Settings" });

      expect(screen.getByRole("header", { name: "Garage" })).toBeTruthy();
      expect(
        within(screen.getByTestId("tab-header-title-row")).queryByRole("button")
      ).toBeNull();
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

    describe("Prices checked line under Benchmark City", () => {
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

      afterEach(() => {
        jest.useRealTimers();
      });

      // The store bundles the 10 Dec 2026 test sheet, checked on 11 Dec 2026 (00:00 UTC).
      it("shows the day the prices were checked, credited to PPAC", async () => {
        fakeToday("2026-12-18T00:00:00.000Z");
        await renderWithStore(<SettingsScreen />);

        const line = await screen.findByTestId("settings-prices-checked");
        expect(line).toHaveTextContent("Prices checked 11 Dec · Source: PPAC");
        expect(line.props.accessibilityRole).toBe("text");
      });

      it("warns once the prices were checked more than 7 days ago", async () => {
        fakeToday("2026-12-18T00:00:00.001Z");
        await renderWithStore(<SettingsScreen />);

        const line = await screen.findByTestId("settings-prices-checked");
        expect(line).toHaveTextContent("Prices last checked 11 Dec, may be out of date · Source: PPAC");
        expect(line.props.accessibilityRole).toBe("alert");
        expect(line.props.accessibilityLabel).toMatch(/^Warning: fuel prices last checked 11 Dec/);
      });

      it("gives no PPAC credit outside India", async () => {
        fakeToday("2026-12-13T00:00:00.000Z");
        await renderWithStore(<SettingsScreen />, {
          locationPort: createFixedLocationPort({
            location: { countryCode: "GB", regionLabel: "London, GB" },
          }),
        });

        await waitFor(() => {
          expect(row("settings-benchmark-city").getByText("London, GB")).toBeTruthy();
        });
        expect(screen.queryByTestId("settings-prices-checked")).toBeNull();
        expect(screen.queryByText(/PPAC/)).toBeNull();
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

  describe("About", () => {
    const ABOUT_ROWS = [
      ["Star Octane on GitHub", "https://github.com/Avilash2001/octane"],
      ["Follow on GitHub", "https://github.com/Avilash2001"],
      ["avilash.org", "https://avilash.org"],
      ["Report a bug or share an idea", "https://github.com/Avilash2001/octane/issues/new/choose"],
      ["Contribute", "https://github.com/Avilash2001/octane"],
      ["Privacy policy", "https://octane.avilash.org/privacy"],
    ] as const;

    beforeEach(() => {
      jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    });

    it("sits between App and Danger Zone", async () => {
      await renderWithStore(<SettingsScreen />);

      const sections = screen.getAllByRole("header").map((header) => header.props.children);
      expect(sections.slice(-3)).toEqual(["App", "About", "Danger Zone"]);
    });

    it("lists its six rows in order", async () => {
      await renderWithStore(<SettingsScreen />);

      const rows = screen.getAllByTestId(/^settings-about-/);
      expect(rows.map((r) => within(r).getAllByText(/./)[0]!.props.children)).toEqual(
        ABOUT_ROWS.map(([label]) => label)
      );
    });

    it.each(ABOUT_ROWS)("opens %s in the browser", async (label, url) => {
      await renderWithStore(<SettingsScreen />);

      await fireEvent.press(
        screen.getByRole("button", { name: new RegExp(`^${label.replace(".", "\\.")}\\.`) })
      );

      expect(Linking.openURL).toHaveBeenCalledTimes(1);
      expect(Linking.openURL).toHaveBeenCalledWith(url);
    });

    it("shows the link to copy when the browser won't open", async () => {
      jest.mocked(Linking.openURL).mockRejectedValue(new Error("No app handles this URL"));
      await renderWithStore(<SettingsScreen />);
      expect(screen.queryByTestId("settings-about-fallback")).toBeNull();

      await fireEvent.press(
        screen.getByRole("button", { name: /^Report a bug or share an idea\./ })
      );

      const fallback = await screen.findByTestId("settings-about-fallback");
      expect(fallback).toHaveTextContent(/Couldn't open your browser/);
      const link = within(fallback).getByText(
        "https://github.com/Avilash2001/octane/issues/new/choose"
      );
      expect(link.props.selectable).toBe(true);
    });

    it("offers no tip, donation or payment link", async () => {
      await renderWithStore(<SettingsScreen />);

      const moneyWords = /coffee|\btips?\b|donat|sponsor|patreon|ko-?fi|paypal|\bpay\b/i;
      expect(screen.queryAllByText(moneyWords)).toEqual([]);
      expect(screen.queryAllByRole("button", { name: moneyWords })).toEqual([]);
    });

    it("invites contributions", async () => {
      await renderWithStore(<SettingsScreen />);

      expect(
        row("settings-about-contribute").getByText(
          "Octane is open source. Pull requests are welcome."
        )
      ).toBeTruthy();
    });
  });

  describe("Erase Data", () => {
    const SECOND_VEHICLE: Vehicle = {
      ...VEHICLE,
      id: "veh-2",
      name: "Himalayan 450",
      createdAt: "2026-01-02T00:00:00.000Z",
    };

    /** Two Vehicles with three Fill-Ups between them, and settings to keep. */
    function garageWithData() {
      return createMemoryStorageAdapter({
        vehicles: [VEHICLE, SECOND_VEHICLE],
        fillUps: [
          fillUp("fill-1", "veh-1"),
          fillUp("fill-2", "veh-1", { odometer: 1400 }),
          fillUp("fill-3", "veh-2"),
        ],
        meta: {
          active_vehicle_id: "veh-2",
          benchmark_city: "Pune",
          "last_synced_at:user-123": "2026-04-01T00:00:00.000Z",
        },
      });
    }

    async function pressEraseData() {
      await fireEvent.press(
        await screen.findByRole("button", { name: /^Erase Data/ })
      );
    }

    it("sits in a danger zone, signed out as well as signed in", async () => {
      await renderWithStore(<SettingsScreen />);

      expect(screen.getByRole("header", { name: "Danger Zone" })).toBeTruthy();
      expect(row("settings-erase-data").getByText("Erase Data")).toBeTruthy();
    });

    it("confirms with the counts and that it can't be undone", async () => {
      await renderWithStore(<SettingsScreen />, { storage: garageWithData() });

      await pressEraseData();

      expect(Alert.alert).toHaveBeenCalledTimes(1);
      const [title, message, buttons] = jest.mocked(Alert.alert).mock.calls[0]!;
      expect(title).toBe("Erase 2 Vehicles and 3 Fill-Ups?");
      expect(message).toContain("This can't be undone.");
      expect(message).not.toContain("cloud");
      expect((buttons as AlertButton[]).map((b) => [b.text, b.style])).toEqual([
        ["Cancel", "cancel"],
        ["Erase", "destructive"],
      ]);
    });

    it("counts a single Vehicle and Fill-Up in the singular", async () => {
      await renderWithStore(<SettingsScreen />, {
        storage: createMemoryStorageAdapter({
          vehicles: [VEHICLE],
          fillUps: [fillUp("fill-1", "veh-1")],
        }),
      });

      await pressEraseData();

      expect(jest.mocked(Alert.alert).mock.calls[0]![0]).toBe(
        "Erase 1 Vehicle and 1 Fill-Up?"
      );
    });

    it("erases nothing when cancelled", async () => {
      const storage = garageWithData();
      await renderWithStore(<SettingsScreen />, { storage });

      await pressEraseData();
      await pressAlertButton("Cancel");

      expect(await storage.loadAllVehicles()).toHaveLength(2);
      expect(await storage.loadAllFillUps()).toHaveLength(3);
      expect(await storage.getMetaValue("active_vehicle_id")).toBe("veh-2");
      expect(router.dismissTo).not.toHaveBeenCalled();
    });

    it("erases every Vehicle and Fill-Up, keeps the settings, and lands on Club Welcome", async () => {
      const storage = garageWithData();
      await renderWithStore(
        <>
          <OverviewScreen />
          <SettingsScreen />
        </>,
        { storage }
      );
      await screen.findByTestId("vehicle-pass-carousel");

      await pressEraseData();
      await pressAlertButton("Erase");

      await waitFor(() => {
        expect(screen.getByText("Every drop, measured in precision.")).toBeTruthy();
      });
      expect(screen.queryByTestId("vehicle-pass-carousel")).toBeNull();
      expect(router.dismissTo).toHaveBeenCalledWith("/(tabs)");

      expect(await storage.loadAllVehicles()).toEqual([]);
      expect(await storage.loadAllFillUps()).toEqual([]);
      expect(await storage.getMetaValue("active_vehicle_id")).toBeNull();
      expect(await storage.getMetaValue("benchmark_city")).toBe("Pune");
      expect(await storage.getMetaValue("last_synced_at:user-123")).toBe(
        "2026-04-01T00:00:00.000Z"
      );
      expect(row("settings-benchmark-city").getByText("Pune, IN")).toBeTruthy();
    });

    it("removes the Sample Garage too", async () => {
      const sample = buildSampleGarage();
      const storage = createMemoryStorageAdapter(sample);
      await renderWithStore(<SettingsScreen />, { storage });

      await pressEraseData();
      expect(jest.mocked(Alert.alert).mock.calls[0]![0]).toBe(
        `Erase ${sample.vehicles.length} Vehicles and ${sample.fillUps.length} Fill-Ups?`
      );
      await pressAlertButton("Erase");

      await waitFor(() => {
        expect(router.dismissTo).toHaveBeenCalledWith("/(tabs)");
      });
      expect(await storage.loadAllVehicles()).toEqual([]);
      expect(await storage.loadAllFillUps()).toEqual([]);
    });

    describe("Scan's device-only state", () => {
      const LAYOUT_KEYS = ["scan:dashboard_layout:veh-1", "scan:dashboard_layout:veh-2"];

      function garageWithLayouts() {
        const storage = garageWithData();
        for (const key of LAYOUT_KEYS) void storage.setMetaValue(key, '{"odometer":[0,0,1,1]}');
        return storage;
      }

      /** Takes a Pump Photo on Log Fill-Up, which starts a Fill-Up Draft. */
      async function startDraft() {
        await fireEvent.press(await screen.findByTestId("scan-slot-pump"));
        await fireEvent.press(await screen.findByTestId("scan-shutter"));
        await screen.findByTestId("scan-slot-pump-thumbnail");
        expect(screen.getByRole("button", { name: "Discard Fill-Up Draft" })).toBeTruthy();
      }

      it("is erased by Erase Data: the Fill-Up Draft, its photos and every Dashboard Layout", async () => {
        const storage = garageWithLayouts();
        const port = createFakeScanPort({
          frames: [pumpFrame({ amount: "500.00", volume: "4.48", rate: "111.68" })],
        });
        await renderWithStore(
          <>
            <AddFillUpScreen />
            <SettingsScreen />
          </>,
          { storage, scanPort: port }
        );
        await startDraft();
        expect(port.livePhotos()).toHaveLength(1);

        await pressEraseData();
        await pressAlertButton("Erase");

        await waitFor(() => {
          expect(router.dismissTo).toHaveBeenCalledWith("/(tabs)");
        });
        expect(screen.queryByRole("button", { name: "Discard Fill-Up Draft" })).toBeNull();
        expect(port.livePhotos()).toEqual([]);
        expect(await storage.getMetaValue(FILL_UP_DRAFT_META_KEY)).toBeFalsy();
        for (const key of LAYOUT_KEYS) {
          expect(await storage.getMetaValue(key)).toBeNull();
        }
      });

      it("is kept when signing out", async () => {
        const storage = garageWithLayouts();
        const port = createFakeScanPort({
          frames: [pumpFrame({ amount: "500.00", volume: "4.48", rate: "111.68" })],
        });
        await renderWithStore(
          <>
            <AddFillUpScreen />
            <SyncProfileScreen />
          </>,
          { storage, scanPort: port, signedInAs: "driver@octane.app" }
        );
        await startDraft();

        await fireEvent.press(
          await screen.findByRole("button", { name: "Sign Out (Keep Local Data)" })
        );
        await screen.findByRole("button", { name: "Sign In & Enable Sync" });

        expect(screen.getByRole("button", { name: "Discard Fill-Up Draft" })).toBeTruthy();
        expect(port.livePhotos()).toHaveLength(1);
        expect(await storage.getMetaValue(FILL_UP_DRAFT_META_KEY)).toBeTruthy();
        for (const key of LAYOUT_KEYS) {
          expect(await storage.getMetaValue(key)).toBe('{"odometer":[0,0,1,1]}');
        }
      });
    });

    describe("signed in", () => {
      const EMAIL = "driver@octane.app";

      async function renderSignedIn(
        storage: OctaneStorageAdapter,
        supabase = fakeSignedInSupabase(EMAIL)
      ) {
        await renderWithStore(
          <>
            <OverviewScreen />
            <SettingsScreen />
          </>,
          { signedInAs: EMAIL, storage, supabase }
        );
        await waitFor(() => {
          expect(row("settings-sync-profile").getByText("Signed in")).toBeTruthy();
        });
        return supabase;
      }

      it("says the cloud and the other phones are erased too", async () => {
        await renderSignedIn(garageWithData());

        expect(
          screen.getByRole("button", {
            name: "Erase Data: remove every Vehicle and Fill-Up from this phone and the cloud",
          })
        ).toBeTruthy();
        await pressEraseData();

        const [title, message] = jest.mocked(Alert.alert).mock.calls[0]!;
        expect(title).toBe("Erase 2 Vehicles and 3 Fill-Ups?");
        expect(message).toContain("from this phone and the cloud");
        expect(message).toContain("from your other phones when they next sync");
        expect(message).toContain("You stay signed in");
        expect(message).toContain("This can't be undone.");
        expect(message).not.toContain("Sync Now brings it back");
      });

      it("erases the cloud, then this phone, records the Erase Point, and stays signed in", async () => {
        const storage = garageWithData();
        const supabase = await renderSignedIn(storage);

        await pressEraseData();
        await pressAlertButton("Erase");

        await waitFor(() => {
          expect(screen.getByText("Every drop, measured in precision.")).toBeTruthy();
        });
        expect(router.dismissTo).toHaveBeenCalledWith("/(tabs)");
        expect(supabase.rpc).toHaveBeenCalledTimes(1);
        expect(supabase.rpc).toHaveBeenCalledWith("erase_data");
        expect(await storage.loadAllVehicles()).toEqual([]);
        expect(await storage.loadAllFillUps()).toEqual([]);
        expect(await storage.getMetaValue("handled_erase_point:user-123")).toBe(ERASE_POINT);
        expect(await storage.getMetaValue("benchmark_city")).toBe("Pune");
        expect(supabase.auth.signOut).not.toHaveBeenCalled();
        expect(row("settings-sync-profile").getByText("Signed in")).toBeTruthy();
      });

      it("touches nothing on this phone until the cloud erase has landed", async () => {
        const storage = garageWithData();
        const supabase = fakeSignedInSupabase(EMAIL);
        let cloudErased!: () => void;
        supabase.rpc.mockImplementation(
          () =>
            new Promise<RpcResult>((resolve) => {
              cloudErased = () => resolve({ data: ERASE_POINT, error: null });
            })
        );
        await renderSignedIn(storage, supabase);

        await pressEraseData();
        await pressAlertButton("Erase");
        await waitFor(() => {
          expect(supabase.rpc).toHaveBeenCalledTimes(1);
        });

        expect(row("settings-erase-data").getByText("Erasing…")).toBeTruthy();
        expect(await storage.loadAllVehicles()).toHaveLength(2);
        expect(screen.getByTestId("vehicle-pass-carousel")).toBeTruthy();

        await act(async () => cloudErased());

        await waitFor(() => {
          expect(router.dismissTo).toHaveBeenCalledWith("/(tabs)");
        });
        expect(await storage.loadAllVehicles()).toEqual([]);
      });

      it.each([
        [
          "offline",
          async (): Promise<RpcResult> => {
            throw new TypeError("Network request failed");
          },
        ],
        [
          "the cloud returns an error",
          async (): Promise<RpcResult> => ({
            data: null,
            error: { message: "permission denied for function erase_data" },
          }),
        ],
      ])("erases nothing anywhere when %s", async (_case, respond) => {
        const storage = garageWithData();
        const supabase = fakeSignedInSupabase(EMAIL);
        supabase.rpc.mockImplementation(respond);
        await renderSignedIn(storage, supabase);

        await pressEraseData();
        await pressAlertButton("Erase");

        await waitFor(() => {
          expect(Alert.alert).toHaveBeenLastCalledWith(
            "Couldn't erase data",
            "Couldn't reach the cloud. Nothing was erased."
          );
        });
        expect(router.dismissTo).not.toHaveBeenCalled();
        expect(await storage.loadAllVehicles()).toHaveLength(2);
        expect(await storage.loadAllFillUps()).toHaveLength(3);
        expect(await storage.getMetaValue("active_vehicle_id")).toBe("veh-2");
        expect(await storage.getMetaValue("handled_erase_point:user-123")).toBeNull();
        expect(screen.getByTestId("vehicle-pass-carousel")).toBeTruthy();
        expect(
          row("settings-erase-data").getByText(
            "Remove every Vehicle and Fill-Up from this phone and the cloud"
          )
        ).toBeTruthy();
      });

      it("says the cloud was erased when only this phone's erase fails", async () => {
        const storage = garageWithData();
        storage.eraseAll = jest.fn(async () => {
          throw new Error("Disk full");
        });
        const supabase = await renderSignedIn(storage);

        await pressEraseData();
        await pressAlertButton("Erase");

        await waitFor(() => {
          expect(Alert.alert).toHaveBeenLastCalledWith(
            "Couldn't erase data",
            "Your cloud data was erased, but this phone's wasn't (Disk full). Try again."
          );
        });
        expect(supabase.rpc).toHaveBeenCalledTimes(1);
        expect(router.dismissTo).not.toHaveBeenCalled();
        // Left unhandled, so the next sync still applies the Erase Point here.
        expect(await storage.getMetaValue("handled_erase_point:user-123")).toBeNull();
      });
    });

    it("erases this phone only when signed out of a configured Sync Profile", async () => {
      const storage = garageWithData();
      const supabase = fakeSignedInSupabase("driver@octane.app");
      supabase.auth.getSession.mockResolvedValue({ data: { session: null } } as never);
      await renderWithStore(<SettingsScreen />, { storage, supabase });
      await waitFor(() => {
        expect(row("settings-sync-profile").getByText("Signed out")).toBeTruthy();
      });

      await pressEraseData();
      expect(jest.mocked(Alert.alert).mock.calls[0]![1]).not.toContain("cloud");
      await pressAlertButton("Erase");

      await waitFor(() => {
        expect(router.dismissTo).toHaveBeenCalledWith("/(tabs)");
      });
      expect(supabase.rpc).not.toHaveBeenCalled();
      expect(await storage.loadAllVehicles()).toEqual([]);
      expect(await storage.getMetaValue("handled_erase_point:user-123")).toBeNull();
    });

    it("keeps the Location Primer answered through an erase and a restart", async () => {
      const storage = createMemoryStorageAdapter({
        vehicles: [VEHICLE],
        fillUps: [fillUp("fill-1", "veh-1")],
        meta: { location_primer_answered: "1" },
      });
      // Location denied and no Benchmark City: only the answered flag keeps the primer away.
      const locationPort = createFixedLocationPort({ status: "denied" });
      const app = await renderWithStore(
        <>
          <OverviewScreen />
          <SettingsScreen />
        </>,
        { storage, locationPort }
      );
      await screen.findByTestId("vehicle-pass-carousel");

      await pressEraseData();
      await pressAlertButton("Erase");
      await waitFor(() => {
        expect(router.dismissTo).toHaveBeenCalledWith("/(tabs)");
      });
      expect(await storage.getMetaValue("location_primer_answered")).toBe("1");

      await app.unmount();
      await renderWithStore(<OverviewScreen />, { storage, locationPort });

      expect(await screen.findByText("Every drop, measured in precision.")).toBeTruthy();
      expect(screen.queryByText("Prices for your city")).toBeNull();
    });

    it("keeps the hand-picked Benchmark City through an erase and a restart", async () => {
      const storage = createMemoryStorageAdapter({
        vehicles: [VEHICLE],
        meta: { benchmark_city: "Pune", location_primer_answered: "1" },
      });
      // Detection would say Mumbai: only the saved hand-picked city shows Pune.
      const app = await renderWithStore(<SettingsScreen />, { storage, city: "Mumbai" });
      await waitFor(() => {
        expect(row("settings-benchmark-city").getByText("Pune, IN")).toBeTruthy();
      });

      await pressEraseData();
      await pressAlertButton("Erase");
      await waitFor(() => {
        expect(router.dismissTo).toHaveBeenCalledWith("/(tabs)");
      });
      expect(await storage.getMetaValue("benchmark_city")).toBe("Pune");

      await app.unmount();
      await renderWithStore(<SettingsScreen />, { storage, city: "Mumbai" });

      await waitFor(() => {
        expect(row("settings-benchmark-city").getByText("Pune, IN")).toBeTruthy();
      });
    });

    it("erases nothing while Sync Now is still running", async () => {
      const storage = garageWithData();
      let finishSync!: () => void;
      const syncRunner = jest.fn(
        () =>
          new Promise<{ syncedAt: string }>((resolve) => {
            finishSync = () => resolve({ syncedAt: "2026-05-01T00:00:00.000Z" });
          })
      );
      await render(
        <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
          <OctaneStoreProvider
            storage={storage}
            supabaseClient={fakeSignedInSupabase("driver@octane.app") as never}
            supabaseConfigured
            syncRunner={syncRunner as never}
            locationPort={createFixedLocationPort({})}
            bundledRateSheet={RATE_SHEET_10_DEC}
          >
            <SyncProfileScreen />
            <SettingsScreen />
          </OctaneStoreProvider>
        </SafeAreaProvider>
      );
      await fireEvent.press(await screen.findByRole("button", { name: "Sync Now" }));
      await waitFor(() => {
        expect(syncRunner).toHaveBeenCalledTimes(1);
      });

      await pressEraseData();
      await pressAlertButton("Erase");

      await waitFor(() => {
        expect(Alert.alert).toHaveBeenLastCalledWith(
          "Couldn't erase data",
          "Wait for Sync Now to finish, then try again."
        );
      });
      expect(await storage.loadAllVehicles()).toHaveLength(2);
      expect(router.dismissTo).not.toHaveBeenCalled();
      await act(async () => finishSync());
    });

    it("says so and stays put when erasing fails", async () => {
      const storage = garageWithData();
      storage.eraseAll = jest.fn(async () => {
        throw new Error("Disk full");
      });
      await renderWithStore(<SettingsScreen />, { storage });

      await pressEraseData();
      await pressAlertButton("Erase");

      await waitFor(() => {
        expect(Alert.alert).toHaveBeenLastCalledWith("Couldn't erase data", "Disk full");
      });
      expect(router.dismissTo).not.toHaveBeenCalled();
      expect(await storage.loadAllVehicles()).toHaveLength(2);
    });

    it("has nothing to confirm with an empty garage", async () => {
      await renderWithStore(<SettingsScreen />, {
        storage: createMemoryStorageAdapter(),
      });

      await waitFor(() => {
        expect(
          row("settings-erase-data").getByText("Nothing on this phone to erase")
        ).toBeTruthy();
      });
      expect(screen.queryByRole("button", { name: /^Erase Data/ })).toBeNull();
    });
  });
});
