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

jest.mock("expo-sqlite", () => ({
  openDatabaseAsync: jest.fn(),
}));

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
    // Stateful so `.set()` re-renders and `useAnimatedStyle` reflects the new value.
    useSharedValue: (initial: number) => {
      const React = require("react");
      const [current, setCurrent] = React.useState(initial);
      return {
        get: () => current,
        set: (next: number | ((prev: number) => number)) => {
          setCurrent((prev: number) =>
            typeof next === "function" ? next(prev) : next
          );
        },
        value: current,
      };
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
      canGoBack: jest.fn(() => true),
    },
    Tabs: Object.assign(
      ({ children }: { children?: React.ReactNode }) =>
        React.createElement(React.Fragment, null, children),
      {
        Screen: () => null,
      }
    ),
  };
});
