/**
 * Builds luma (brightness) planes of instrument clusters for the Scan
 * Reader's gauge tests: a dark panel with an odometer's digits, and a bar or
 * needle fuel gauge drawn on it, optionally with glare or sensor noise. No
 * photos: every image is drawn here.
 */
import type { ScanLumaPlane } from "../scan/scan-reader.ts";

const WIDTH = 320;
const HEIGHT = 240;
/** An unlit panel at night, or in the shade of the visor. */
const PANEL = 18;
const LIT = 225;
const UNLIT = 62;

function blank(): ScanLumaPlane {
  return { width: WIDTH, height: HEIGHT, data: new Uint8Array(WIDTH * HEIGHT).fill(PANEL) };
}

function fillRect(plane: ScanLumaPlane, x: number, y: number, w: number, h: number, level: number) {
  for (
    let row = Math.max(0, Math.round(y));
    row < Math.min(plane.height, Math.round(y + h));
    row++
  ) {
    for (
      let col = Math.max(0, Math.round(x));
      col < Math.min(plane.width, Math.round(x + w));
      col++
    ) {
      plane.data[row * plane.width + col] = level;
    }
  }
}

/** A line `thickness` pixels wide from (x0, y0) to (x1, y1). */
function drawLine(
  plane: ScanLumaPlane,
  [x0, y0]: readonly [number, number],
  [x1, y1]: readonly [number, number],
  thickness: number,
  level: number
) {
  const length = Math.hypot(x1 - x0, y1 - y0);
  for (let row = 0; row < plane.height; row++) {
    for (let col = 0; col < plane.width; col++) {
      // Distance from the pixel to the segment.
      const t = Math.max(
        0,
        Math.min(1, ((col - x0) * (x1 - x0) + (row - y0) * (y1 - y0)) / length ** 2)
      );
      const d = Math.hypot(col - (x0 + t * (x1 - x0)), row - (y0 + t * (y1 - y0)));
      if (d <= thickness / 2) plane.data[row * plane.width + col] = level;
    }
  }
}

/**
 * The odometer's digits along the top, as a segment display draws them:
 * outlines, not solid blocks. Lit whatever the fuel level.
 */
function drawOdometer(plane: ScanLumaPlane) {
  for (let i = 0; i < 5; i++) {
    const x = 90 + i * 26;
    fillRect(plane, x, 20, 16, 4, LIT);
    fillRect(plane, x, 46, 16, 4, LIT);
    fillRect(plane, x, 20, 4, 30, LIT);
    fillRect(plane, x + 12, 20, 4, 30, LIT);
  }
}

export interface BarGaugeOptions {
  barCount: number;
  /** Bars lit, counted from the empty end. */
  lit: number;
  /** Bars stacked bottom (empty) to top, as on many TFT clusters. */
  vertical?: boolean;
  litLevel?: number;
  unlitLevel?: number;
  /** The low-fuel light, lit near the gauge's empty end. */
  lowFuelLight?: boolean;
  /**
   * A temperature gauge above the fuel gauge, drawn just like it: the same
   * number of bars, this many of them lit.
   */
  temperatureLit?: number;
}

/** A cluster with a row of `barCount` bars, the first `lit` of them lit. */
export function barGaugeLuma({
  barCount,
  lit,
  vertical = false,
  litLevel = LIT,
  unlitLevel = UNLIT,
  lowFuelLight = false,
  temperatureLit,
}: BarGaugeOptions): ScanLumaPlane {
  const plane = blank();
  drawOdometer(plane);
  if (temperatureLit !== undefined) {
    for (let i = 0; i < barCount; i++) {
      fillRect(plane, 40 + i * 24, 92, 15, 34, i < temperatureLit ? litLevel : unlitLevel);
    }
  }
  if (lowFuelLight) {
    if (vertical) fillRect(plane, 232, 210, 14, 14, LIT);
    else fillRect(plane, 14, 120, 14, 14, LIT);
  }
  for (let i = 0; i < barCount; i++) {
    const level = i < lit ? litLevel : unlitLevel;
    if (vertical) fillRect(plane, 270, 214 - i * 16, 26, 11, level);
    else fillRect(plane, 40 + i * 24, 150, 15, 34, level);
  }
  return plane;
}

/** A quarter-turn dial: where it turns on, and where E sits. */
interface Dial {
  pivot: readonly [number, number];
  /** E's angle, anticlockwise from 3 o'clock. */
  e: number;
  /** +1 when F is clockwise from E, -1 when anticlockwise. */
  turn: 1 | -1;
}

/** E up and to the left of the pivot, F up and to the right. */
const ARCH: Dial = { pivot: [160, 210], e: (135 * Math.PI) / 180, turn: 1 };
/** Upright, beside the pivot: E below, F above. */
const UPRIGHT: Dial = { pivot: [60, 135], e: (-45 * Math.PI) / 180, turn: -1 };
const SWEEP = Math.PI / 2;

function onDial(dial: Dial, angle: number, radius: number): [number, number] {
  return [dial.pivot[0] + radius * Math.cos(angle), dial.pivot[1] - radius * Math.sin(angle)];
}

/**
 * A cluster with a needle fuel gauge: a lit scale of ticks at each eighth,
 * E to F, and the needle pointing at `eighths` (a fraction is fine).
 */
export function needleGaugeLuma({
  eighths,
  upright = false,
  lowFuelLight = false,
}: {
  eighths: number;
  upright?: boolean;
  /** The low-fuel light, lit just beyond E. */
  lowFuelLight?: boolean;
}): ScanLumaPlane {
  const dial = upright ? UPRIGHT : ARCH;
  const at = (k: number) => dial.e - dial.turn * (k / 8) * SWEEP;
  const plane = blank();
  drawOdometer(plane);
  for (let k = 0; k <= 8; k++) {
    const [x, y] = onDial(dial, at(k), 100);
    const size = k % 4 === 0 ? 7 : 5;
    fillRect(plane, x - size / 2, y - size / 2, size, size, LIT);
  }
  if (lowFuelLight) {
    const [x, y] = onDial(dial, at(0), 125);
    fillRect(plane, x - 7, y - 7, 14, 14, LIT);
  }
  drawLine(plane, dial.pivot, onDial(dial, at(eighths), 82), 4, LIT);
  // The hub the needle turns on.
  fillRect(plane, dial.pivot[0] - 7, dial.pivot[1] - 7, 14, 14, LIT);
  return plane;
}

/** A deterministic random number generator, so noisy images repeat. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/** The same image with sensor noise of standard deviation `sigma` on every pixel. */
export function withNoise(plane: ScanLumaPlane, sigma: number, seed = 1): ScanLumaPlane {
  const next = random(seed);
  const data = plane.data.map((value) => {
    // Box–Muller: a normal sample from two uniform ones.
    const normal = Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
    return clamp(value + sigma * normal);
  });
  return { ...plane, data };
}

/**
 * The same image with a glare spot: sunlight on the cluster's glass, centred
 * at (x, y), brightening everything near it by up to `peak`.
 */
export function withGlare(
  plane: ScanLumaPlane,
  { x, y, radius, peak = 170 }: { x: number; y: number; radius: number; peak?: number }
): ScanLumaPlane {
  const data = plane.data.map((value, i) => {
    const col = i % plane.width;
    const row = Math.floor(i / plane.width);
    const falloff = Math.exp(-((col - x) ** 2 + (row - y) ** 2) / (2 * radius ** 2));
    return clamp(value + peak * falloff);
  });
  return { ...plane, data };
}

/**
 * Where a horizontal bar gauge's bars sit, as fractions of the plane: what a
 * Dashboard Layout learns.
 */
export function barGaugeBox(barCount: number): { x: number; y: number; width: number; height: number } {
  return {
    x: 40 / WIDTH,
    y: 150 / HEIGHT,
    width: ((barCount - 1) * 24 + 15) / WIDTH,
    height: 34 / HEIGHT,
  };
}

/** Where a bar gauge's bars sit, to aim glare at them. */
export function barCentre(index: number): { x: number; y: number } {
  return { x: 40 + index * 24 + 7, y: 167 };
}
