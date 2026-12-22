/**
 * The Daily Creta's Fill-Up at the pump, shown wherever the page draws one
 * being logged: two pillars' phone screens, the feature explorer's Live Readout
 * and the Scan spotlight. Only the typed numbers and the benchmark are written
 * here; the prices and the comparison are the demo model's, in the app's words.
 */
import type { Vehicle } from "@octane/core";
import { liveReadout } from "../demo/demo-model.ts";

const dailyCreta: Vehicle = {
  id: "daily-creta",
  name: "Daily Creta",
  makeModel: "Hyundai Creta SX(O)",
  distanceUnit: "km",
  volumeUnit: "L",
  currency: "INR",
  defaultFuelVariant: "petrol_normal",
  accentColor: "#DFC07C",
  createdAt: "2026-10-20T08:00:00+05:30",
  updatedAt: "2026-10-20T08:00:00+05:30",
};

/**
 * PPAC's price for petrol in Kolkata when the Rate Sheet was checked on 19 Dec
 * 2026. The screens credit it to PPAC with that date, so it must stay a price
 * the Rate Sheet really had: to change it, take price and date from the sheet
 * together. It is fixed so the daily Rate Sheet never changes the story.
 */
const kolkataPetrol = { price: 113.51, checked: { short: "19 Dec", long: "19 December" } };

/** What the driver types: raw text, as the app's fields hold it. */
const typed = { fuel: "35.8", cost: "4027", odometer: "20415" };

const readout = liveReadout(dailyCreta, null, { ...typed, benchmarkPrice: kolkataPetrol.price });
const benchmark = readout.benchmark!;

const grouped = (digits: string) => Number(digits).toLocaleString("en-IN");

export const cretaFillUp = {
  ...typed,
  /** For sentences: "₹4,027" and "20,415 km". */
  costLabel: `\u20b9${grouped(typed.cost)}`,
  odometerLabel: `${grouped(typed.odometer)} km`,
  /** "₹112.49" */
  pumpUnitPrice: readout.pumpUnitPrice.value,
  benchmark: {
    /** "₹113.51" */
    price: benchmark.price.replace(/\/L$/, ""),
    /** "0.9% below" */
    delta: benchmark.delta!,
    checked: kolkataPetrol.checked,
  },
} as const;
