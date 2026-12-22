/**
 * The sample Vehicle of the live-product chapters, and the five Fill-Ups that
 * land on the phone in "Sharper with every fill." Everything the page shows
 * about them (the Economy Range, the verdict) comes from the demo model, so an
 * edit here changes the figures too: test/demo-model.test.ts holds the ones
 * the story relies on.
 *
 * Fills 1 to 4 are round rupee amounts asked for at the pump, so Octane takes
 * them as partial. At fill 5 the pump stopped on its own: a Full Fill.
 */
import type { Vehicle } from "@octane/core";
import type { PumpEntry } from "../demo/demo-model.ts";

export const commutePulsar: Vehicle = {
  id: "commute-pulsar",
  name: "Commute Pulsar",
  makeModel: "Bajaj Pulsar N160",
  distanceUnit: "km",
  volumeUnit: "L",
  currency: "INR",
  defaultFuelVariant: "petrol_normal",
  tankCapacity: 14,
  accentColor: "#7DD3FC",
  createdAt: "2026-11-02T08:00:00+05:30",
  updatedAt: "2026-11-02T08:00:00+05:30",
};

export const pulsarFillUps: readonly PumpEntry[] = [
  { loggedAt: "2026-11-02T08:40:00+05:30", fuelVariant: "petrol_normal", fuel: "9.49", cost: "1000", odometer: "11833", benchmarkPrice: 105.41 },
  { loggedAt: "2026-11-09T19:10:00+05:30", fuelVariant: "petrol_normal", fuel: "12.81", cost: "1350", odometer: "12249", benchmarkPrice: 105.41 },
  { loggedAt: "2026-11-16T09:05:00+05:30", fuelVariant: "petrol_xp95", fuel: "9.29", cost: "1050", odometer: "12656", benchmarkPrice: 113 },
  { loggedAt: "2026-11-24T18:30:00+05:30", fuelVariant: "petrol_normal", fuel: "9.01", cost: "950", odometer: "13048", benchmarkPrice: 105.41 },
  { loggedAt: "2026-12-01T08:55:00+05:30", fuelVariant: "petrol_normal", fuel: "8.64", cost: "906.54", odometer: "13388", benchmarkPrice: 105.41 },
];

/** The scale its Economy Range is drawn on, in km/L. */
export const economyScale = { min: 20, max: 60 };
