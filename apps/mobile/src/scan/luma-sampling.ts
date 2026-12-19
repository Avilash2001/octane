/**
 * Turns a camera frame's (or a still photo's) pixels into the small, upright
 * luma (brightness) plane the Scan Reader's gauge analysis reads. Runs inside
 * the camera's frame worklet (hence the `"worklet"` directives), and is pure,
 * so it also runs under `node --test`.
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

/** The long side of the luma plane the gauge analysis reads, in pixels. */
export const LONG_SIDE = 320;

/** Where each colour sits among a pixel's bytes. */
interface Channels {
  bytesPerPixel: number;
  red: number;
  green: number;
  blue: number;
}

/** A pixel's brightness (Rec. 601 luma) from its red, green and blue bytes. */
function lumaOfRgb(pixels: Uint8Array, i: number, { red, green, blue }: Channels): number {
  "worklet";
  return (
    0.299 * (pixels[i + red] ?? 0) + 0.587 * (pixels[i + green] ?? 0) + 0.114 * (pixels[i + blue] ?? 0)
  );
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
  longSide = LONG_SIDE
): ScanLumaPlane<number[]> {
  "worklet";
  const { width, height, bytesPerRow, format, orientation } = layout;
  const sideways = orientation === "left" || orientation === "right";
  const uprightWidth = sideways ? height : width;
  const uprightHeight = sideways ? width : height;
  const step = Math.max(1, Math.ceil(Math.max(uprightWidth, uprightHeight) / longSide));
  const outWidth = Math.floor(uprightWidth / step);
  const outHeight = Math.floor(uprightHeight / step);

  const channels: Channels | null =
    format === "y"
      ? null
      : {
          bytesPerPixel: format === "rgb" ? Math.floor(bytesPerRow / width) : 4,
          red: format === "bgra" ? 2 : 0,
          green: 1,
          blue: format === "bgra" ? 0 : 2,
        };
  const bytesPerPixel = channels?.bytesPerPixel ?? 1;

  const brightnessAt = (x: number, y: number): number => {
    const i = y * bytesPerRow + x * bytesPerPixel;
    if (!channels) return pixels[i] ?? 0;
    return lumaOfRgb(pixels, i, channels);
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

/** Byte orders a decoded photo's pixels come in (react-native-nitro-image's `PixelFormat`). */
export type PhotoPixelFormat =
  | "ARGB"
  | "BGRA"
  | "ABGR"
  | "RGBA"
  | "XRGB"
  | "BGRX"
  | "XBGR"
  | "RGBX"
  | "RGB"
  | "BGR"
  | "unknown";

const PHOTO_CHANNELS: Record<Exclude<PhotoPixelFormat, "unknown">, Channels> = {
  ARGB: { bytesPerPixel: 4, red: 1, green: 2, blue: 3 },
  XRGB: { bytesPerPixel: 4, red: 1, green: 2, blue: 3 },
  BGRA: { bytesPerPixel: 4, red: 2, green: 1, blue: 0 },
  BGRX: { bytesPerPixel: 4, red: 2, green: 1, blue: 0 },
  ABGR: { bytesPerPixel: 4, red: 3, green: 2, blue: 1 },
  XBGR: { bytesPerPixel: 4, red: 3, green: 2, blue: 1 },
  RGBA: { bytesPerPixel: 4, red: 0, green: 1, blue: 2 },
  RGBX: { bytesPerPixel: 4, red: 0, green: 1, blue: 2 },
  RGB: { bytesPerPixel: 3, red: 0, green: 1, blue: 2 },
  BGR: { bytesPerPixel: 3, red: 2, green: 1, blue: 0 },
};

/**
 * A still photo's brightness plane, from its decoded, upright pixels
 * (tightly packed rows), shrunk as a camera frame's is. Null for a byte
 * order it doesn't know: the gauge then goes unread, the text still counts.
 */
export function photoLuma({
  pixels,
  width,
  height,
  pixelFormat,
}: {
  pixels: Uint8Array;
  width: number;
  height: number;
  pixelFormat: PhotoPixelFormat;
}): ScanLumaPlane | null {
  if (pixelFormat === "unknown") return null;
  const channels = PHOTO_CHANNELS[pixelFormat];
  const bytesPerRow = width * channels.bytesPerPixel;
  const step = Math.max(1, Math.ceil(Math.max(width, height) / LONG_SIDE));
  const outWidth = Math.floor(width / step);
  const outHeight = Math.floor(height / step);
  const data = new Uint8Array(outWidth * outHeight);
  for (let v = 0; v < outHeight; v++) {
    for (let u = 0; u < outWidth; u++) {
      // Each block's centre pixel: a full-size photo is shrunk before it gets here.
      const x = u * step + Math.floor(step / 2);
      const y = v * step + Math.floor(step / 2);
      data[v * outWidth + u] = Math.round(
        lumaOfRgb(pixels, y * bytesPerRow + x * channels.bytesPerPixel, channels)
      );
    }
  }
  return { width: outWidth, height: outHeight, data };
}
