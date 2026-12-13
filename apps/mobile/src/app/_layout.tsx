import {
  JetBrainsMono_500Medium,
  JetBrainsMono_700Bold,
} from "@expo-google-fonts/jetbrains-mono";
import {
  PlayfairDisplay_600SemiBold_Italic,
  PlayfairDisplay_700Bold,
} from "@expo-google-fonts/playfair-display";
import {
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { DarkTheme, ThemeProvider } from "expo-router/react-navigation";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import React, { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { OctaneStoreProvider } from "@/state/octane-store";
import { obsidian } from "@/theme";

const ObsidianDarkTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: obsidian.canvas,
    card: obsidian.canvasElevated,
    text: obsidian.ivory,
    border: obsidian.hairline,
    primary: obsidian.champagne,
    notification: obsidian.champagne,
  },
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlayfairDisplay_700Bold,
    PlayfairDisplay_600SemiBold_Italic,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(obsidian.canvas).catch(() => {});
  }, []);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView
      style={{ flex: 1, backgroundColor: obsidian.canvas }}
    >
      <SafeAreaProvider>
        <ThemeProvider value={ObsidianDarkTheme}>
          <OctaneStoreProvider>
            <StatusBar style="light" />
            <Stack
              screenOptions={{
                contentStyle: { backgroundColor: obsidian.canvas },
                headerStyle: { backgroundColor: obsidian.canvasElevated },
                headerTintColor: obsidian.ivory,
                headerShadowVisible: false,
              }}
            >
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen
                name="add-fillup"
                options={{
                  title: "Log Fill-Up",
                  headerShown: false,
                  presentation: "formSheet",
                  sheetAllowedDetents: [0.88, 1],
                  sheetGrabberVisible: true,
                }}
              />
              <Stack.Screen
                name="add-vehicle"
                options={{
                  title: "Add Vehicle",
                  headerShown: false,
                  presentation: "formSheet",
                  sheetAllowedDetents: [0.85, 1],
                  sheetGrabberVisible: true,
                }}
              />
              <Stack.Screen
                name="benchmark-selector"
                options={{
                  title: "Benchmark Selector",
                  headerShown: false,
                  presentation: "formSheet",
                  sheetAllowedDetents: [0.7, 1],
                  sheetGrabberVisible: true,
                }}
              />
              <Stack.Screen
                name="settings"
                options={{
                  title: "Settings",
                  headerShown: false,
                  presentation: "formSheet",
                  sheetAllowedDetents: [0.85, 1],
                  sheetGrabberVisible: true,
                }}
              />
              <Stack.Screen
                name="sync-profile"
                options={{
                  title: "Sync Profile",
                  headerShown: false,
                  presentation: "formSheet",
                  sheetAllowedDetents: [0.85, 1],
                  sheetGrabberVisible: true,
                }}
              />
            </Stack>
          </OctaneStoreProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
