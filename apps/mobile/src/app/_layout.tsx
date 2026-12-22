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
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import React, { useEffect } from "react";
import { Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { LaunchHandoff } from "@/components/launch-handoff";
import { OctaneStoreProvider } from "@/state/octane-store";
import { obsidian } from "@/theme";

// A deep link straight to a sheet (the Scan Fill-Up shortcut on a cold start)
// still opens it over the tabs, so closing it lands somewhere.
export const unstable_settings = { anchor: "(tabs)" };

// Hold the native splash until fonts are loaded and the store has hydrated;
// LaunchHandoff hides it. The native hide is instant: the one visible
// fade/scale is LaunchHandoff's own.
SplashScreen.setOptions({ duration: 0, fade: false });
void SplashScreen.preventAutoHideAsync().catch(() => {});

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

/**
 * Detents for a sheet whose main button sits in a footer under its scroll view.
 * Android lays a sheet out for its tallest detent, so at a lower one the footer
 * is below the screen: there the sheet opens at full height instead. Sheets that
 * scroll as a whole don't need this, since scrolling expands them.
 */
function footerSheetDetents(firstDetent: number): number[] {
  return Platform.OS === "android" ? [1] : [firstDetent, 1];
}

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

  // The native splash is still up while fonts load.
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
                  sheetAllowedDetents: footerSheetDetents(0.88),
                  sheetGrabberVisible: true,
                }}
              />
              <Stack.Screen
                name="edit-fillup"
                options={{
                  title: "Edit Fill-Up",
                  headerShown: false,
                  presentation: "formSheet",
                  sheetAllowedDetents: footerSheetDetents(0.88),
                  sheetGrabberVisible: true,
                }}
              />
              <Stack.Screen
                name="add-vehicle"
                options={{
                  title: "Add Vehicle",
                  headerShown: false,
                  presentation: "formSheet",
                  sheetAllowedDetents: footerSheetDetents(0.85),
                  sheetGrabberVisible: true,
                }}
              />
              <Stack.Screen
                name="edit-vehicle"
                options={{
                  title: "Edit Vehicle",
                  headerShown: false,
                  presentation: "formSheet",
                  sheetAllowedDetents: footerSheetDetents(0.85),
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
              <Stack.Screen
                name="delete-account"
                options={{
                  title: "Delete Account",
                  headerShown: false,
                  presentation: "formSheet",
                  sheetAllowedDetents: [0.85, 1],
                  sheetGrabberVisible: true,
                }}
              />
            </Stack>
            <LaunchHandoff />
          </OctaneStoreProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
