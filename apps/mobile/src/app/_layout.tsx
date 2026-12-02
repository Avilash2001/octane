import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React from "react";
import { useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { OctaneStoreProvider } from "@/state/octane-store";
import { useOctaneColors } from "@/theme";

export default function RootLayout() {
  const colors = useOctaneColors();
  const scheme = useColorScheme();

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <OctaneStoreProvider>
          <StatusBar style={scheme === "light" ? "dark" : "light"} />
          <Stack
            screenOptions={{
              contentStyle: { backgroundColor: colors.canvas },
              headerStyle: { backgroundColor: colors.surface },
              headerTintColor: colors.textPrimary,
              headerShadowVisible: false,
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen
              name="add-fillup"
              options={{
                title: "Log Refueling",
                presentation: "formSheet",
                sheetAllowedDetents: [0.88, 1],
                sheetGrabberVisible: true,
              }}
            />
            <Stack.Screen
              name="add-vehicle"
              options={{
                title: "Add Vehicle",
                presentation: "formSheet",
                sheetAllowedDetents: [0.85, 1],
                sheetGrabberVisible: true,
              }}
            />
          </Stack>
        </OctaneStoreProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
