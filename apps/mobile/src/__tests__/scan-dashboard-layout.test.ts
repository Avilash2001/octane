/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readScan, type ScanContext, type ScanLumaPlane } from "../scan/scan-reader.ts";
import type { Gauge } from "@octane/core";
import type { GaugeLayout } from "../scan/dashboard-layout.ts";
import { dashboardFrame, pumpFrame, scaled } from "./scan-frames.ts";
import { barGaugeBox, barGaugeLuma } from "./scan-luma.ts";

/**
 * A new Vehicle last filled at 300 km: its odometer (620) and an unlabelled
 * trip meter (320) both sit above that, so either could be the odometer.
 */
const NEW_VEHICLE: ScanContext = { benchmarkPrice: null, lastOdometer: 300 };

/** The clock on top, the odometer below it, the trip meter at the bottom. */
const CLUSTER = dashboardFrame(["10:45"], ["620", "km"], ["320"]);

/**
 * Where `frameOf` draws the second row's first word, "620", as fractions of
 * its 1000 × 1000 frame.
 */
const ODOMETER_BOX = { x: 0, y: 0.12, width: 0.09, height: 0.06 };

describe("Scan Reader: Dashboard Layout", () => {
  it("can't tell the odometer from a trip meter that also fits, without a layout", () => {
    const reading = readScan([CLUSTER, CLUSTER, CLUSTER], NEW_VEHICLE);
    assert.notDeepEqual(reading.fields.odometer, { status: "read", value: "620" });
  });

  it("reads the number where the layout says the odometer sits", () => {
    const reading = readScan([CLUSTER, CLUSTER, CLUSTER], {
      ...NEW_VEHICLE,
      layout: { odometer: ODOMETER_BOX },
    });
    assert.deepEqual(reading.fields.odometer, { status: "read", value: "620" });
    assert.equal(reading.kind, "dashboard");
  });

  it("falls back to the whole frame when nothing sits where the layout says", () => {
    const labelled = dashboardFrame(["ODO", "18520", "km"]);
    const reading = readScan([labelled, labelled, labelled], {
      benchmarkPrice: null,
      lastOdometer: 18000,
      layout: { odometer: { x: 0.6, y: 0.9, width: 0.15, height: 0.06 } },
    });
    assert.deepEqual(reading.fields.odometer, { status: "read", value: "18520" });
  });

  it("hands back where it found the odometer, as the layout candidate", () => {
    const labelled = dashboardFrame(["ODO", "18520", "km"]);
    const reading = readScan([labelled, labelled, labelled], {
      benchmarkPrice: null,
      lastOdometer: 18000,
    });
    // "ODO" (3 characters) and its gap come first on the line: fractions of the frame.
    assert.deepEqual(reading.layout, { odometer: { x: 0.13, y: 0, width: 0.15, height: 0.06 } });
  });

  it("finds the odometer where a live photo taught it in a gallery photo of another size", () => {
    const learned = readScan([CLUSTER, CLUSTER, CLUSTER], {
      ...NEW_VEHICLE,
      layout: { odometer: ODOMETER_BOX },
    }).layout;
    assert.ok(learned?.odometer, "an odometer layout");

    // The same cluster in a full-size gallery photo: three times the pixels.
    const still = scaled(CLUSTER, 3);
    const reading = readScan([still], { ...NEW_VEHICLE, layout: learned });
    assert.deepEqual(reading.fields.odometer, { status: "read", value: "620" });
    assert.deepEqual(reading.layout?.odometer, learned.odometer);
  });

  it("keeps what the saved layout knew that this photo didn't show", () => {
    const gauge = { box: { x: 0.1, y: 0.6, width: 0.4, height: 0.15 }, lit: 0.9, unlit: 0.2 };
    const labelled = dashboardFrame(["ODO", "18520", "km"]);
    const reading = readScan([labelled], {
      benchmarkPrice: null,
      lastOdometer: 18000,
      layout: { odometer: ODOMETER_BOX, gauge },
    });
    assert.deepEqual(reading.layout, {
      odometer: { x: 0.13, y: 0, width: 0.15, height: 0.06 },
      gauge,
    });
  });

  it("hands back no layout candidate from a Pump Photo", () => {
    const pump = pumpFrame({ amount: "500.00", volume: "4.48", rate: "111.68" });
    assert.equal(readScan([pump, pump, pump], { benchmarkPrice: 111.68 }).layout, null);
  });
});

describe("Scan Reader: Dashboard Layout of the gauge", () => {
  const FIVE_BARS: Gauge = { type: "bars", barCount: 5 };

  /** Three frames of a labelled odometer over this cluster. */
  function framesShowing(luma: ScanLumaPlane) {
    const frame = { ...dashboardFrame(["ODO", "18520", "km"]), luma };
    return [frame, frame, frame];
  }

  function contextWith(layout?: { gauge: GaugeLayout }): ScanContext {
    return { benchmarkPrice: null, lastOdometer: 18000, gauge: FIVE_BARS, layout };
  }

  it("reads the gauge where the layout says, not another row of bars like it", () => {
    // The temperature gauge above the fuel gauge has the same five bars.
    const frames = framesShowing(barGaugeLuma({ barCount: 5, lit: 2, temperatureLit: 4 }));

    const without = readScan(frames, contextWith());
    assert.notDeepEqual(without.gauge, { status: "read", value: 2 });

    const withLayout = readScan(frames, contextWith({ gauge: { box: barGaugeBox(5) } }));
    assert.deepEqual(withLayout.gauge, { status: "read", value: 2 });
  });

  it("tells unlit bars that glow from lit ones by the levels it learned", () => {
    // An empty gauge whose unlit bars glow brightly, as some TFT clusters' do.
    const frames = framesShowing(barGaugeLuma({ barCount: 5, lit: 0, unlitLevel: 150 }));

    const without = readScan(frames, contextWith());
    assert.notDeepEqual(without.gauge, { status: "read", value: 0 });

    const learned = { box: barGaugeBox(5), lit: 1, unlit: 0.64 };
    const withLayout = readScan(frames, contextWith({ gauge: learned }));
    assert.deepEqual(withLayout.gauge, { status: "read", value: 0 });
  });

  it("hands back where the gauge sat and how bright its lit and unlit bars were", () => {
    const reading = readScan(framesShowing(barGaugeLuma({ barCount: 5, lit: 3 })), contextWith());
    const gauge = reading.layout?.gauge;
    assert.ok(gauge, "a gauge layout");
    const expected = barGaugeBox(5);
    for (const key of ["x", "y", "width", "height"] as const) {
      assert.ok(
        Math.abs(gauge.box[key] - expected[key]) < 0.02,
        `box.${key}: ${gauge.box[key]} is near ${expected[key]}`
      );
    }
    // The panel is 18, the bars 225 (as bright as the odometer) and 62.
    assert.ok(Math.abs((gauge.lit ?? NaN) - 1) < 0.05, `lit ${gauge.lit}`);
    assert.ok(Math.abs((gauge.unlit ?? NaN) - (62 - 18) / (225 - 18)) < 0.05, `unlit ${gauge.unlit}`);
  });
});
