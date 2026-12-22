import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { render } from "@testing-library/react-native";
import React from "react";
import { Platform } from "react-native";
import RootLayout from "../app/_layout";

type SheetOptions = { presentation?: string; sheetAllowedDetents?: number[] };

const mockRoutes = new Map<string, SheetOptions>();

// The real provider renders nothing until the native side reports the insets.
jest.mock("react-native-safe-area-context", () =>
  jest.requireActual<{ default: object }>("react-native-safe-area-context/jest/mock").default
);

jest.mock("expo-font", () => ({ useFonts: () => [true, null] }));

jest.mock("expo-system-ui", () => ({
  setBackgroundColorAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock("expo-router/react-navigation", () => ({
  DarkTheme: { colors: {} },
  ThemeProvider: ({ children }: { children?: React.ReactNode }) => children,
}));

// Only the routes matter here, not the store or the splash around them.
jest.mock("../state/octane-store", () => ({
  OctaneStoreProvider: ({ children }: { children?: React.ReactNode }) => children,
}));
jest.mock("../components/launch-handoff", () => ({ LaunchHandoff: () => null }));

jest.mock("expo-router", () => ({
  Stack: Object.assign(({ children }: { children?: React.ReactNode }) => children, {
    Screen: ({ name, options }: { name: string; options: SheetOptions }) => {
      mockRoutes.set(name, options);
      return null;
    },
  }),
}));

async function detentsOn(os: "android" | "ios") {
  // Not process.env.EXPO_OS: Babel writes that in as "ios" before a test can set it.
  jest.replaceProperty(Platform, "OS", os);
  await render(<RootLayout />);
  return Object.fromEntries(
    [...mockRoutes]
      .filter(([, options]) => options.presentation === "formSheet")
      .map(([name, options]) => [name, options.sheetAllowedDetents])
  );
}

/** Sheets that scroll as a whole: scrolling one on Android also expands it. */
const SCROLLING_SHEETS = {
  "benchmark-selector": [0.7, 1],
  settings: [0.85, 1],
  "sync-profile": [0.85, 1],
  "delete-account": [0.85, 1],
};

describe("Sheet routes", () => {
  beforeEach(() => mockRoutes.clear());
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("opens sheets with a footer button at full height on Android, where a lower detent hides it", async () => {
    expect(await detentsOn("android")).toEqual({
      "add-fillup": [1],
      "edit-fillup": [1],
      "add-vehicle": [1],
      "edit-vehicle": [1],
      ...SCROLLING_SHEETS,
    });
  });

  it("opens every sheet part-way on iOS, to drag up to full height", async () => {
    expect(await detentsOn("ios")).toEqual({
      "add-fillup": [0.88, 1],
      "edit-fillup": [0.88, 1],
      "add-vehicle": [0.85, 1],
      "edit-vehicle": [0.85, 1],
      ...SCROLLING_SHEETS,
    });
  });
});
