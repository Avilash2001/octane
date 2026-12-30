import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  limitBounds,
  parameterRange,
  type ParametricLimit,
} from "../parametric-limits.ts";

/**
 * The slow, obvious method: Floyd–Warshall over the limits at one fixed p.
 * dist[i][j] is the tightest bound on x[j] − x[i] the limits imply, and the
 * limits can hold exactly when no dist[i][i] is negative (a negative cycle).
 */
function bruteForce(
  nodeCount: number,
  limits: readonly ParametricLimit[],
  p: number
): number[][] {
  const dist = Array.from({ length: nodeCount }, (_, i) =>
    Array.from({ length: nodeCount }, (_, j) => (i === j ? 0 : Infinity))
  );
  for (const limit of limits) {
    const weight = limit.constant + limit.slope * p;
    if (weight < dist[limit.from]![limit.to]!) {
      dist[limit.from]![limit.to] = weight;
    }
  }
  for (let k = 0; k < nodeCount; k++) {
    for (let i = 0; i < nodeCount; i++) {
      for (let j = 0; j < nodeCount; j++) {
        const through = dist[i]![k]! + dist[k]![j]!;
        if (through < dist[i]![j]!) dist[i]![j] = through;
      }
    }
  }
  return dist;
}

function canHold(
  nodeCount: number,
  limits: readonly ParametricLimit[],
  p: number
): boolean {
  const dist = bruteForce(nodeCount, limits, p);
  return dist.every((row, i) => row[i]! >= -1e-9);
}

/** A tiny seeded generator, so every run checks the same systems. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function describeSystem(
  seed: number,
  nodeCount: number,
  limits: readonly ParametricLimit[]
): string {
  return `seed ${seed}, nodeCount ${nodeCount}, limits ${JSON.stringify(limits)}`;
}

describe("parameterRange, by hand", () => {
  it("is null when no p can make the limits hold", () => {
    // x[1] − x[0] ≤ −1 and x[0] − x[1] ≤ −1 cannot both hold, at any p.
    const limits = [
      { from: 0, to: 1, constant: -1, slope: 0 },
      { from: 1, to: 0, constant: -1, slope: 0 },
    ];
    assert.equal(parameterRange(2, limits, 1), null);
  });

  it("has no upper end when larger p only loosens the limits", () => {
    // 0 ≤ x[1] − x[0] ≤ p − 2, so p must be at least 2 and may grow freely.
    const limits = [
      { from: 0, to: 1, constant: -2, slope: 1 },
      { from: 1, to: 0, constant: 0, slope: 0 },
    ];
    assert.deepEqual(parameterRange(2, limits, 1), { low: 2, high: Infinity });
  });

  it("can be a single p", () => {
    // 0 ≤ x[1] − x[0] ≤ p − 2 and x[1] − x[0] ≤ 2 − p: only p = 2 works.
    const limits = [
      { from: 0, to: 1, constant: -2, slope: 1 },
      { from: 0, to: 1, constant: 2, slope: -1 },
      { from: 1, to: 0, constant: 0, slope: 0 },
    ];
    assert.deepEqual(parameterRange(2, limits, 1), { low: 2, high: 2 });
  });

  it("can be bounded at both ends", () => {
    // 0 ≤ x[1] − x[0] ≤ p − 2 and x[1] − x[0] ≤ 5 − p, so 2 ≤ p ≤ 5.
    const limits = [
      { from: 0, to: 1, constant: -2, slope: 1 },
      { from: 0, to: 1, constant: 5, slope: -1 },
      { from: 1, to: 0, constant: 0, slope: 0 },
    ];
    assert.deepEqual(parameterRange(2, limits, 1), { low: 2, high: 5 });
  });
});

describe("parameterRange and limitBounds against Floyd–Warshall", () => {
  it("agree on a few hundred small random systems", () => {
    for (let trial = 0; trial < 300; trial++) {
      const seed = 950_000 + trial;
      const random = seededRandom(seed);
      const pick = (low: number, high: number) =>
        low + Math.floor(random() * (high - low + 1));
      const nodeCount = pick(2, 5);
      const limits: ParametricLimit[] = Array.from(
        { length: pick(2, 12) },
        () => ({
          from: pick(0, nodeCount - 1),
          to: pick(0, nodeCount - 1),
          constant: pick(-5, 5),
          slope: pick(-2, 2),
        })
      );
      const where = describeSystem(seed, nodeCount, limits);
      const range = parameterRange(nodeCount, limits, 1);

      if (range === null) {
        for (const p of [0, 0.5, 1, 2, 5, 10, 50, 200]) {
          assert.ok(!canHold(nodeCount, limits, p), `${where}: p=${p} holds but range is null`);
        }
        continue;
      }

      assert.ok(range.low >= 0, `${where}: low ${range.low} is negative`);
      assert.ok(range.high >= range.low, `${where}: high ${range.high} is below low ${range.low}`);

      // The ends themselves, and just inside them, can hold; just outside cannot.
      const step = 1e-4;
      assert.ok(canHold(nodeCount, limits, range.low), `${where}: low end does not hold`);
      if (range.low > step) {
        assert.ok(
          !canHold(nodeCount, limits, range.low - step),
          `${where}: just below low holds`
        );
      }
      if (range.high === Infinity) {
        assert.ok(canHold(nodeCount, limits, range.low + 100), `${where}: far above low does not hold`);
      } else {
        assert.ok(canHold(nodeCount, limits, range.high), `${where}: high end does not hold`);
        assert.ok(
          !canHold(nodeCount, limits, range.high + step),
          `${where}: just above high holds`
        );
      }
      if (range.high - range.low > 2 * step) {
        assert.ok(canHold(nodeCount, limits, range.low + step), `${where}: just above low does not hold`);
        if (range.high !== Infinity) {
          assert.ok(
            canHold(nodeCount, limits, range.high - step),
            `${where}: just below high does not hold`
          );
        }
      }

      // A grid of p values: Floyd–Warshall agrees with the interval.
      for (let p = 0; p <= 20; p += 0.25) {
        if (Math.abs(p - range.low) < 1e-6 || Math.abs(p - range.high) < 1e-6) continue;
        const inside: boolean = p > range.low && p < range.high;
        assert.equal(canHold(nodeCount, limits, p), inside, `${where}: disagreement at p=${p}`);
      }

      // limitBounds, in both directions, from every anchor, at a workable p.
      const p =
        range.high === Infinity
          ? range.low + 1
          : (range.low + range.high) / 2;
      const dist = bruteForce(nodeCount, limits, p);
      for (let anchor = 0; anchor < nodeCount; anchor++) {
        const from = limitBounds(nodeCount, limits, p, anchor, "from");
        const to = limitBounds(nodeCount, limits, p, anchor, "to");
        for (let node = 0; node < nodeCount; node++) {
          const expectedFrom = dist[anchor]![node]!;
          const expectedTo = dist[node]![anchor]!;
          assert.ok(
            from[node] === expectedFrom ||
              Math.abs(from[node]! - expectedFrom) < 1e-6,
            `${where}: limitBounds from ${anchor} to ${node} at p=${p} is ${from[node]}, Floyd–Warshall says ${expectedFrom}`
          );
          assert.ok(
            to[node] === expectedTo || Math.abs(to[node]! - expectedTo) < 1e-6,
            `${where}: limitBounds to ${anchor} from ${node} at p=${p} is ${to[node]}, Floyd–Warshall says ${expectedTo}`
          );
        }
      }
    }
  });
});
