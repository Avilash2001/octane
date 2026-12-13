import { useLocalSearchParams } from "expo-router";
import React from "react";
import { VehicleSheet } from "@/components/add-vehicle/vehicle-sheet";

/** Edit Vehicle: the Add Vehicle sheet, filled with a saved Vehicle's details. */
export default function EditVehicleScreen() {
  const { vehicleId } = useLocalSearchParams<{ vehicleId?: string }>();
  // A missing id shows the sheet's "no longer in your Garage" state.
  return <VehicleSheet vehicleId={typeof vehicleId === "string" ? vehicleId : ""} />;
}
