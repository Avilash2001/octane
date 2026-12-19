import { useLocalSearchParams } from "expo-router";
import React from "react";
import { LogFillUpSheet } from "@/components/log-fill-up/log-fill-up-sheet";

/**
 * Log Fill-Up: a new Fill-Up at the pump. The "Scan Fill-Up" app shortcut
 * opens it as octane://add-fillup?scan=camera, straight onto the camera.
 */
export default function AddFillUpScreen() {
  const { scan } = useLocalSearchParams<{ scan?: string }>();
  return <LogFillUpSheet scanOnOpen={scan === "camera"} />;
}
