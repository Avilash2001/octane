import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { FillUp, Vehicle } from "@octane/core";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import React from "react";
import { Alert } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import OverviewScreen from "../app/(tabs)/index";
import DeleteAccountScreen from "../app/delete-account";
import SettingsScreen from "../app/settings";
import SyncProfileScreen from "../app/sync-profile";
import { createFixedLocationPort } from "../services/location-port";
import {
  createMemoryStorageAdapter,
  type OctaneStorageAdapter,
} from "../services/storage-shared";
import { OctaneStoreProvider } from "../state/octane-store";

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { version: "0.3.0" }, nativeAppVersion: null },
}));

const EMAIL = "driver@octane.app";
const PASSWORD = "correct horse";
const DELETED_ELSEWHERE = "Your Sync Profile was deleted from another device.";
/** A Dashboard Layout: Scan's device-only state, which only Erase Data clears. */
const LAYOUT_KEY = "scan:dashboard_layout:veh-1";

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

const FILL_UP: FillUp = {
  id: "fill-1",
  vehicleId: "veh-1",
  fuelAmount: 30,
  totalCost: 3000,
  odometer: 1000,
  fuelVariant: "petrol_normal",
  loggedAt: "2026-02-01T00:00:00.000Z",
  createdAt: "2026-02-01T00:00:00.000Z",
  updatedAt: "2026-02-01T00:00:00.000Z",
};

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 780 },
  insets: { top: 24, left: 0, right: 0, bottom: 16 },
};

/** The error shapes supabase-js hands back. */
function authError(name: string, status: number, code?: string, message = name) {
  return Object.assign(new Error(message), { name, status, code });
}

type AuthListener = (event: string, session: unknown) => void;

/**
 * A fake Supabase client for a signed-in Sync Profile: password re-auth,
 * Edge Function invoke, the auth listener, and the auth server's view of the
 * user. Like the real client, signing out tells the listener.
 */
function createFakeSupabase() {
  const listeners = new Set<AuthListener>();
  const user = { id: "user-123", email: EMAIL };
  const session = { user };
  const notify = (event: string, next: unknown) => {
    for (const listener of listeners) listener(event, next);
  };

  return {
    auth: {
      getSession: jest.fn(async () => ({ data: { session } })),
      onAuthStateChange: jest.fn((listener: AuthListener) => {
        listeners.add(listener);
        return {
          data: { subscription: { unsubscribe: () => listeners.delete(listener) } },
        };
      }),
      signInWithPassword: jest.fn(
        async ({ email, password }: { email: string; password: string }) => {
          if (email === EMAIL && password === PASSWORD) {
            notify("SIGNED_IN", session);
            return { data: { session, user }, error: null };
          }
          return {
            data: { session: null, user: null },
            error: authError(
              "AuthApiError",
              400,
              "invalid_credentials",
              "Invalid login credentials"
            ),
          };
        }
      ),
      signOut: jest.fn(async (_options?: { scope?: string }) => {
        notify("SIGNED_OUT", null);
        return { error: null };
      }),
      getUser: jest.fn(async (): Promise<{ data: { user: unknown }; error: unknown }> => ({
        data: { user },
        error: null,
      })),
    },
    functions: {
      invoke: jest.fn(
        async (_name: string, _options?: unknown): Promise<{ data: unknown; error: unknown }> => ({
          data: { ok: true },
          error: null,
        })
      ),
    },
    /** The auth client dropped the session on its own, e.g. a refresh was refused. */
    dropSession: () => notify("SIGNED_OUT", null),
  };
}

type FakeSupabase = ReturnType<typeof createFakeSupabase>;

function storageWithData() {
  return createMemoryStorageAdapter({
    vehicles: [VEHICLE],
    fillUps: [FILL_UP],
    meta: { active_vehicle_id: "veh-1", benchmark_city: "Pune", [LAYOUT_KEY]: "{}" },
  });
}

async function renderWithStore(
  ui: React.ReactElement,
  {
    supabase = createFakeSupabase(),
    storage = storageWithData(),
    syncRunner,
  }: {
    supabase?: FakeSupabase | null;
    storage?: OctaneStorageAdapter;
    syncRunner?: jest.Mock;
  } = {}
) {
  await render(
    <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
      <OctaneStoreProvider
        storage={storage}
        supabaseClient={supabase as never}
        supabaseConfigured={Boolean(supabase)}
        syncRunner={syncRunner as never}
        locationPort={createFixedLocationPort({})}
      >
        {ui}
      </OctaneStoreProvider>
    </SafeAreaProvider>
  );
  return { supabase, storage };
}

function row(testID: string) {
  return within(screen.getByTestId(testID));
}

async function enterPassword(password: string) {
  await fireEvent.changeText(await screen.findByLabelText("Password"), password);
}

async function pressDelete() {
  await fireEvent.press(screen.getByRole("button", { name: "Delete Account" }));
}

async function expectLocalDataKept(storage: OctaneStorageAdapter) {
  expect(await storage.loadAllVehicles()).toHaveLength(1);
  expect(await storage.loadAllFillUps()).toHaveLength(1);
  expect(await storage.getMetaValue(LAYOUT_KEY)).toBe("{}");
}

beforeEach(() => {
  jest.clearAllMocks();
  process.env.EXPO_OS = "ios";
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

describe("Delete Account", () => {
  describe("in Settings", () => {
    it("is not offered when signed out", async () => {
      await renderWithStore(<SettingsScreen />, { supabase: null });

      expect(row("settings-erase-data").getByText("Erase Data")).toBeTruthy();
      expect(screen.queryByTestId("settings-delete-account")).toBeNull();
    });

    it("sits after Erase Data in the danger zone when signed in, and opens the confirmation", async () => {
      await renderWithStore(<SettingsScreen />);

      const deleteRow = await screen.findByRole("button", { name: /^Delete Account/ });
      expect(row("settings-delete-account").getByText("Delete Account")).toBeTruthy();

      await fireEvent.press(deleteRow);
      expect(router.push).toHaveBeenCalledWith("/delete-account");
    });
  });

  describe("the confirmation", () => {
    it("names the Sync Profile and ticks “Also erase data on this phone” by default", async () => {
      await renderWithStore(<DeleteAccountScreen />);

      expect(await screen.findByText(EMAIL)).toBeTruthy();
      const checkbox = screen.getByRole("checkbox", { name: "Also erase data on this phone" });
      expect(checkbox).toBeChecked();

      await fireEvent.press(checkbox);
      expect(checkbox).not.toBeChecked();
    });

    it("requires the password, deleting nothing without it", async () => {
      const { supabase, storage } = await renderWithStore(<DeleteAccountScreen />);
      await screen.findByText(EMAIL);

      await pressDelete();

      expect(
        await screen.findByText("Enter your password to delete your Sync Profile.")
      ).toBeTruthy();
      expect(supabase!.auth.signInWithPassword).not.toHaveBeenCalled();
      expect(supabase!.functions.invoke).not.toHaveBeenCalled();
      await expectLocalDataKept(storage);
    });

    it("closes without deleting anything", async () => {
      const { supabase } = await renderWithStore(<DeleteAccountScreen />);

      await fireEvent.press(await screen.findByRole("button", { name: "Close Delete Account" }));

      expect(router.back).toHaveBeenCalledTimes(1);
      expect(supabase!.functions.invoke).not.toHaveBeenCalled();
    });
  });

  describe("a wrong password", () => {
    it("says so, deletes nothing, and lets the user try again", async () => {
      const { supabase, storage } = await renderWithStore(
        <>
          <SettingsScreen />
          <DeleteAccountScreen />
        </>
      );

      await enterPassword("not my password");
      await pressDelete();

      expect(
        await screen.findByText("That password isn't right. Nothing was deleted.")
      ).toBeTruthy();
      expect(supabase!.auth.signInWithPassword).toHaveBeenCalledWith({
        email: EMAIL,
        password: "not my password",
      });
      expect(supabase!.functions.invoke).not.toHaveBeenCalled();
      expect(supabase!.auth.signOut).not.toHaveBeenCalled();
      expect(row("settings-sync-profile").getByText("Signed in")).toBeTruthy();
      await expectLocalDataKept(storage);

      await enterPassword(PASSWORD);
      await pressDelete();

      await waitFor(() => {
        expect(supabase!.functions.invoke).toHaveBeenCalledWith(
          "delete-account",
          expect.objectContaining({ method: "POST" })
        );
      });
      await waitFor(() => {
        expect(router.dismissTo).toHaveBeenCalledWith("/(tabs)");
      });
    });

    it("tells an offline user nothing was deleted", async () => {
      const supabase = createFakeSupabase();
      supabase.auth.signInWithPassword.mockResolvedValueOnce({
        data: { session: null, user: null },
        error: authError("AuthRetryableFetchError", 0, undefined, "Network request failed"),
      } as never);
      const { storage } = await renderWithStore(<DeleteAccountScreen />, { supabase });

      await enterPassword(PASSWORD);
      await pressDelete();

      expect(
        await screen.findByText("Couldn't reach the cloud. Nothing was deleted.")
      ).toBeTruthy();
      expect(supabase.functions.invoke).not.toHaveBeenCalled();
      await expectLocalDataKept(storage);
    });
  });

  describe("success", () => {
    it("with the box ticked, signs out and erases this phone's data", async () => {
      const { supabase, storage } = await renderWithStore(
        <>
          <OverviewScreen />
          <SettingsScreen />
          <DeleteAccountScreen />
        </>
      );
      await screen.findByTestId("vehicle-pass-carousel");

      await enterPassword(PASSWORD);
      await pressDelete();

      await waitFor(() => {
        expect(router.dismissTo).toHaveBeenCalledWith("/(tabs)");
      });
      expect(supabase!.auth.signInWithPassword).toHaveBeenCalledWith({
        email: EMAIL,
        password: PASSWORD,
      });
      expect(supabase!.functions.invoke).toHaveBeenCalledTimes(1);
      expect(supabase!.auth.signOut).toHaveBeenCalledWith({ scope: "local" });

      expect(row("settings-sync-profile").getByText("Signed out")).toBeTruthy();
      expect(screen.queryByTestId("settings-delete-account")).toBeNull();
      expect(screen.getByText("Every drop, measured in precision.")).toBeTruthy();
      expect(await storage.loadAllVehicles()).toEqual([]);
      expect(await storage.loadAllFillUps()).toEqual([]);
      expect(await storage.getMetaValue(LAYOUT_KEY)).toBeNull();
      expect(await storage.getMetaValue("benchmark_city")).toBe("Pune");
      expect(Alert.alert).toHaveBeenCalledWith(
        "Sync Profile deleted",
        expect.stringContaining("this phone's data was erased")
      );
      // Signing itself out is no news from another device.
      expect(screen.queryByText(DELETED_ELSEWHERE)).toBeNull();
    });

    it("with the box unticked, signs out and keeps this phone's data usable", async () => {
      const { supabase, storage } = await renderWithStore(
        <>
          <OverviewScreen />
          <SettingsScreen />
          <DeleteAccountScreen />
        </>
      );
      await screen.findByTestId("vehicle-pass-carousel");

      await fireEvent.press(
        screen.getByRole("checkbox", { name: "Also erase data on this phone" })
      );
      await enterPassword(PASSWORD);
      await pressDelete();

      await waitFor(() => {
        expect(router.dismissTo).toHaveBeenCalledWith("/(tabs)");
      });
      expect(supabase!.functions.invoke).toHaveBeenCalledTimes(1);
      expect(row("settings-sync-profile").getByText("Signed out")).toBeTruthy();
      await expectLocalDataKept(storage);
      expect(screen.getByTestId("vehicle-pass-carousel")).toBeTruthy();
      expect(Alert.alert).toHaveBeenCalledWith(
        "Sync Profile deleted",
        expect.stringContaining("stay on this phone")
      );
    });

    it("still signs out when erasing this phone fails, and points to Erase Data", async () => {
      const storage = storageWithData();
      storage.eraseAll = jest.fn(async () => {
        throw new Error("Disk full");
      });
      const { supabase } = await renderWithStore(
        <>
          <SettingsScreen />
          <DeleteAccountScreen />
        </>,
        { storage }
      );

      await enterPassword(PASSWORD);
      await pressDelete();

      await waitFor(() => {
        expect(router.dismissTo).toHaveBeenCalledWith("/(tabs)");
      });
      expect(supabase!.functions.invoke).toHaveBeenCalledTimes(1);
      expect(row("settings-sync-profile").getByText("Signed out")).toBeTruthy();
      expect(Alert.alert).toHaveBeenCalledWith(
        "Sync Profile deleted",
        expect.stringContaining("Use Erase Data in Settings to try again.")
      );
    });

    it("finishes when the function's answer was lost but the Sync Profile is gone", async () => {
      const supabase = createFakeSupabase();
      supabase.functions.invoke.mockResolvedValueOnce({
        data: null,
        error: Object.assign(new Error("Failed to send a request to the Edge Function"), {
          name: "FunctionsFetchError",
        }),
      });
      supabase.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: authError("AuthApiError", 403, "user_not_found"),
      });
      const { storage } = await renderWithStore(<DeleteAccountScreen />, { supabase });

      await enterPassword(PASSWORD);
      await pressDelete();

      await waitFor(() => {
        expect(router.dismissTo).toHaveBeenCalledWith("/(tabs)");
      });
      expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
      expect(await storage.loadAllVehicles()).toEqual([]);
    });
  });

  describe("a failed deletion", () => {
    it("deletes nothing, stays signed in, and shows an error", async () => {
      const supabase = createFakeSupabase();
      supabase.functions.invoke.mockResolvedValueOnce({
        data: null,
        error: Object.assign(new Error("Edge Function returned a non-2xx status code"), {
          name: "FunctionsHttpError",
        }),
      });
      const { storage } = await renderWithStore(
        <>
          <SettingsScreen />
          <DeleteAccountScreen />
        </>,
        { supabase }
      );

      await enterPassword(PASSWORD);
      await pressDelete();

      expect(
        await screen.findByText(
          "Couldn't delete your Sync Profile. Nothing was deleted. Try again."
        )
      ).toBeTruthy();
      expect(supabase.auth.signOut).not.toHaveBeenCalled();
      expect(router.dismissTo).not.toHaveBeenCalled();
      expect(row("settings-sync-profile").getByText("Signed in")).toBeTruthy();
      await expectLocalDataKept(storage);
    });

    it("treats a function that doesn't confirm the deletion as failed", async () => {
      const supabase = createFakeSupabase();
      supabase.functions.invoke.mockResolvedValueOnce({
        data: { ok: false, error: "delete_failed" },
        error: null,
      });
      const { storage } = await renderWithStore(<DeleteAccountScreen />, { supabase });

      await enterPassword(PASSWORD);
      await pressDelete();

      expect(
        await screen.findByText(
          "Couldn't delete your Sync Profile. Nothing was deleted. Try again."
        )
      ).toBeTruthy();
      expect(supabase.auth.signOut).not.toHaveBeenCalled();
      await expectLocalDataKept(storage);
    });
  });
});

describe("Sync Profile deleted from another device", () => {
  it("signs out when Sync Now finds the Sync Profile gone, keeps local data, and says why", async () => {
    const supabase = createFakeSupabase();
    supabase.auth.getUser.mockResolvedValue({
      data: { user: null },
      error: authError("AuthApiError", 403, "user_not_found"),
    });
    const syncRunner = jest.fn(async () => {
      throw Object.assign(new Error("insert or update violates foreign key constraint"), {
        code: "23503",
      });
    });
    const { storage } = await renderWithStore(
      <>
        <SettingsScreen />
        <SyncProfileScreen />
      </>,
      { supabase, syncRunner }
    );

    await fireEvent.press(await screen.findByRole("button", { name: "Sync Now" }));

    expect(await screen.findAllByText(DELETED_ELSEWHERE)).not.toHaveLength(0);
    expect(row("settings-sync-profile").getByText("Signed out")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign In & Enable Sync" })).toBeTruthy();
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    await expectLocalDataKept(storage);
  });

  it("signs out when the session was revoked, keeps local data, and says why", async () => {
    const supabase = createFakeSupabase();
    const { storage } = await renderWithStore(
      <>
        <SettingsScreen />
        <SyncProfileScreen />
      </>,
      { supabase }
    );
    await screen.findByRole("button", { name: "Sync Now" });

    await act(async () => supabase.dropSession());

    expect(await screen.findAllByText(DELETED_ELSEWHERE)).not.toHaveLength(0);
    expect(row("settings-sync-profile").getByText("Signed out")).toBeTruthy();
    await expectLocalDataKept(storage);
  });

  it("says why at launch when the session was refused while the app was closed", async () => {
    const supabase = createFakeSupabase();
    supabase.auth.getSession.mockResolvedValue({ data: { session: null } } as never);
    const storage = createMemoryStorageAdapter({
      vehicles: [VEHICLE],
      fillUps: [FILL_UP],
      meta: { signed_in_user_id: "user-123", [LAYOUT_KEY]: "{}" },
    });
    await renderWithStore(<SyncProfileScreen />, { supabase, storage });

    expect(await screen.findByText(DELETED_ELSEWHERE)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign In & Enable Sync" })).toBeTruthy();
    await expectLocalDataKept(storage);
    expect(await storage.getMetaValue("signed_in_user_id")).toBe("");
  });

  it("says nothing at launch for a phone that was never signed in", async () => {
    const supabase = createFakeSupabase();
    supabase.auth.getSession.mockResolvedValue({ data: { session: null } } as never);
    await renderWithStore(<SyncProfileScreen />, { supabase });

    await screen.findByRole("button", { name: "Sign In & Enable Sync" });
    expect(screen.queryByText(DELETED_ELSEWHERE)).toBeNull();
  });

  it("lets the user dismiss the notice", async () => {
    const supabase = createFakeSupabase();
    await renderWithStore(<SyncProfileScreen />, { supabase });
    await screen.findByRole("button", { name: "Sync Now" });
    await act(async () => supabase.dropSession());
    await screen.findByText(DELETED_ELSEWHERE);

    await fireEvent.press(screen.getByRole("button", { name: "Dismiss notice" }));

    expect(screen.queryByText(DELETED_ELSEWHERE)).toBeNull();
  });

  it("stays signed in when Sync Now fails because the cloud can't be reached", async () => {
    const supabase = createFakeSupabase();
    supabase.auth.getUser.mockResolvedValue({
      data: { user: null },
      error: authError("AuthRetryableFetchError", 0, undefined, "Network request failed"),
    });
    const syncRunner = jest.fn(async () => {
      throw new Error("Network request failed");
    });
    await renderWithStore(<SyncProfileScreen />, { supabase, syncRunner });

    await fireEvent.press(await screen.findByRole("button", { name: "Sync Now" }));

    expect(await screen.findByText("Network request failed")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sync Now" })).toBeTruthy();
    expect(screen.queryByText(DELETED_ELSEWHERE)).toBeNull();
    expect(supabase.auth.signOut).not.toHaveBeenCalled();
  });

  it("shows no notice when the user signs out on this phone", async () => {
    const supabase = createFakeSupabase();
    await renderWithStore(<SyncProfileScreen />, { supabase });

    await fireEvent.press(
      await screen.findByRole("button", { name: "Sign Out (Keep Local Data)" })
    );

    await screen.findByRole("button", { name: "Sign In & Enable Sync" });
    expect(screen.queryByText(DELETED_ELSEWHERE)).toBeNull();
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
});
