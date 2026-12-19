/**
 * What a gallery photo's EXIF data says about it: when it was taken (for
 * "Date from photo") and which way up it is (Android's still-photo text
 * recognition ignores the orientation flag). Pure, so it runs under
 * `node --test`.
 */

/** EXIF as the photo picker returns it: tag names to values. */
export type PhotoExif = Record<string, unknown> | null | undefined;

const EXIF_DATE = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/;
const EXIF_OFFSET = /^([+-])(\d{2}):(\d{2})$/;

function parseExifDate(value: unknown, offset: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = EXIF_DATE.exec(value.trim());
  if (!match) return null;
  const [year, month, day, hour, minute, second] = match.slice(1, 7).map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  if (year === 0 || month === 0 || day === 0) return null;

  const zone = typeof offset === "string" ? EXIF_OFFSET.exec(offset.trim()) : null;
  if (zone) {
    const sign = zone[1] === "-" ? -1 : 1;
    const offsetMs = sign * (Number(zone[2]) * 60 + Number(zone[3])) * 60_000;
    return Date.UTC(year, month - 1, day, hour, minute, second) - offsetMs;
  }
  // No offset (Android's picker never passes one): the camera's local wall time.
  const ms = new Date(year, month - 1, day, hour, minute, second).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/**
 * When the photo was taken (epoch ms), or null when its EXIF has no usable
 * date. `DateTime` is when the file was last changed, so it is never used.
 */
export function exifTakenAtMs(exif: PhotoExif): number | null {
  if (!exif) return null;
  return (
    parseExifDate(exif.DateTimeOriginal, exif.OffsetTimeOriginal) ??
    parseExifDate(exif.DateTimeDigitized, exif.OffsetTimeDigitized)
  );
}

const ROTATION_OF_ORIENTATION: Record<number, number> = { 3: 180, 6: 90, 8: 270 };

/**
 * The clockwise turn, in degrees, that stands the photo's pixels upright.
 * Mirrored orientations (rare from a phone camera) are left as they are.
 */
export function exifRotationDegrees(exif: PhotoExif): number {
  // A number on both platforms, but a string would mean the same.
  const orientation = Number(exif?.Orientation);
  return ROTATION_OF_ORIENTATION[orientation] ?? 0;
}
