/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must require lazily */
import type React from "react";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: {
    Light: "light",
    Medium: "medium",
    Heavy: "heavy",
  },
  NotificationFeedbackType: {
    Success: "success",
    Warning: "warning",
    Error: "error",
  },
}));

jest.mock("expo-splash-screen", () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve(true)),
  hideAsync: jest.fn(() => Promise.resolve()),
  hide: jest.fn(),
  setOptions: jest.fn(),
}));

jest.mock("expo-blur", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    BlurView: ({ children, ...props }: { children?: React.ReactNode }) =>
      React.createElement(View, props, children),
  };
});

jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: "denied" })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({
    status: "denied",
  })),
  getCurrentPositionAsync: jest.fn(),
  reverseGeocodeAsync: jest.fn(async () => []),
}));

// A build without EAS Update: the real updater checks nothing.
jest.mock("expo-updates", () => ({
  isEnabled: false,
  isEmbeddedLaunch: true,
  updateId: null,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(() => Promise.resolve()),
}));

// Google Play has no update to offer: the real updater's Play source finds nothing.
jest.mock("expo-in-app-updates", () => ({
  checkForUpdate: jest.fn(async () => ({ updateAvailable: false })),
  startUpdate: jest.fn(async () => false),
  completeUpdate: jest.fn(() => Promise.resolve()),
  addUpdateListener: jest.fn(() => () => {}),
}));

jest.mock("expo-sqlite", () => ({
  openDatabaseAsync: jest.fn(),
}));

// Gesture Handler's native module mocks (hook gestures run their JS callbacks in tests).
require("react-native-gesture-handler/jestSetup");

// Worklets' own JS mock: worklets run inline and scheduleOnRN calls straight through.
jest.mock("react-native-worklets", () =>
  require("react-native-worklets/src/mock")
);

jest.mock("react-native-reanimated", () => {
  const { View } = require("react-native");
  const mockUseReducedMotion = jest.fn(() => false);
  return {
    __esModule: true,
    default: {
      View,
      createAnimatedComponent: (Comp: React.ComponentType<unknown>) => Comp,
    },
    View,
    ReduceMotion: { System: "system", Always: "always", Never: "never" },
    Easing: {
      bezier: () => (t: number) => t,
    },
    useReducedMotion: mockUseReducedMotion,
    isSharedValue: (value: unknown) =>
      typeof value === "object" &&
      value !== null &&
      "get" in value &&
      "set" in value,
    // Synchronous like the real thing (`.get()` sees the latest `.set()` at
    // once), and `.set()` re-renders so `useAnimatedStyle` reflects it.
    useSharedValue: (initial: number) => {
      const React = require("react");
      const store = React.useRef({ current: initial }).current;
      const [, rerender] = React.useReducer((n: number) => n + 1, 0);
      return React.useMemo(
        () => ({
          get: () => store.current,
          set: (next: number | ((prev: number) => number)) => {
            store.current =
              typeof next === "function" ? next(store.current) : next;
            rerender();
          },
          get value() {
            return store.current;
          },
        }),
        [store]
      );
    },
    useAnimatedStyle: (updater: () => Record<string, unknown>) => updater(),
    withTiming: (toValue: number) => toValue,
    withSpring: (toValue: number) => toValue,
  };
});

jest.mock("expo-router", () => {
  const React = require("react");
  return {
    router: {
      push: jest.fn(),
      replace: jest.fn(),
      back: jest.fn(),
      dismissTo: jest.fn(),
      canGoBack: jest.fn(() => true),
    },
    useSegments: jest.fn(() => ["(tabs)"]),
    useLocalSearchParams: jest.fn(() => ({})),
    Tabs: Object.assign(
      ({ children }: { children?: React.ReactNode }) =>
        React.createElement(React.Fragment, null, children),
      {
        Screen: () => null,
      }
    ),
  };
});

// The camera and ML Kit are native: the device Scan port never loads in jest.
// Tests of Scan pass a fake `scanPort` instead.
jest.mock("./src/services/scan-device", () => ({
  deviceScanPort: require("./src/services/scan-port").unavailableScanPort,
}));

// Tests are offline: the device Rate Sheet port's download fails at once.
// Tests of the download pass a fake `rateSheetPort` instead.
globalThis.fetch = jest.fn(() =>
  Promise.reject(new Error("Network request failed"))
) as unknown as typeof fetch;
