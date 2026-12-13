import { Tabs } from "expo-router/js-tabs";
import React from "react";
import { FloatingTabDock } from "@/components/floating-tab-dock";
import { UpdatePill } from "@/components/update-pill";
import { obsidian } from "@/theme";

export default function TabLayout() {
  return (
    <Tabs
      tabBar={(props) => (
        <FloatingTabDock {...props} accessory={<UpdatePill />} />
      )}
      screenOptions={{
        headerShown: false,
        animation: "none",
        sceneStyle: { backgroundColor: obsidian.canvas },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Overview" }} />
      <Tabs.Screen name="analytics" options={{ title: "Insights" }} />
      <Tabs.Screen name="garage" options={{ title: "Garage" }} />
    </Tabs>
  );
}
