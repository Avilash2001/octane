/**
 * Turns a camera frame's pixels into the small, upright luma (brightness)
 * plane the Scan Reader's gauge analysis reads. Runs inside the camera's frame
 * worklet (hence the `"worklet"` directive), and is pure, so it also runs
 * under `node --test`.
 */

/** How a frame's pixels sit in its buffer. */
export interface PixelLayout {
  width: number;
  height: number;
  bytesPerRow: number;
  /**
   * "y": a YUV frame's Y plane, one byte per pixel. The rest are interleaved
   * colour, 4 bytes per pixel ("rgb" may pack 3: read from `bytesPerRow`).
   */
  format: "y" | "rgba" | "bgra" | "rgb";
  /**
   * How the pixels are turned from upright, as VisionCamera reports it:
   * "right" is a quarter turn clockwise (upright's top on the right).
   */
  orientation: "up" | "right" | "down" | "left";
}

/**
 * A brightness (luma) plane, one value per pixel, row by row: the Scan
 * Reader's bytes by default, a plain array where it crosses from the worklet
 * to the JS thread, floats inside the gauge analysis.
 */
export interface ScanLumaPlane<Data extends ArrayLike<number> = Uint8Array> {
  width: number;
  height: number;
  data: Data;
}

/**
 * The frame's brightness, turned upright and shrunk (each pixel the mean of
 * its block, sampled 2×2 at most to keep a big frame cheap) so its long side
 * is at most `longSide`.
 */
export function sampleLuma(
  pixels: Uint8Array,
  layout: PixelLayout,
  longSide = 320
): ScanLumaPlane<number[]> {
  "worklet";
  const { width, height, bytesPerRow, format, orientation } = layout;
  const sideways = orientation === "left" || orientation === "right";
  const uprightWidth = sideways ? height : width;
  const uprightHeight = sideways ? width : height;
  const step = Math.max(1, Math.ceil(Math.max(uprightWidth, uprightHeight) / longSide));
  const outWidth = Math.floor(uprightWidth / step);
  const outHeight = Math.floor(uprightHeight / step);

  const bytesPerPixel = format === "y" ? 1 : format === "rgb" ? Math.floor(bytesPerRow / width) : 4;
  const red = format === "bgra" ? 2 : 0;
  const blue = format === "bgra" ? 0 : 2;

  const brightnessAt = (x: number, y: number): number => {
    const i = y * bytesPerRow + x * bytesPerPixel;
    if (format === "y") return pixels[i] ?? 0;
    return (
      0.299 * (pixels[i + red] ?? 0) + 0.587 * (pixels[i + 1] ?? 0) + 0.114 * (pixels[i + blue] ?? 0)
    );
  };

  const samples = Math.min(step, 2);
  const offset = (k: number) => Math.floor(((k + 0.5) * step) / samples);
  const data: number[] = new Array(outWidth * outHeight);
  for (let v = 0; v < outHeight; v++) {
    for (let u = 0; u < outWidth; u++) {
      let sum = 0;
      for (let dv = 0; dv < samples; dv++) {
        for (let du = 0; du < samples; du++) {
          const ux = u * step + offset(du);
          const uy = v * step + offset(dv);
          // Where the upright pixel (ux, uy) sits in the turned buffer.
          let x = ux;
          let y = uy;
          if (orientation === "right") {
            x = width - 1 - uy;
            y = ux;
          } else if (orientation === "left") {
            x = uy;
            y = height - 1 - ux;
          } else if (orientation === "down") {
            x = width - 1 - ux;
            y = height - 1 - uy;
          }
          sum += brightnessAt(x, y);
        }
      }
      data[v * outWidth + u] = Math.round(sum / (samples * samples));
    }
  }
  return { width: outWidth, height: outHeight, data };
}
