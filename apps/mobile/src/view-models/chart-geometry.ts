/**
 * Pure chart geometry for the Insights scrubber charts: monotone cubic Bézier
 * paths, bar layout, and gesture x-coordinate → data index projection.
 *
 * The projection helpers carry the `"worklet"` directive so the Pan gesture can
 * call them on the UI thread; under `node --test` the directive is a no-op.
 */

export interface ChartPoint {
  x: number;
  y: number;
}

/** Drawable area inside an SVG canvas of `width` × `height`. */
export interface PlotFrame {
  width: number;
  height: number;
  padLeft: number;
  padRight: number;
  padTop: number;
  padBottom: number;
}

export interface BarRect {
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
}

const round = (n: number) => Math.round(n * 100) / 100;

function plotWidth(frame: PlotFrame): number {
  return Math.max(0, frame.width - frame.padLeft - frame.padRight);
}

function plotHeight(frame: PlotFrame): number {
  return Math.max(0, frame.height - frame.padTop - frame.padBottom);
}

/** Clamp `value` to [min, max]; NaN collapses to `min`. */
export function clamp(value: number, min: number, max: number): number {
  "worklet";
  if (!(value >= min)) return min;
  return value > max ? max : value;
}

/** x of the `index`-th of `count` evenly spaced points spanning the plot. */
export function pointX(
  index: number,
  count: number,
  plotLeft: number,
  plotWidthPx: number
): number {
  "worklet";
  if (count <= 1) return plotLeft + plotWidthPx / 2;
  const i = clamp(Math.round(index), 0, count - 1);
  return plotLeft + (i / (count - 1)) * plotWidthPx;
}

/**
 * Nearest of `count` evenly spaced line-chart points to a touch at `x`
 * (relative to the chart's left edge), clamped to [0, count - 1]; -1 when empty.
 */
export function projectScrubIndex(
  x: number,
  count: number,
  plotLeft: number,
  plotWidthPx: number
): number {
  "worklet";
  if (count <= 0) return -1;
  if (count === 1 || plotWidthPx <= 0) return 0;
  const ratio = clamp((x - plotLeft) / plotWidthPx, 0, 1);
  return Math.round(ratio * (count - 1));
}

/** Centre x of the `index`-th of `count` equal bar slots spanning the plot. */
export function barCenterX(
  index: number,
  count: number,
  plotLeft: number,
  plotWidthPx: number
): number {
  "worklet";
  if (count <= 0) return plotLeft;
  const slot = plotWidthPx / count;
  const i = clamp(Math.round(index), 0, count - 1);
  return plotLeft + slot * i + slot / 2;
}

/**
 * Bar slot under a touch at `x` (relative to the chart's left edge), clamped to
 * [0, count - 1]; -1 when there are no bars.
 */
export function projectBarIndex(
  x: number,
  count: number,
  plotLeft: number,
  plotWidthPx: number
): number {
  "worklet";
  if (count <= 0) return -1;
  if (plotWidthPx <= 0) return 0;
  const slot = plotWidthPx / count;
  return clamp(Math.floor((x - plotLeft) / slot), 0, count - 1);
}

/**
 * Places values as evenly spaced points: the first at the plot's left edge, the
 * last at its right edge, higher values nearer the top. A flat (or single)
 * series sits on the vertical middle.
 *
 * `rangePadding` widens the value range by that fraction of its span at both
 * ends, so the lowest and highest points float clear of the axis floor and top.
 */
export function layoutLinePoints(
  values: readonly number[],
  frame: PlotFrame,
  rangePadding = 0
): ChartPoint[] {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0) return [];
  const w = plotWidth(frame);
  const h = plotHeight(frame);
  const rawMin = Math.min(...finite);
  const rawMax = Math.max(...finite);
  const pad = (rawMax - rawMin) * Math.max(0, rangePadding);
  const min = rawMin - pad;
  const max = rawMax + pad;
  const span = max - min;

  return finite.map((value, i) => ({
    x: round(pointX(i, finite.length, frame.padLeft, w)),
    y: round(
      span > 0
        ? frame.padTop + h - ((value - min) / span) * h
        : frame.padTop + h / 2
    ),
  }));
}

/**
 * Monotone (Fritsch–Carlson) tangents: each Bézier segment stays inside the
 * vertical range of its two end points, so the curve never overshoots the data
 * and never leaves the plot.
 */
function monotoneTangents(points: readonly ChartPoint[]): number[] {
  const n = points.length;
  const secants: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = points[i + 1]!.x - points[i]!.x;
    secants.push(dx > 0 ? (points[i + 1]!.y - points[i]!.y) / dx : 0);
  }

  const tangents: number[] = new Array<number>(n).fill(0);
  tangents[0] = secants[0] ?? 0;
  tangents[n - 1] = secants[n - 2] ?? 0;
  for (let i = 1; i < n - 1; i++) {
    const before = secants[i - 1]!;
    const after = secants[i]!;
    tangents[i] = before * after <= 0 ? 0 : (before + after) / 2;
  }

  for (let i = 0; i < n - 1; i++) {
    const secant = secants[i]!;
    if (secant === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
      continue;
    }
    const a = tangents[i]! / secant;
    const b = tangents[i + 1]! / secant;
    const h = a * a + b * b;
    if (h > 9) {
      const t = 3 / Math.sqrt(h);
      tangents[i] = t * a * secant;
      tangents[i + 1] = t * b * secant;
    }
  }
  return tangents;
}

/** Smooth cubic Bézier SVG path through every point (`M … C …`). */
export function buildSmoothLinePath(points: readonly ChartPoint[]): string {
  if (points.length === 0) return "";
  const first = points[0]!;
  if (points.length === 1) return `M ${round(first.x)} ${round(first.y)}`;

  const tangents = monotoneTangents(points);
  const commands = [`M ${round(first.x)} ${round(first.y)}`];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i]!;
    const p1 = points[i + 1]!;
    const third = (p1.x - p0.x) / 3;
    const c1x = p0.x + third;
    const c1y = p0.y + tangents[i]! * third;
    const c2x = p1.x - third;
    const c2y = p1.y - tangents[i + 1]! * third;
    commands.push(
      `C ${round(c1x)} ${round(c1y)} ${round(c2x)} ${round(c2y)} ${round(p1.x)} ${round(p1.y)}`
    );
  }
  return commands.join(" ");
}

/** The smooth line closed down to `baselineY`, for a gradient area fill. */
export function buildSmoothAreaPath(
  points: readonly ChartPoint[],
  baselineY: number
): string {
  if (points.length < 2) return "";
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return `${buildSmoothLinePath(points)} L ${round(last.x)} ${round(baselineY)} L ${round(first.x)} ${round(baselineY)} Z`;
}

/**
 * Bars in equal slots across the plot, scaled against the largest value and
 * never shorter than `minHeight` so a small month stays visible and touchable.
 */
export function layoutBars(
  values: readonly number[],
  frame: PlotFrame,
  options: { maxBarWidth: number; minHeight: number }
): BarRect[] {
  if (values.length === 0) return [];
  const w = plotWidth(frame);
  const h = plotHeight(frame);
  const max = Math.max(...values.map((v) => (Number.isFinite(v) ? v : 0)), 0);
  const slot = w / values.length;
  const barWidth = Math.min(options.maxBarWidth, slot * 0.56);
  const baseline = frame.padTop + h;

  return values.map((raw, i) => {
    const value = Number.isFinite(raw) && raw > 0 ? raw : 0;
    const height = Math.min(
      h,
      Math.max(options.minHeight, max > 0 ? (value / max) * h : 0)
    );
    const centerX = barCenterX(i, values.length, frame.padLeft, w);
    return {
      x: round(centerX - barWidth / 2),
      y: round(baseline - height),
      width: round(barWidth),
      height: round(height),
      centerX: round(centerX),
    };
  });
}

/** One step of a range band: its slot and the band's top and bottom. */
export interface BandStep {
  x0: number;
  x1: number;
  centerX: number;
  yTop: number;
  yBottom: number;
}

/**
 * Range-band steps in equal slots across the plot (the bar chart's slots),
 * scaled so the lowest low sits on the plot's floor and the highest high on
 * its top, before `rangePadding` (a fraction of the span at both ends). A
 * null span is a gap. A band thinner than `minHeight` px is widened about its
 * middle so a narrow range stays visible.
 */
export function layoutBandSteps(
  spans: readonly ({ low: number; high: number } | null)[],
  frame: PlotFrame,
  rangePadding = 0,
  minHeight = 2
): (BandStep | null)[] {
  const drawable = (s: { low: number; high: number } | null): s is { low: number; high: number } =>
    s !== null && Number.isFinite(s.low) && Number.isFinite(s.high);
  const present = spans.filter(drawable);
  if (present.length === 0) return spans.map(() => null);
  const w = plotWidth(frame);
  const h = plotHeight(frame);
  const rawMin = Math.min(...present.map((s) => s.low));
  const rawMax = Math.max(...present.map((s) => s.high));
  const pad = (rawMax - rawMin) * Math.max(0, rangePadding);
  const min = rawMin - pad;
  const span = rawMax + pad - min;
  const toY = (value: number) =>
    span > 0 ? frame.padTop + h - ((value - min) / span) * h : frame.padTop + h / 2;
  const slot = spans.length > 0 ? w / spans.length : 0;

  return spans.map((s, i) => {
    if (!drawable(s)) return null;
    let yTop = toY(s.high);
    let yBottom = toY(s.low);
    if (yBottom - yTop < minHeight) {
      const middle = (yTop + yBottom) / 2;
      yTop = clamp(middle - minHeight / 2, frame.padTop, frame.padTop + h - minHeight);
      yBottom = yTop + minHeight;
    }
    const x0 = frame.padLeft + slot * i;
    return {
      x0: round(x0),
      x1: round(x0 + slot),
      centerX: round(x0 + slot / 2),
      yTop: round(yTop),
      yBottom: round(yBottom),
    };
  });
}

/**
 * One closed, stepped outline per run of consecutive band steps (gaps split
 * runs): along the tops left to right, then back along the bottoms.
 */
export function buildStepBandPaths(steps: readonly (BandStep | null)[]): string[] {
  const runs: BandStep[][] = [];
  let run: BandStep[] = [];
  for (const step of steps) {
    if (step) {
      run.push(step);
    } else if (run.length > 0) {
      runs.push(run);
      run = [];
    }
  }
  if (run.length > 0) runs.push(run);

  return runs.map((r) => {
    const top = r.flatMap((s) => [`${s.x0} ${s.yTop}`, `${s.x1} ${s.yTop}`]);
    const bottom = [...r].reverse().flatMap((s) => [`${s.x1} ${s.yBottom}`, `${s.x0} ${s.yBottom}`]);
    return `M ${[...top, ...bottom].join(" L ")} Z`;
  });
}
