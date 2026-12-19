/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  barCenterX,
  buildSmoothAreaPath,
  buildStepBandPaths,
  buildSmoothLinePath,
  layoutBandSteps,
  layoutBars,
  layoutLinePoints,
  pointX,
  projectBarIndex,
  projectScrubIndex,
  type ChartPoint,
  type PlotFrame,
} from "../view-models/chart-geometry.ts";

const FRAME: PlotFrame = {
  width: 320,
  height: 160,
  padLeft: 10,
  padRight: 10,
  padTop: 20,
  padBottom: 20,
};

/** Splits an `M … C …` path into its commands and numeric arguments. */
function parsePath(d: string): { cmd: string; args: number[] }[] {
  return (d.match(/[MCLZ][^MCLZ]*/g) ?? []).map((chunk) => ({
    cmd: chunk[0]!,
    args: chunk
      .slice(1)
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(Number),
  }));
}

describe("layoutLinePoints", () => {
  it("spans the plot left-to-right with higher values nearer the top", () => {
    const points = layoutLinePoints([10, 20, 15], FRAME);
    assert.deepEqual(
      points.map((p) => p.x),
      [10, 160, 310]
    );
    assert.equal(points[1]!.y, 20, "max sits on the top edge");
    assert.equal(points[0]!.y, 140, "min sits on the bottom edge");
    assert.equal(points[2]!.y, 80);
  });

  it("pads the value range so the extremes float clear of the edges", () => {
    // Span 10 padded by 25% each side: range 7.5..22.5 over a 120px plot.
    const points = layoutLinePoints([10, 20, 15], FRAME, 0.25);
    assert.equal(points[1]!.y, 40, "max sits below the top edge");
    assert.equal(points[0]!.y, 120, "min sits above the axis floor");
    assert.equal(points[2]!.y, 80);
  });

  it("centres a flat or single-value series vertically", () => {
    assert.deepEqual(
      layoutLinePoints([12, 12], FRAME).map((p) => p.y),
      [80, 80]
    );
    assert.deepEqual(layoutLinePoints([12], FRAME), [{ x: 160, y: 80 }]);
  });

  it("drops non-finite values and returns nothing for an empty series", () => {
    assert.equal(layoutLinePoints([1, Number.NaN, 3], FRAME).length, 2);
    assert.deepEqual(layoutLinePoints([], FRAME), []);
  });
});

describe("buildSmoothLinePath", () => {
  const points = layoutLinePoints([14.2, 9.1, 16.8, 16.9, 11.4], FRAME);

  it("starts at the first point and draws one cubic segment per Interval", () => {
    const commands = parsePath(buildSmoothLinePath(points));
    assert.deepEqual(commands[0], { cmd: "M", args: [points[0]!.x, points[0]!.y] });
    assert.equal(commands.length, points.length);
    assert.ok(commands.slice(1).every((c) => c.cmd === "C" && c.args.length === 6));
  });

  it("passes through every data point", () => {
    const commands = parsePath(buildSmoothLinePath(points));
    commands.slice(1).forEach((c, i) => {
      assert.deepEqual(c.args.slice(4), [points[i + 1]!.x, points[i + 1]!.y]);
    });
  });

  it("never overshoots: control points stay within each segment's y range", () => {
    const commands = parsePath(buildSmoothLinePath(points));
    commands.slice(1).forEach((c, i) => {
      const lo = Math.min(points[i]!.y, points[i + 1]!.y);
      const hi = Math.max(points[i]!.y, points[i + 1]!.y);
      for (const y of [c.args[1]!, c.args[3]!]) {
        assert.ok(y >= lo - 0.01 && y <= hi + 0.01, `${y} outside [${lo}, ${hi}]`);
      }
    });
  });

  it("keeps a flat run perfectly flat", () => {
    const flat: ChartPoint[] = [
      { x: 0, y: 50 },
      { x: 50, y: 50 },
      { x: 100, y: 50 },
    ];
    assert.equal(
      buildSmoothLinePath(flat),
      "M 0 50 C 16.67 50 33.33 50 50 50 C 66.67 50 83.33 50 100 50"
    );
  });

  it("handles empty and single-point input", () => {
    assert.equal(buildSmoothLinePath([]), "");
    assert.equal(buildSmoothLinePath([{ x: 5, y: 6 }]), "M 5 6");
  });

  it("closes the area fill down to the baseline", () => {
    const area = buildSmoothAreaPath(points, 140);
    assert.ok(area.startsWith(buildSmoothLinePath(points)));
    assert.ok(area.endsWith(`L 310 140 L 10 140 Z`));
    assert.equal(buildSmoothAreaPath(points.slice(0, 1), 140), "");
  });
});

describe("projectScrubIndex", () => {
  const plotLeft = 10;
  const plotWidth = 300;

  it("snaps to the nearest evenly spaced point", () => {
    assert.equal(projectScrubIndex(10, 5, plotLeft, plotWidth), 0);
    assert.equal(projectScrubIndex(90, 5, plotLeft, plotWidth), 1);
    assert.equal(projectScrubIndex(160, 5, plotLeft, plotWidth), 2);
    assert.equal(projectScrubIndex(240, 5, plotLeft, plotWidth), 3);
  });

  it("clamps touches beyond either edge", () => {
    assert.equal(projectScrubIndex(-80, 5, plotLeft, plotWidth), 0);
    assert.equal(projectScrubIndex(9_999, 5, plotLeft, plotWidth), 4);
    assert.equal(projectScrubIndex(Number.NaN, 5, plotLeft, plotWidth), 0);
  });

  it("handles degenerate series", () => {
    assert.equal(projectScrubIndex(100, 0, plotLeft, plotWidth), -1);
    assert.equal(projectScrubIndex(100, 1, plotLeft, plotWidth), 0);
    assert.equal(projectScrubIndex(100, 4, plotLeft, 0), 0);
  });

  it("round-trips with pointX", () => {
    for (let i = 0; i < 7; i++) {
      const x = pointX(i, 7, plotLeft, plotWidth);
      assert.equal(projectScrubIndex(x, 7, plotLeft, plotWidth), i);
    }
    assert.equal(pointX(99, 7, plotLeft, plotWidth), 310, "pointX clamps too");
  });
});

describe("projectBarIndex", () => {
  it("maps a touch to the bar slot under it, clamped at both ends", () => {
    // 6 slots of 50px starting at x=10.
    assert.equal(projectBarIndex(10, 6, 10, 300), 0);
    assert.equal(projectBarIndex(59.9, 6, 10, 300), 0);
    assert.equal(projectBarIndex(60, 6, 10, 300), 1);
    assert.equal(projectBarIndex(309, 6, 10, 300), 5);
    assert.equal(projectBarIndex(-40, 6, 10, 300), 0);
    assert.equal(projectBarIndex(800, 6, 10, 300), 5);
    assert.equal(projectBarIndex(100, 0, 10, 300), -1);
  });

  it("round-trips with barCenterX", () => {
    for (let i = 0; i < 6; i++) {
      assert.equal(projectBarIndex(barCenterX(i, 6, 10, 300), 6, 10, 300), i);
    }
  });
});

describe("layoutBars", () => {
  it("scales bars against the largest month with a visible minimum", () => {
    const bars = layoutBars([4000, 2000, 0], FRAME, { maxBarWidth: 34, minHeight: 6 });
    assert.equal(bars.length, 3);
    assert.equal(bars[0]!.height, 120, "largest bar fills the plot height");
    assert.equal(bars[0]!.y, 20);
    assert.equal(bars[1]!.height, 60);
    assert.equal(bars[2]!.height, 6, "an empty month keeps a sliver");
    assert.equal(bars[2]!.y + bars[2]!.height, 140, "bars sit on the baseline");
    assert.ok(bars.every((b) => b.width === 34));
    assert.equal(bars[1]!.centerX, 160);
  });

  it("returns no bars for no months", () => {
    assert.deepEqual(layoutBars([], FRAME, { maxBarWidth: 34, minHeight: 6 }), []);
  });
});

describe("layoutBandSteps", () => {
  // Plot: x 10–310 (three 100 px slots), y 20–140.
  it("puts one step per slot, higher economy nearer the top, a gap where there's no band", () => {
    const steps = layoutBandSteps(
      [{ low: 30, high: 50 }, null, { low: 40, high: 45 }],
      FRAME
    );
    assert.deepEqual(steps, [
      { x0: 10, x1: 110, centerX: 60, yTop: 20, yBottom: 140 },
      null,
      { x0: 210, x1: 310, centerX: 260, yTop: 50, yBottom: 80 },
    ]);
  });

  it("keeps a sliver of a range visible", () => {
    const [, thin] = layoutBandSteps(
      [{ low: 30, high: 50 }, { low: 45, high: 45.01 }],
      FRAME,
      0,
      2
    );
    assert.ok(thin!.yBottom - thin!.yTop >= 2);
  });

  it("is empty without a band", () => {
    assert.deepEqual(layoutBandSteps([null, null], FRAME), [null, null]);
    assert.deepEqual(layoutBandSteps([], FRAME), []);
  });
});

describe("buildStepBandPaths", () => {
  it("closes one stepped outline per run of steps, split at gaps", () => {
    const paths = buildStepBandPaths([
      { x0: 0, x1: 10, centerX: 5, yTop: 0, yBottom: 40 },
      { x0: 10, x1: 20, centerX: 15, yTop: 10, yBottom: 30 },
      null,
      { x0: 30, x1: 40, centerX: 35, yTop: 15, yBottom: 25 },
    ]);
    assert.deepEqual(paths, [
      "M 0 0 L 10 0 L 10 10 L 20 10 L 20 30 L 10 30 L 10 40 L 0 40 Z",
      "M 30 15 L 40 15 L 40 25 L 30 25 Z",
    ]);
  });
});
