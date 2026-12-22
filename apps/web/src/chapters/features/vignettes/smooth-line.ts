/** A point of a chart's line, in the units of its SVG viewBox. */
export interface LinePoint {
  x: number;
  y: number;
}

/**
 * An SVG path that runs smoothly through every point, left to right, and never
 * swings past one: a reading is a peak or a dip only if its own figure is. The
 * app's charts are drawn by the same rule (chart-geometry.ts in apps/mobile).
 */
export function smoothLine(points: readonly LinePoint[]): string {
  const slopes = points.slice(1).map((to, i) => (to.y - points[i]!.y) / (to.x - points[i]!.x));
  /** How steeply the line passes through a point: flat at a peak or a dip, else between its two sides' slopes. */
  const steepness = points.map((_, i) => {
    const before = slopes[i - 1] ?? slopes[i]!;
    const after = slopes[i] ?? before;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });

  const at = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const curves = points.slice(1).map((to, i) => {
    const from = points[i]!;
    const third = (to.x - from.x) / 3;
    return `C ${[
      at(from.x + third, from.y + steepness[i]! * third),
      at(to.x - third, to.y - steepness[i + 1]! * third),
      at(to.x, to.y),
    ].join(", ")}`;
  });
  return [`M ${at(points[0]!.x, points[0]!.y)}`, ...curves].join(" ");
}
