/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Gauge } from "@octane/core";
import { readScan, type ScanContext, type ScanLumaPlane } from "../scan/scan-reader.ts";
import { dashboardFrame, pumpFrame } from "./scan-frames.ts";
import { barCentre, barGaugeLuma, needleGaugeLuma, withGlare, withNoise } from "./scan-luma.ts";

/** A Vehicle last filled at 18,000 km. */
function contextWith(gauge: Gauge | null): ScanContext {
  return { benchmarkPrice: 102.92, lastOdometer: 18000, gauge };
}

/** A dashboard frame: the odometer's text, and the cluster's luma plane. */
function frameWith(luma: ScanLumaPlane) {
  return { ...dashboardFrame(["ODO", "18520", "km"]), luma };
}

describe("Scan Reader: Gauge Reading from the Dashboard Photo", () => {
  it("suggests none for a Vehicle with no gauge set", () => {
    const frame = frameWith(barGaugeLuma({ barCount: 5, lit: 3 }));
    assert.equal(readScan([frame, frame, frame], contextWith(null)).gauge, null);
  });

  it("can't read the gauge when the camera gives no luma", () => {
    const frame = dashboardFrame(["ODO", "18520", "km"]);
    const reading = readScan([frame, frame, frame], contextWith({ type: "bars", barCount: 5 }));
    assert.deepEqual(reading.gauge, { status: "not-found" });
  });

  it("can't read a gauge that isn't in the frame", () => {
    const frame = frameWith(needleGaugeLuma({ eighths: 4 }));
    const reading = readScan([frame, frame, frame], contextWith({ type: "bars", barCount: 5 }));
    assert.deepEqual(reading.gauge, { status: "not-found" });
  });

  it("reads the gauge of the Vehicle the odometer picked, not the selected one's", () => {
    // The Creta (selected, needle) was last filled at 18,000 km; the Activa (6 bars) at 4,200.
    const garage: ScanContext = {
      ...contextWith({ type: "needle" }),
      vehicleId: "creta",
      vehicles: [
        { id: "creta", lastOdometer: 18000, distanceUnit: "km", gauge: { type: "needle" } },
        {
          id: "activa",
          lastOdometer: 4200,
          distanceUnit: "km",
          gauge: { type: "bars", barCount: 6 },
        },
      ],
    };
    const frame = {
      ...dashboardFrame(["ODO", "4350", "km"]),
      luma: barGaugeLuma({ barCount: 6, lit: 2 }),
    };
    const reading = readScan([frame, frame, frame], garage);
    assert.equal(reading.matchedVehicleId, "activa");
    assert.deepEqual(reading.gauge, { status: "read", value: 2 });

    // An Activa with no gauge set gets no suggestion, whatever the Creta has.
    const noGauge: ScanContext = {
      ...garage,
      vehicles: garage.vehicles!.map((v) => (v.id === "activa" ? { ...v, gauge: null } : v)),
    };
    assert.equal(readScan([frame, frame, frame], noGauge).gauge, null);
  });

  it("reads no gauge off a Pump Photo", () => {
    const frame = {
      ...pumpFrame({ amount: "500.00", volume: "4.86", rate: "102.92" }),
      luma: barGaugeLuma({ barCount: 5, lit: 3 }),
    };
    const reading = readScan([frame, frame, frame], contextWith({ type: "bars", barCount: 5 }));
    assert.equal(reading.kind, "pump");
    assert.deepEqual(reading.gauge, { status: "not-found" });
  });

  it("counts the lit bars of a bar gauge", () => {
    const luma = barGaugeLuma({ barCount: 5, lit: 3 });
    const reading = readScan(
      [frameWith(luma), frameWith(luma), frameWith(luma)],
      contextWith({ type: "bars", barCount: 5 })
    );
    assert.deepEqual(reading.gauge, { status: "read", value: 3 });
  });

  for (const vertical of [false, true]) {
    describe(vertical ? "bars stacked bottom to top" : "bars in a row", () => {
      for (const barCount of [3, 4, 5, 6, 8, 10]) {
        it(`reads every count from 0 to ${barCount} of ${barCount} bars`, () => {
          const gauge: Gauge = { type: "bars", barCount };
          for (let lit = 0; lit <= barCount; lit++) {
            const frame = frameWith(barGaugeLuma({ barCount, lit, vertical }));
            const reading = readScan([frame, frame, frame], contextWith(gauge));
            assert.deepEqual(reading.gauge, { status: "read", value: lit }, `${lit} lit`);
          }
        });
      }
    });
  }

  describe("Reserve", () => {
    const BARS = contextWith({ type: "bars", barCount: 6 });
    const lastBarOn = frameWith(barGaugeLuma({ barCount: 6, lit: 1 }));
    const lastBarOff = frameWith(barGaugeLuma({ barCount: 6, lit: 0 }));

    it("is a last bar blinking across frames", () => {
      const reading = readScan([lastBarOn, lastBarOff, lastBarOn, lastBarOff], BARS);
      assert.deepEqual(reading.gauge, { status: "read", value: "reserve" });
    });

    it("is the low-fuel light by an empty bar gauge", () => {
      for (const vertical of [false, true]) {
        const frame = frameWith(
          barGaugeLuma({ barCount: 6, lit: 0, vertical, lowFuelLight: true })
        );
        const reading = readScan([frame, frame, frame], BARS);
        assert.deepEqual(reading.gauge, { status: "read", value: "reserve" });
      }
    });

    it("is the low-fuel light by a needle at E", () => {
      for (const upright of [false, true]) {
        const frame = frameWith(needleGaugeLuma({ eighths: 0, upright, lowFuelLight: true }));
        const reading = readScan([frame, frame, frame], contextWith({ type: "needle" }));
        assert.deepEqual(reading.gauge, { status: "read", value: "reserve" });
      }
    });

    it("isn't a last bar that stays lit", () => {
      const reading = readScan([lastBarOn, lastBarOn, lastBarOn], BARS);
      assert.deepEqual(reading.gauge, { status: "read", value: 1 });
    });
  });

  describe("a needle gauge", () => {
    const NEEDLE = contextWith({ type: "needle" });

    it("reads the needle at each eighth, E to F", () => {
      for (let eighths = 0; eighths <= 8; eighths++) {
        const frame = frameWith(needleGaugeLuma({ eighths }));
        const reading = readScan([frame, frame, frame], NEEDLE);
        assert.deepEqual(reading.gauge, { status: "read", value: eighths }, `${eighths}/8`);
      }
    });

    it("reads an upright needle gauge, E at the bottom", () => {
      for (let eighths = 0; eighths <= 8; eighths++) {
        const frame = frameWith(needleGaugeLuma({ eighths, upright: true }));
        const reading = readScan([frame, frame, frame], NEEDLE);
        assert.deepEqual(reading.gauge, { status: "read", value: eighths }, `${eighths}/8`);
      }
    });

    it("rounds a needle between marks to the nearest eighth", () => {
      for (const [at, eighths] of [
        [2.3, 2],
        [5.7, 6],
        [0.2, 0],
        [7.8, 8],
      ] as const) {
        const frame = frameWith(needleGaugeLuma({ eighths: at }));
        const reading = readScan([frame, frame, frame], NEEDLE);
        assert.deepEqual(reading.gauge, { status: "read", value: eighths }, `at ${at}/8`);
      }
    });
  });

  describe("a doubtful read is unsure", () => {
    const BARS = contextWith({ type: "bars", barCount: 5 });

    it("when a glint lights up the unlit bar beside the lit ones", () => {
      const glared = withGlare(barGaugeLuma({ barCount: 5, lit: 2 }), {
        ...barCentre(2),
        radius: 8,
        peak: 160,
      });
      const frame = frameWith(glared);
      const reading = readScan([frame, frame, frame], BARS);
      assert.equal(reading.gauge?.status, "unsure");
    });

    it("when glare washes over the gauge, keeping its best guess", () => {
      const glared = withGlare(barGaugeLuma({ barCount: 5, lit: 1 }), {
        ...barCentre(3),
        radius: 45,
        peak: 100,
      });
      const frame = frameWith(glared);
      const reading = readScan([frame, frame, frame], BARS);
      assert.deepEqual(reading.gauge, { status: "unsure", value: 1 });
    });

    it("when sensor noise swamps the bars", () => {
      const frames = [1, 2, 3].map((seed) =>
        frameWith(withNoise(barGaugeLuma({ barCount: 5, lit: 3 }), 60, seed))
      );
      const reading = readScan(frames, BARS);
      assert.equal(reading.gauge?.status, "unsure");
    });

    it("when sensor noise swamps the needle", () => {
      const frames = [1, 2, 3].map((seed) =>
        frameWith(withNoise(needleGaugeLuma({ eighths: 5 }), 60, seed))
      );
      const reading = readScan(frames, contextWith({ type: "needle" }));
      assert.equal(reading.gauge?.status, "unsure");
    });

    it("when the frames disagree", () => {
      const frames = [2, 3, 4].map((lit) => frameWith(barGaugeLuma({ barCount: 5, lit })));
      const reading = readScan(frames, BARS);
      assert.equal(reading.gauge?.status, "unsure");
    });

    it("but a little noise still reads", () => {
      const frames = [1, 2, 3].map((seed) =>
        frameWith(withNoise(barGaugeLuma({ barCount: 5, lit: 3 }), 12, seed))
      );
      assert.deepEqual(readScan(frames, BARS).gauge, { status: "read", value: 3 });
      const needles = [1, 2, 3].map((seed) =>
        frameWith(withNoise(needleGaugeLuma({ eighths: 5 }), 12, seed))
      );
      assert.deepEqual(readScan(needles, contextWith({ type: "needle" })).gauge, {
        status: "read",
        value: 5,
      });
    });
  });
});
