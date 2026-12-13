import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { useSegments } from "expo-router";
import React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import SettingsScreen from "../app/settings";
import { UpdatePill } from "../components/update-pill";
import { createFixedLocationPort } from "../services/location-port";
import {
  createMemoryStorageAdapter,
  type OctaneStorageAdapter,
} from "../services/storage-shared";
import {
  createFakeUpdater,
  UpdateDeclinedError,
  type UpdateKind,
  type UpdaterPort,
} from "../services/updater-port";
import { OctaneStoreProvider } from "../state/octane-store";

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const PILL_NAME = "Update ready. Restart to update";

function tree(
  ui: React.ReactElement,
  updater: UpdaterPort,
  storage: OctaneStorageAdapter = createMemoryStorageAdapter()
) {
  return (
    <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
      <OctaneStoreProvider
        storage={storage}
        supabaseClient={null}
        supabaseConfigured={false}
        locationPort={createFixedLocationPort({
          location: { countryCode: "IN", regionLabel: "Pune, IN" },
        })}
        updater={updater}
      >
        {ui}
      </OctaneStoreProvider>
    </SafeAreaProvider>
  );
}

async function renderWithUpdater(
  ui: React.ReactElement,
  updater: UpdaterPort,
  storage?: OctaneStorageAdapter
) {
  return render(tree(ui, updater, storage));
}

/** A check the test finishes by hand, to see the lifecycle in between. */
function controlledUpdater() {
  let finish: (kind: UpdateKind | null) => void = () => {};
  let fail: (err: Error) => void = () => {};
  let startDownload: () => void = () => {};
  const apply = jest.fn(async (_kind: UpdateKind) => {});
  const check = jest.fn(
    (onDownloading: () => void) =>
      new Promise<UpdateKind | null>((resolve, reject) => {
        finish = resolve;
        fail = reject;
        startDownload = onDownloading;
      })
  );
  const updater: UpdaterPort = {
    supported: true,
    currentVersion: () => "0.3.0",
    check,
    apply,
  };
  return {
    updater,
    check,
    apply,
    finish: (kind: UpdateKind | null) => act(async () => finish(kind)),
    fail: (err: Error) => act(async () => fail(err)),
    startDownload: () => act(async () => startDownload()),
  };
}

function updateRow() {
  return within(screen.getByTestId("settings-check-update"));
}

describe("In-app updates", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useSegments).mockReturnValue(["(tabs)"] as never);
  });

  describe("the launch check", () => {
    it("checks once, quietly, after the store has hydrated", async () => {
      let hydrate: () => void = () => {};
      const gate = new Promise<void>((resolve) => {
        hydrate = resolve;
      });
      const memory = createMemoryStorageAdapter();
      const storage: OctaneStorageAdapter = {
        ...memory,
        loadAllVehicles: async () => {
          await gate;
          return memory.loadAllVehicles();
        },
      };
      const updater = createFakeUpdater({ outcomes: [null] });

      await renderWithUpdater(<UpdatePill />, updater, storage);
      expect(updater.checkCount).toBe(0);

      await act(async () => hydrate());
      await waitFor(() => expect(updater.checkCount).toBe(1));
    });

    it("does not check again when the app remounts without a cold start", async () => {
      const updater = createFakeUpdater({ outcomes: [null] });
      const { unmount } = await renderWithUpdater(<UpdatePill />, updater);
      await waitFor(() => expect(updater.checkCount).toBe(1));
      await unmount();

      await renderWithUpdater(<UpdatePill />, updater);
      await act(async () => {});

      expect(updater.checkCount).toBe(1);
    });

    it("fails quietly: no pill and no error when the check fails", async () => {
      const updater = createFakeUpdater({ outcomes: [new Error("offline")] });

      await renderWithUpdater(<UpdatePill />, updater);
      await waitFor(() => expect(updater.checkCount).toBe(1));

      expect(screen.queryByRole("button", { name: PILL_NAME })).toBeNull();
      expect(screen.queryByText(/Couldn't/)).toBeNull();
    });

    it("never checks where updates are unsupported (web)", async () => {
      const updater = createFakeUpdater({ supported: false, outcomes: ["ota"] });

      await renderWithUpdater(<UpdatePill />, updater);
      await act(async () => {});

      expect(updater.checkCount).toBe(0);
      expect(screen.queryByRole("button", { name: PILL_NAME })).toBeNull();
    });
  });

  describe("the Update ready pill", () => {
    it("shows once an update is ready", async () => {
      await renderWithUpdater(
        <UpdatePill />,
        createFakeUpdater({ outcomes: ["ota"] })
      );

      const pill = await screen.findByRole("button", { name: PILL_NAME });
      expect(pill).toHaveTextContent("Update ready · Restart");
    });

    it("stays away when the phone is up to date", async () => {
      const updater = createFakeUpdater({ outcomes: [null] });
      await renderWithUpdater(<UpdatePill />, updater);
      await waitFor(() => expect(updater.checkCount).toBe(1));

      expect(screen.queryByRole("button", { name: PILL_NAME })).toBeNull();
    });

    it("stays away while the update is still downloading", async () => {
      const control = controlledUpdater();
      await renderWithUpdater(<UpdatePill />, control.updater);
      await waitFor(() => expect(control.check).toHaveBeenCalledTimes(1));

      await control.startDownload();
      expect(screen.queryByRole("button", { name: PILL_NAME })).toBeNull();

      await control.finish("ota");
      expect(screen.getByRole("button", { name: PILL_NAME })).toBeTruthy();
    });

    it("restarts into the update when tapped", async () => {
      const updater = createFakeUpdater({ outcomes: ["ota"] });
      await renderWithUpdater(<UpdatePill />, updater);

      await fireEvent.press(await screen.findByRole("button", { name: PILL_NAME }));

      expect(updater.applied).toEqual(["ota"]);
    });

    it("is hidden while a sheet is open, and comes back when it closes", async () => {
      const updater = createFakeUpdater({ outcomes: ["ota"] });
      const view = await renderWithUpdater(<UpdatePill />, updater);
      await screen.findByRole("button", { name: PILL_NAME });

      jest.mocked(useSegments).mockReturnValue(["add-fillup"] as never);
      await view.rerender(tree(<UpdatePill />, updater));
      expect(screen.queryByRole("button", { name: PILL_NAME })).toBeNull();
      expect(updater.applied).toEqual([]);

      jest.mocked(useSegments).mockReturnValue(["(tabs)", "garage"] as never);
      await view.rerender(tree(<UpdatePill />, updater));
      expect(screen.getByRole("button", { name: PILL_NAME })).toBeTruthy();
    });

    it("hides for the rest of the session when dismissed, without restarting", async () => {
      const updater = createFakeUpdater({ outcomes: ["ota"] });
      const view = await renderWithUpdater(<UpdatePill />, updater);
      await screen.findByRole("button", { name: PILL_NAME });

      await fireEvent.press(screen.getByRole("button", { name: "Dismiss update" }));
      expect(screen.queryByRole("button", { name: PILL_NAME })).toBeNull();

      // Switching tabs or opening and closing a sheet doesn't bring it back.
      jest.mocked(useSegments).mockReturnValue(["settings"] as never);
      await view.rerender(tree(<UpdatePill />, updater));
      jest.mocked(useSegments).mockReturnValue(["(tabs)", "analytics"] as never);
      await view.rerender(tree(<UpdatePill />, updater));

      expect(screen.queryByRole("button", { name: PILL_NAME })).toBeNull();
      expect(updater.applied).toEqual([]);
    });
  });

  describe("Settings", () => {
    beforeEach(() => {
      jest.mocked(useSegments).mockReturnValue(["settings"] as never);
    });

    it("shows the version the updater reports", async () => {
      await renderWithUpdater(
        <SettingsScreen />,
        createFakeUpdater({ version: "0.3.0 · 1a2b3c4d" })
      );

      expect(
        within(screen.getByTestId("settings-app-version")).getByText("0.3.0 · 1a2b3c4d")
      ).toBeTruthy();
    });

    it("has no update row where updates are unsupported (web)", async () => {
      await renderWithUpdater(
        <SettingsScreen />,
        createFakeUpdater({ supported: false })
      );

      expect(screen.getByTestId("settings-app-version")).toBeTruthy();
      expect(screen.queryByTestId("settings-check-update")).toBeNull();
      expect(screen.queryByText("Check for update")).toBeNull();
    });

    it("reports \"You're up to date\" after checking", async () => {
      // The quiet launch check fails, so Settings starts with nothing to report.
      const updater = createFakeUpdater({ outcomes: [new Error("offline"), null] });
      await renderWithUpdater(<SettingsScreen />, updater);
      await waitFor(() => expect(updater.checkCount).toBe(1));
      expect(updateRow().queryByText("You're up to date")).toBeNull();

      await fireEvent.press(screen.getByRole("button", { name: /Check for update/ }));

      await waitFor(() => {
        expect(updateRow().getByText("You're up to date")).toBeTruthy();
      });
      expect(updater.checkCount).toBe(2);
    });

    it("shows progress while checking and downloading, then that the update is ready", async () => {
      const control = controlledUpdater();
      await renderWithUpdater(<SettingsScreen />, control.updater);
      await waitFor(() => expect(control.check).toHaveBeenCalledTimes(1));
      // Settings shows the launch check's progress too.
      expect(updateRow().getByText("Checking for update…")).toBeTruthy();

      await control.startDownload();
      expect(updateRow().getByText("Downloading update…")).toBeTruthy();

      await control.finish("ota");
      expect(updateRow().getByText("Update ready")).toBeTruthy();
      expect(updateRow().getByText("Close Settings, then tap Restart")).toBeTruthy();
      // Never restarts while the Settings sheet is open.
      expect(control.apply).not.toHaveBeenCalled();
      expect(screen.queryByRole("button", { name: /Check for update/ })).toBeNull();
    });

    it("says plainly when the check fails, and lets the user try again", async () => {
      const updater = createFakeUpdater({
        outcomes: [null, new Error("offline"), "ota"],
      });
      await renderWithUpdater(<SettingsScreen />, updater);
      await waitFor(() => {
        expect(updateRow().getByText("You're up to date")).toBeTruthy();
      });

      await fireEvent.press(screen.getByRole("button", { name: /Check for update/ }));
      await waitFor(() => {
        expect(
          updateRow().getByText("Couldn't check for updates. Try again later.")
        ).toBeTruthy();
      });

      await fireEvent.press(screen.getByRole("button", { name: /Check for update/ }));
      await waitFor(() => {
        expect(updateRow().getByText("Update ready")).toBeTruthy();
      });
      expect(updater.applied).toEqual([]);
    });

    it("offers no second check while one is running", async () => {
      const control = controlledUpdater();
      await renderWithUpdater(<SettingsScreen />, control.updater);
      await waitFor(() => expect(control.check).toHaveBeenCalledTimes(1));
      expect(screen.queryByRole("button", { name: /Check for update/ })).toBeNull();

      await control.finish(null);
      await fireEvent.press(screen.getByRole("button", { name: /Check for update/ }));

      expect(screen.queryByRole("button", { name: /Check for update/ })).toBeNull();
      expect(control.check).toHaveBeenCalledTimes(2);
    });

    it("says a dismissed update installs on the next start", async () => {
      jest.mocked(useSegments).mockReturnValue(["(tabs)"] as never);
      const updater = createFakeUpdater({ outcomes: ["ota"] });
      await renderWithUpdater(
        <>
          <UpdatePill />
          <SettingsScreen />
        </>,
        updater
      );
      await fireEvent.press(await screen.findByRole("button", { name: "Dismiss update" }));

      expect(updateRow().getByText("Update ready")).toBeTruthy();
      expect(updateRow().getByText("Installs the next time Octane starts")).toBeTruthy();
    });
  });

  describe("a new store build through Google Play", () => {
    it("shows the same pill once Play has downloaded it, and tapping completes it", async () => {
      const updater = createFakeUpdater({ outcomes: ["store"] });
      await renderWithUpdater(<UpdatePill />, updater);

      const pill = await screen.findByRole("button", { name: PILL_NAME });
      expect(pill).toHaveTextContent("Update ready · Restart");

      await fireEvent.press(pill);
      expect(updater.applied).toEqual(["store"]);
    });

    it("shows Play's download progress in Settings like an OTA update", async () => {
      jest.mocked(useSegments).mockReturnValue(["settings"] as never);
      const control = controlledUpdater();
      await renderWithUpdater(<SettingsScreen />, control.updater);
      await waitFor(() => expect(control.check).toHaveBeenCalledTimes(1));

      await control.startDownload();
      expect(updateRow().getByText("Downloading update…")).toBeTruthy();

      await control.finish("store");
      expect(updateRow().getByText("Update ready")).toBeTruthy();
      expect(updateRow().getByText("Close Settings, then tap Restart")).toBeTruthy();
      expect(control.apply).not.toHaveBeenCalled();
    });

    it("says a dismissed Play update is offered again on the next start", async () => {
      const updater = createFakeUpdater({ outcomes: ["store"] });
      await renderWithUpdater(
        <>
          <UpdatePill />
          <SettingsScreen />
        </>,
        updater
      );
      await fireEvent.press(await screen.findByRole("button", { name: "Dismiss update" }));

      expect(screen.queryByRole("button", { name: PILL_NAME })).toBeNull();
      expect(updateRow().getByText("Update ready")).toBeTruthy();
      expect(
        updateRow().getByText("Offered again the next time Octane starts")
      ).toBeTruthy();
      expect(updater.applied).toEqual([]);
    });

    it("leaves nothing to report when the user declines Play's prompt at launch", async () => {
      jest.mocked(useSegments).mockReturnValue(["settings"] as never);
      const updater = createFakeUpdater({ outcomes: [new UpdateDeclinedError()] });
      await renderWithUpdater(
        <>
          <UpdatePill />
          <SettingsScreen />
        </>,
        updater
      );
      await waitFor(() => expect(updater.checkCount).toBe(1));

      expect(screen.queryByRole("button", { name: PILL_NAME })).toBeNull();
      expect(updateRow().getByText("Check for update")).toBeTruthy();
      expect(updateRow().queryByText("You're up to date")).toBeNull();
    });

    it("neither errors nor claims up to date when the user declines from Settings", async () => {
      jest.mocked(useSegments).mockReturnValue(["settings"] as never);
      const updater = createFakeUpdater({
        outcomes: [null, new UpdateDeclinedError(), "store"],
      });
      await renderWithUpdater(<SettingsScreen />, updater);
      await waitFor(() => {
        expect(updateRow().getByText("You're up to date")).toBeTruthy();
      });

      await fireEvent.press(screen.getByRole("button", { name: /Check for update/ }));
      await waitFor(() => expect(updater.checkCount).toBe(2));
      expect(updateRow().queryByText("You're up to date")).toBeNull();
      expect(updateRow().queryByText(/Couldn't check/)).toBeNull();

      // The next prompt offers it again.
      await fireEvent.press(screen.getByRole("button", { name: /Check for update/ }));
      await waitFor(() => {
        expect(updateRow().getByText("Update ready")).toBeTruthy();
      });
    });
  });
});
