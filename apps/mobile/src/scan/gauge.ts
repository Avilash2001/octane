/**
 * The Scan Reader's gauge half: reads the Gauge Reading off a Dashboard
 * Photo's luma (brightness) plane, knowing the Vehicle's gauge (ADR 0005).
 * Pure TypeScript, like the rest of the Scan Reader.
 *
 * - A bar gauge is a row (or stack) of exactly `barCount` evenly spaced, evenly
 *   lit bars; its lit bars are counted by brightness.
 * - A needle gauge is a long thin shape whose line runs through the centre of
 *   a scale of ticks; the needle's angle along the scale, E to F, is rounded
 *   to eighths.
 * - Reserve is the last bar blinking across frames, or the low-fuel light lit
 *   by an empty gauge.
 *
 * Each frame is searched where the Vehicle's Dashboard Layout says the gauge
 * sits, then whole; one bar level alone is told lit or unlit by the levels the
 * layout learned. Glare, sensor noise, frames that disagree or
 * lit bars that don't run from one end make the reading unsure.
 */
import { NEEDLE_GAUGE_MARKS, type Gauge, type GaugeReading } from "@octane/core";
import { overlaps, type GaugeLayout } from "./dashboard-layout.ts";
import type { ScanBox, ScanLumaPlane } from "./scan-reader.ts";

/** The gauge's suggested Gauge Reading, like the text fields' readings. */
export type ScanGaugeReading =
  | { status: "read"; value: GaugeReading }
  | { status: "unsure"; value: GaugeReading }
  | { status: "not-found" };

/** One frame's look at the gauge: what it shows, and whether to trust it. */
type GaugeFrameReading =
  | { found: false }
  | {
      found: true;
      value: GaugeReading;
      sure: boolean;
      /** Where the gauge sat, as fractions of the plane. */
      box: ScanBox;
      /** Its lit and unlit bars' brightness, as `GaugeLayout` keeps them. */
      lit?: number;
      unlit?: number;
    };

const NOT_FOUND: ScanGaugeReading = { status: "not-found" };

// ---------------------------------------------------------------------------
// Images

/** A brightness image, any scale: one number per pixel, row by row. */
interface Image {
  width: number;
  height: number;
  data: Float32Array;
}

/** The plane shrunk by `factor`, each pixel the mean of its block. */
function shrink(plane: ScanLumaPlane, factor: number): Image {
  const width = Math.floor(plane.width / factor);
  const height = Math.floor(plane.height / factor);
  const data = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let dy = 0; dy < factor; dy++) {
        const row = (y * factor + dy) * plane.width + x * factor;
        for (let dx = 0; dx < factor; dx++) sum += plane.data[row + dx]!;
      }
      data[y * width + x] = sum / (factor * factor);
    }
  }
  return { width, height, data };
}

type Filter = "mean" | "min" | "max";

/** One pass of a separable box filter along rows (`horizontal`) or columns. */
function filterLine(image: Image, radius: number, horizontal: boolean, filter: Filter): Image {
  const { width, height, data: source } = image;
  const data = new Float32Array(width * height);
  const lines = horizontal ? height : width;
  const length = horizontal ? width : height;
  const step = horizontal ? 1 : width;
  for (let line = 0; line < lines; line++) {
    const origin = horizontal ? line * width : line;
    for (let i = 0; i < length; i++) {
      const from = Math.max(0, i - radius);
      const to = Math.min(length - 1, i + radius);
      let result = filter === "min" ? Infinity : filter === "max" ? -Infinity : 0;
      for (let j = from; j <= to; j++) {
        const v = source[origin + j * step]!;
        if (filter === "min") result = Math.min(result, v);
        else if (filter === "max") result = Math.max(result, v);
        else result += v;
      }
      data[origin + i * step] = filter === "mean" ? result / (to - from + 1) : result;
    }
  }
  return { width, height, data };
}

/** A (2r+1)² box filter: blur with "mean", erode with "min", dilate with "max". */
function boxFilter(image: Image, radius: number, filter: Filter): Image {
  return filterLine(filterLine(image, radius, true, filter), radius, false, filter);
}

const average = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/** The value `p` of the way up the data, to the nearest half step (brightness runs -255..255). */
function percentile(data: ArrayLike<number>, p: number): number {
  const bins = new Uint32Array(1024);
  for (let i = 0; i < data.length; i++) {
    const bin = Math.round((data[i]! + 256) * 2);
    bins[Math.max(0, Math.min(1023, bin))]! += 1;
  }
  const target = Math.min(data.length - 1, Math.floor(p * data.length));
  let seen = 0;
  for (let bin = 0; bin < bins.length; bin++) {
    seen += bins[bin]!;
    if (seen > target) return bin / 2 - 256;
  }
  return 0;
}

/** The image's noise, from neighbouring pixels' differences (robust to edges). */
function noiseOf(image: { width: number; height: number; data: ArrayLike<number> }): number {
  const diffs = new Float32Array(image.height * (image.width - 1));
  let n = 0;
  for (let y = 0; y < image.height; y++) {
    for (let x = 1; x < image.width; x++) {
      const i = y * image.width + x;
      diffs[n++] = Math.abs(image.data[i]! - image.data[i - 1]!);
    }
  }
  // The median absolute difference of two normal samples is 0.954σ.
  return percentile(diffs, 0.5) / 0.954;
}

// ---------------------------------------------------------------------------
// Shapes

interface Shape {
  area: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  cx: number;
  cy: number;
  /** Second moments about the centre: how the shape spreads, and along which line. */
  xx: number;
  yy: number;
  xy: number;
}

const widthOf = (s: Shape) => s.maxX - s.minX + 1;
const heightOf = (s: Shape) => s.maxY - s.minY + 1;
/** How much of its bounding box a shape fills: 1 for a solid bar. */
const solidity = (s: Shape) => s.area / (widthOf(s) * heightOf(s));

/** The connected bright shapes of a mask. */
function shapesOf(mask: Uint8Array, width: number, height: number): Shape[] {
  const seen = new Uint8Array(mask.length);
  const shapes: Shape[] = [];
  const stack: number[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    const shape: Shape = {
      area: 0,
      minX: width,
      maxX: 0,
      minY: height,
      maxY: 0,
      cx: 0,
      cy: 0,
      xx: 0,
      yy: 0,
      xy: 0,
    };
    seen[start] = 1;
    stack.push(start);
    while (stack.length > 0) {
      const i = stack.pop()!;
      const x = i % width;
      const y = (i - x) / width;
      shape.area += 1;
      shape.cx += x;
      shape.cy += y;
      shape.xx += x * x;
      shape.yy += y * y;
      shape.xy += x * y;
      shape.minX = Math.min(shape.minX, x);
      shape.maxX = Math.max(shape.maxX, x);
      shape.minY = Math.min(shape.minY, y);
      shape.maxY = Math.max(shape.maxY, y);
      const neighbours = [
        x > 0 ? i - 1 : -1,
        x < width - 1 ? i + 1 : -1,
        y > 0 ? i - width : -1,
        y < height - 1 ? i + width : -1,
      ];
      for (const n of neighbours) {
        if (n >= 0 && mask[n] && !seen[n]) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    shape.cx /= shape.area;
    shape.cy /= shape.area;
    shape.xx = shape.xx / shape.area - shape.cx * shape.cx;
    shape.yy = shape.yy / shape.area - shape.cy * shape.cy;
    shape.xy = shape.xy / shape.area - shape.cx * shape.cy;
    shapes.push(shape);
  }
  return shapes;
}

/**
 * Masks of what stands out from the panel, tried in turn: brighter than the
 * panel as a whole, then brighter than its surroundings along a row or a
 * column at a few scales, which still finds the bars under a patch of glare.
 */
function* masksOf(image: Image): Generator<Uint8Array> {
  const noise = noiseOf(image);
  const threshold = (contrast: Image, floor: number): Uint8Array => {
    const level = Math.max(12, 3 * noise, 0.1 * (percentile(contrast.data, 0.99) - floor));
    return Uint8Array.from(contrast.data, (v) => (v - floor > level ? 1 : 0));
  };
  yield threshold(image, percentile(image.data, 0.5));

  const scale = Math.min(image.width, image.height);
  for (const radius of [scale / 10, scale / 20, scale / 40].map((r) =>
    Math.max(2, Math.round(r))
  )) {
    for (const horizontal of [true, false]) {
      // The panel without anything narrower than the window along the line
      // (an opening): the glare stays, the bars and their gaps go.
      const eroded = filterLine(image, radius, horizontal, "min");
      const surroundings = filterLine(eroded, radius, horizontal, "max");
      const contrast: Image = {
        ...image,
        data: image.data.map((v, i) => v - surroundings.data[i]!),
      };
      yield threshold(contrast, 0);
    }
  }
}

// ---------------------------------------------------------------------------
// Bar gauges

interface Point {
  x: number;
  y: number;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** A run of bars, empty end unknown, in order along the gauge. */
interface BarRun {
  bars: Shape[];
  axis: Axis;
  /** Everything else that stood out alongside it. */
  shapes: readonly Shape[];
}

interface Axis {
  along: (s: Shape) => number;
  across: (s: Shape) => number;
  length: (s: Shape) => number;
  thickness: (s: Shape) => number;
  start: (s: Shape) => number;
  end: (s: Shape) => number;
  acrossStart: (s: Shape) => number;
  acrossEnd: (s: Shape) => number;
}

const HORIZONTAL: Axis = {
  along: (s) => s.cx,
  across: (s) => s.cy,
  length: widthOf,
  thickness: heightOf,
  start: (s) => s.minX,
  end: (s) => s.maxX,
  acrossStart: (s) => s.minY,
  acrossEnd: (s) => s.maxY,
};

const VERTICAL: Axis = {
  along: (s) => s.cy,
  across: (s) => s.cx,
  length: heightOf,
  thickness: widthOf,
  start: (s) => s.minY,
  end: (s) => s.maxY,
  acrossStart: (s) => s.minX,
  acrossEnd: (s) => s.maxX,
};

/** Whether `next` sits after `bar` in line with it, as the gauge's next bar would. */
function inLine(axis: Axis, bar: Shape, next: Shape): boolean {
  if (axis.start(next) <= axis.end(bar)) return false;
  const tolerance = 0.5 * Math.max(axis.thickness(bar), axis.thickness(next));
  // Bars of a gauge share a centre line, or (growing bars) an edge.
  return (
    Math.abs(axis.across(next) - axis.across(bar)) <= tolerance ||
    Math.abs(axis.acrossStart(next) - axis.acrossStart(bar)) <= tolerance ||
    Math.abs(axis.acrossEnd(next) - axis.acrossEnd(bar)) <= tolerance
  );
}

/** Whether two bars look alike: same width along the gauge, give or take. */
function alike(axis: Axis, a: Shape, b: Shape): boolean {
  const ratio = axis.length(a) / axis.length(b);
  return ratio <= 1.6 && ratio >= 1 / 1.6;
}

/** The bar after `bar` in the run, if there is one at the run's pitch. */
function nextBar(
  axis: Axis,
  bar: Shape,
  shapes: readonly Shape[],
  pitch: number | null
): Shape | null {
  let best: Shape | null = null;
  for (const shape of shapes) {
    if (shape === bar || !inLine(axis, bar, shape) || !alike(axis, bar, shape)) continue;
    const step = axis.along(shape) - axis.along(bar);
    if (pitch !== null && Math.abs(step - pitch) > 0.3 * pitch) continue;
    if (!best || step < axis.along(best) - axis.along(bar)) best = shape;
  }
  // Without a pitch yet, the nearest bar sets it: it must be close by.
  if (best && pitch === null && axis.along(best) - axis.along(bar) > 3 * axis.length(bar)) {
    return null;
  }
  return best;
}

/** Every run of exactly `count` evenly spaced, alike bars, along `axis`. */
function barRuns(shapes: readonly Shape[], count: number, axis: Axis): BarRun[] {
  const runs: BarRun[] = [];
  for (const first of shapes) {
    const run = [first];
    let pitch: number | null = null;
    while (run.length < count + 1) {
      const last = run[run.length - 1]!;
      const next = nextBar(axis, last, shapes, pitch);
      if (!next) break;
      pitch ??= axis.along(next) - axis.along(last);
      run.push(next);
    }
    if (run.length !== count) continue;
    // A bar before the first, at the same pitch, makes it a longer row: not this gauge.
    const before = shapes.some(
      (s) => run.length > 1 && nextBar(axis, s, [first], pitch) === first && alike(axis, s, first)
    );
    if (!before) runs.push({ bars: run, axis, shapes });
  }
  return runs;
}

/** Bars: solid shapes, big enough not to be noise. */
function barShapes(shapes: readonly Shape[]): Shape[] {
  return shapes.filter((s) => s.area >= 4 && solidity(s) >= 0.7);
}

/** Every candidate run of `count` bars, under each mask in turn. */
function findBarRuns(image: Image, count: number): BarRun[] {
  const runs: BarRun[] = [];
  for (const mask of masksOf(image)) {
    const shapes = barShapes(shapesOf(mask, image.width, image.height));
    runs.push(...barRuns(shapes, count, HORIZONTAL), ...barRuns(shapes, count, VERTICAL));
  }
  return runs;
}

/** Brightness inside a box of the plane: its mean, and how much it varies. */
interface Patch {
  mean: number;
  spread: number;
}

function patchOf(plane: ScanLumaPlane, x0: number, y0: number, x1: number, y1: number): Patch {
  let sum = 0;
  let squares = 0;
  let n = 0;
  for (let y = Math.max(0, Math.ceil(y0)); y <= Math.min(plane.height - 1, Math.floor(y1)); y++) {
    for (let x = Math.max(0, Math.ceil(x0)); x <= Math.min(plane.width - 1, Math.floor(x1)); x++) {
      const v = plane.data[y * plane.width + x]!;
      sum += v;
      squares += v * v;
      n += 1;
    }
  }
  if (n === 0) return { mean: NaN, spread: Infinity };
  const m = sum / n;
  return { mean: m, spread: Math.sqrt(Math.max(0, squares / n - m * m)) };
}

/** A shape's brightness in the full plane, away from its blurred edges. */
function shapePatch(plane: ScanLumaPlane, bar: Shape, factor: number): Patch {
  const inset = (a: number, b: number) => [a + 0.25 * (b - a), b - 0.25 * (b - a)] as const;
  const [x0, x1] = inset(bar.minX * factor, (bar.maxX + 1) * factor - 1);
  const [y0, y1] = inset(bar.minY * factor, (bar.maxY + 1) * factor - 1);
  return patchOf(plane, x0, y0, x1, y1);
}

/**
 * The panel between two neighbouring bars, in the full plane: dark unless
 * glare lies across the gauge.
 */
function gapPatch(
  plane: ScanLumaPlane,
  { axis }: BarRun,
  a: Shape,
  b: Shape,
  factor: number
): Patch {
  const from = (axis.end(a) + 1) * factor;
  const to = axis.start(b) * factor - 1;
  const acrossFrom = Math.max(axis.acrossStart(a), axis.acrossStart(b)) * factor;
  const acrossTo = (Math.min(axis.acrossEnd(a), axis.acrossEnd(b)) + 1) * factor - 1;
  return axis === HORIZONTAL
    ? patchOf(plane, from, acrossFrom, to, acrossTo)
    : patchOf(plane, acrossFrom, from, acrossTo, to);
}

/** Whether the lit bars run unbroken from one end of the gauge. */
function fromOneEnd(lit: readonly boolean[]): boolean {
  const count = lit.filter(Boolean).length;
  const prefix = lit.every((on, i) => on === i < count);
  const suffix = lit.every((on, i) => on === i >= lit.length - count);
  return prefix || suffix;
}

/** A shape's (or shapes') bounding box as fractions of the plane, from the shrunk image. */
function fractionBox(shapes: readonly Shape[], image: Image): ScanBox {
  const minX = Math.min(...shapes.map((s) => s.minX));
  const maxX = Math.max(...shapes.map((s) => s.maxX));
  const minY = Math.min(...shapes.map((s) => s.minY));
  const maxY = Math.max(...shapes.map((s) => s.maxY));
  return {
    x: minX / image.width,
    y: minY / image.height,
    width: (maxX - minX + 1) / image.width,
    height: (maxY - minY + 1) / image.height,
  };
}

/** The candidates where the layout says the gauge sits; all of them when none does. */
function lookingFirstAt<T>(candidates: T[], boxOf: (c: T) => ScanBox, at: ScanBox | undefined): T[] {
  if (!at) return candidates;
  const placed = candidates.filter((c) => overlaps(boxOf(c), at));
  return placed.length > 0 ? placed : candidates;
}

/** Counts a bar gauge's lit bars in one frame. */
function readBarFrame(
  plane: ScanLumaPlane,
  barCount: number,
  layout: GaugeLayout | undefined
): GaugeFrameReading {
  const factor = Math.max(1, Math.round(plane.width / 160));
  const image = smoothed(plane, factor);
  const panel = percentile(plane.data, 0.5);
  const brightest = percentile(plane.data, 0.995);
  const range = Math.max(1, brightest - panel);
  const noise = noiseOf(plane);

  // A gauge's bars are evenly lit inside; a row of digits isn't (their
  // strokes and holes only blur into blocks when shrunk).
  let best: { run: BarRun; patches: Patch[]; spread: number } | null = null;
  const runs = lookingFirstAt(
    findBarRuns(image, barCount),
    (run) => fractionBox(run.bars, image),
    layout?.box
  );
  for (const run of runs) {
    const patches = run.bars.map((bar) => shapePatch(plane, bar, factor));
    const spread = average(patches.map((p) => p.spread));
    if (!best || spread < best.spread) best = { run, patches, spread };
  }
  if (!best || best.spread > 0.25 * range + 2 * noise) return { found: false };

  const levels = best.patches.map((p) => (p.mean - panel) / range);
  const lit = classify(levels, layout);
  const marks = lit.filter(Boolean).length;
  const { bars } = best.run;
  const gaps = bars.slice(1).map((bar, i) => gapPatch(plane, best.run, bars[i]!, bar, factor));
  const glare = gaps.some((gap) => gap.mean - panel > 0.1 * range);
  const noisy = noise > 0.12 * range;
  const glowing = (shape: Shape) => shapePatch(plane, shape, factor).mean - panel >= 0.5 * range;
  const reserve = marks === 0 && lowFuelLightByBars(best.run, glowing);
  const litLevels = levels.filter((_, i) => lit[i]);
  const unlitLevels = levels.filter((_, i) => !lit[i]);
  return {
    found: true,
    value: reserve ? "reserve" : marks,
    sure: !glare && !noisy && fromOneEnd(lit),
    box: fractionBox(bars, image),
    ...(litLevels.length > 0 ? { lit: average(litLevels) } : {}),
    ...(unlitLevels.length > 0 ? { unlit: average(unlitLevels) } : {}),
  };
}

/**
 * The low-fuel light by an empty bar gauge: a lit lamp near one end of the
 * bars (with none lit, either end could be E), no bar itself.
 */
function lowFuelLightByBars(run: BarRun, glowing: (shape: Shape) => boolean): boolean {
  const { bars, axis, shapes } = run;
  const first = bars[0]!;
  const last = bars[bars.length - 1]!;
  const pitch = (axis.along(last) - axis.along(first)) / (bars.length - 1);
  const barArea = average(bars.map((bar) => bar.area));
  const centre = (s: Shape) => ({ x: s.cx, y: s.cy });
  return shapes.some(
    (shape) =>
      !bars.includes(shape) &&
      shape.area >= barArea / 4 &&
      Math.min(distance(centre(shape), centre(first)), distance(centre(shape), centre(last))) <=
        3 * pitch &&
      glowing(shape)
  );
}

/**
 * The plane shrunk for finding shapes. A noisy one is blurred a little more,
 * so its speckle doesn't break bars apart; a clean one isn't, so the thin
 * gaps between bars stay open.
 */
function smoothed(plane: ScanLumaPlane, factor: number): Image {
  const image = shrink(plane, factor);
  return noiseOf(image) > 8 ? boxFilter(image, 1, "mean") : image;
}

/**
 * Which bars are lit, from their levels (0 the panel, 1 the cluster's
 * brightest). Two clear brightness levels split lit from unlit. One level
 * alone is whichever of the layout's learned lit and unlit levels it is
 * nearer; with none learned, lit when it's near the cluster's brightest (the
 * odometer's digits are lit whenever the ignition is), unlit otherwise.
 */
function classify(levels: readonly number[], layout: GaugeLayout | undefined): boolean[] {
  const sorted = [...levels].sort((a, b) => a - b);
  let gap = 0;
  let split = Infinity;
  for (let i = 1; i < sorted.length; i++) {
    const g = sorted[i]! - sorted[i - 1]!;
    if (g > gap) {
      gap = g;
      split = (sorted[i]! + sorted[i - 1]!) / 2;
    }
  }
  if (gap >= 0.25) return levels.map((level) => level > split);
  const level = average(levels);
  const lit =
    layout?.lit !== undefined && layout.unlit !== undefined
      ? Math.abs(level - layout.lit) < Math.abs(level - layout.unlit)
      : level >= 0.5;
  return levels.map(() => lit);
}

// ---------------------------------------------------------------------------
// Needle gauges

/** A needle: a long thin shape, as its centre line's two ends. */
interface Needle {
  shape: Shape;
  ends: [Point, Point];
  direction: Point;
  length: number;
}

/** The shape as a needle, if it is long and thin enough to be one. */
function needleOf(shape: Shape, scale: number): Needle | null {
  // The principal axis of the shape's spread.
  const half = (shape.xx + shape.yy) / 2;
  const root = Math.sqrt(((shape.xx - shape.yy) / 2) ** 2 + shape.xy ** 2);
  const along = half + root;
  const across = Math.max(half - root, 1 / 12);
  // A uniform line of length L spreads L²/12 along itself.
  const length = Math.sqrt(12 * along);
  const thickness = Math.sqrt(12 * across);
  if (length < 0.08 * scale || length / thickness < 3.5) return null;
  const angle = 0.5 * Math.atan2(2 * shape.xy, shape.xx - shape.yy);
  const direction = { x: Math.cos(angle), y: Math.sin(angle) };
  const end = (sign: number) => ({
    x: shape.cx + (sign * length * direction.x) / 2,
    y: shape.cy + (sign * length * direction.y) / 2,
  });
  return { shape, ends: [end(-1), end(1)], direction, length };
}

const TURN = 2 * Math.PI;
/** How far to turn anticlockwise from angle `a` to angle `b`, in [0, 2π). */
const anticlockwise = (a: number, b: number) => (((b - a) % TURN) + TURN) % TURN;
/** A point's angle around `pivot`, anticlockwise from 3 o'clock as seen (y down). */
const angleAround = (pivot: Point, p: Point) => Math.atan2(pivot.y - p.y, p.x - pivot.x);

/**
 * The dial's marks: the largest set of alike shapes at one distance from a
 * point, and how tightly they keep to it.
 */
function marksAround(
  point: Point,
  shapes: readonly Shape[],
  beyond: number
): { marks: Shape[]; spread: number } {
  const sorted = shapes
    .map((shape) => ({
      shape,
      d: distance(point, { x: shape.cx, y: shape.cy }),
    }))
    .filter(({ d }) => d >= beyond)
    .sort((a, b) => a.d - b.d);
  let best = { marks: [] as Shape[], spread: Infinity };
  let from = 0;
  for (let to = 0; to < sorted.length; to++) {
    while (sorted[to]!.d > sorted[from]!.d * 1.08) from += 1;
    const ring = sorted.slice(from, to + 1);
    // A scale's ticks are alike: a digit, a lamp or a speck at the same distance isn't one.
    const areas = ring.map(({ shape }) => shape.area).sort((a, b) => a - b);
    const typical = areas[Math.floor(areas.length / 2)]!;
    const alikeRing = ring.filter(
      ({ shape }) => shape.area <= 4 * typical && shape.area >= typical / 4
    );
    const spread = sorted[to]!.d / sorted[from]!.d;
    if (
      alikeRing.length > best.marks.length ||
      (alikeRing.length === best.marks.length && spread < best.spread)
    ) {
      best = { marks: alikeRing.map(({ shape }) => shape), spread };
    }
  }
  return best;
}

interface Dial {
  pivot: Point;
  marks: Shape[];
  needle: Needle;
}

/**
 * The dial a needle turns on: its pivot is somewhere on the needle's line,
 * where the most marks of the scale sit at one distance, beyond the tip.
 */
function dialOf(needle: Needle, shapes: readonly Shape[]): Dial | null {
  const others = shapes.filter((s) => s !== needle.shape && s.area <= needle.shape.area / 2);
  let best: Dial | null = null;
  let bestSpread = Infinity;
  const centre = { x: needle.shape.cx, y: needle.shape.cy };
  for (let t = -1.5 * needle.length; t <= 1.5 * needle.length; t += 0.5) {
    const pivot = {
      x: centre.x + t * needle.direction.x,
      y: centre.y + t * needle.direction.y,
    };
    const reach = Math.max(...needle.ends.map((end) => distance(pivot, end)));
    const { marks, spread } = marksAround(pivot, others, 0.9 * reach);
    if (
      marks.length >= 3 &&
      (!best ||
        marks.length > best.marks.length ||
        (marks.length === best.marks.length && spread < bestSpread))
    ) {
      best = { pivot, marks, needle };
      bestSpread = spread;
    }
  }
  return best;
}

/** The needle's position along the scale, E (0) to F (1), and where E is. */
function needleFraction({ pivot, marks, needle }: Dial): { fraction: number; e: Point } | null {
  const angles = marks.map((m) => angleAround(pivot, { x: m.cx, y: m.cy })).sort((a, b) => a - b);
  // The scale is everything but the widest gap between its marks.
  let gapAfter = angles.length - 1;
  let widest = anticlockwise(angles[angles.length - 1]!, angles[0]!);
  for (let i = 0; i < angles.length - 1; i++) {
    const gap = angles[i + 1]! - angles[i]!;
    if (gap > widest) {
      widest = gap;
      gapAfter = i;
    }
  }
  const start = angles[(gapAfter + 1) % angles.length]!;
  const end = angles[gapAfter]!;
  const sweep = TURN - widest;
  if (sweep <= 0) return null;

  // E is the end on the left, or the lower end of an upright scale.
  const radius = distance(pivot, { x: marks[0]!.cx, y: marks[0]!.cy });
  const xOf = (angle: number) => radius * Math.cos(angle);
  const eIsStart =
    Math.abs(xOf(start) - xOf(end)) >= 0.2 * radius
      ? xOf(start) < xOf(end)
      : Math.sin(start) < Math.sin(end);

  const tip = needle.ends.reduce((a, b) => (distance(pivot, a) >= distance(pivot, b) ? a : b));
  const angle = angleAround(pivot, tip);
  let turned = eIsStart ? anticlockwise(start, angle) : anticlockwise(angle, end);
  // Just short of E reads as below it, not round the back of the dial.
  if (turned > sweep + widest / 2) turned -= TURN;
  const eAngle = eIsStart ? start : end;
  const e = {
    x: pivot.x + radius * Math.cos(eAngle),
    y: pivot.y - radius * Math.sin(eAngle),
  };
  return { fraction: turned / sweep, e };
}

/** Reads a needle gauge in eighths in one frame. */
function readNeedleFrame(plane: ScanLumaPlane, layout: GaugeLayout | undefined): GaugeFrameReading {
  const factor = Math.max(1, Math.round(plane.width / 160));
  const image = smoothed(plane, factor);
  const scale = Math.min(image.width, image.height);
  const panel = percentile(plane.data, 0.5);
  const range = Math.max(1, percentile(plane.data, 0.995) - panel);
  const noisy = noiseOf(plane) > 0.12 * range;
  for (const mask of masksOf(image)) {
    const shapes = shapesOf(mask, image.width, image.height);
    const dials: Dial[] = [];
    for (const shape of shapes) {
      const needle = needleOf(shape, scale);
      const dial = needle && dialOf(needle, shapes);
      if (dial) dials.push(dial);
    }
    let best: Dial | null = null;
    for (const dial of lookingFirstAt(dials, (d) => fractionBox([d.needle.shape], image), layout?.box)) {
      if (!best || dial.marks.length > best.marks.length) best = dial;
    }
    const read = best && needleFraction(best);
    if (!best || !read) continue;
    const marks = Math.max(
      0,
      Math.min(NEEDLE_GAUGE_MARKS, Math.round(read.fraction * NEEDLE_GAUGE_MARKS))
    );
    const dial = best;
    const radius = distance(dial.pivot, read.e);
    // The low-fuel light: a lit lamp near E, bigger than a tick, no part of the dial.
    const tick = average(dial.marks.map((m) => m.area));
    const reserve =
      marks === 0 &&
      shapes.some(
        (shape) =>
          shape !== dial.needle.shape &&
          !dial.marks.includes(shape) &&
          shape.area >= 2 * tick &&
          distance({ x: shape.cx, y: shape.cy }, read.e) <= 0.6 * radius &&
          shapePatch(plane, shape, factor).mean - panel >= 0.5 * range
      );
    return {
      found: true,
      value: reserve ? "reserve" : marks,
      sure: !noisy,
      box: fractionBox([dial.needle.shape, ...dial.marks], image),
    };
  }
  return { found: false };
}

// ---------------------------------------------------------------------------
// Across frames

/** Each frame's reading, kept so a live capture reads each frame once. */
const frameReadings = new WeakMap<ScanLumaPlane, Map<string, GaugeFrameReading>>();

function readFrame(
  luma: ScanLumaPlane,
  gauge: Gauge,
  layout: GaugeLayout | undefined
): GaugeFrameReading {
  const shape = gauge.type === "bars" ? `bars:${gauge.barCount}` : "needle";
  const key = layout ? `${shape}@${JSON.stringify(layout)}` : shape;
  let readings = frameReadings.get(luma);
  if (!readings) frameReadings.set(luma, (readings = new Map()));
  let reading = readings.get(key);
  if (!reading) {
    reading =
      gauge.type === "bars"
        ? readBarFrame(luma, gauge.barCount, layout)
        : readNeedleFrame(luma, layout);
    readings.set(key, reading);
  }
  return reading;
}

type FoundReading = Extract<GaugeFrameReading, { found: true }>;

function foundReadings(
  lumas: readonly (ScanLumaPlane | undefined)[],
  gauge: Gauge,
  layout: GaugeLayout | undefined
): FoundReading[] {
  return lumas
    .filter((luma): luma is ScanLumaPlane => luma !== undefined)
    .map((luma) => readFrame(luma, gauge, layout))
    .filter((r): r is FoundReading => r.found);
}

/**
 * The Gauge Reading across a capture's frames, for the Vehicle's gauge: the
 * marks most frames agree on, or Reserve when the last bar blinks, lit in
 * some frames and dark in others. A Dashboard Layout says where to look
 * first, and how its lit and unlit bars look.
 */
export function readGauge(
  lumas: readonly (ScanLumaPlane | undefined)[],
  gauge: Gauge,
  layout?: GaugeLayout | null
): ScanGaugeReading {
  const readings = foundReadings(lumas, gauge, layout ?? undefined);
  if (readings.length === 0) return NOT_FOUND;

  const seen = new Set(readings.map((r) => r.value));
  const allSure = readings.every((r) => r.sure);
  // The last bar blinking: lit in some frames, dark in others.
  if (
    gauge.type === "bars" &&
    seen.has(0) &&
    seen.has(1) &&
    [...seen].every((v) => v === 0 || v === 1 || v === "reserve")
  ) {
    return { status: allSure ? "read" : "unsure", value: "reserve" };
  }

  const counts = new Map<GaugeReading, number>();
  let winner = readings[0]!.value;
  for (const { value } of readings) {
    const count = (counts.get(value) ?? 0) + 1;
    counts.set(value, count);
    if (count >= (counts.get(winner) ?? 0)) winner = value;
  }
  // Trusted when the frames agree, give or take a stray one, and each was clear.
  const agreed = (counts.get(winner) ?? 0) / readings.length >= 2 / 3;
  return { status: agreed && allSure ? "read" : "unsure", value: winner };
}

/**
 * What a capture learned of the gauge for the Dashboard Layout: where it sat
 * in the latest frame that found it, and its lit and unlit bars' brightness
 * across the frames; null when no frame found it.
 */
export function gaugeLayoutOf(
  lumas: readonly (ScanLumaPlane | undefined)[],
  gauge: Gauge,
  layout?: GaugeLayout | null
): GaugeLayout | null {
  const readings = foundReadings(lumas, gauge, layout ?? undefined);
  const latest = readings[readings.length - 1];
  if (!latest) return null;
  const lits = readings.flatMap((r) => (r.lit === undefined ? [] : [r.lit]));
  const unlits = readings.flatMap((r) => (r.unlit === undefined ? [] : [r.unlit]));
  return {
    box: latest.box,
    ...(lits.length > 0 ? { lit: average(lits) } : {}),
    ...(unlits.length > 0 ? { unlit: average(unlits) } : {}),
  };
}
