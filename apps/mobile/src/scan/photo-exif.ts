/**
 * What a photo's EXIF data says about it: when it was taken (for "Date from
 * photo") and which way up it is (Android's still-photo text recognition and
 * image decoding ignore the orientation flag). Pure, so it runs under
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

const EXIF_ORIENTATION_TAG = 0x0112;

/**
 * The clockwise turn, in degrees, that stands a JPEG's pixels upright, read
 * from the Exif orientation in its first bytes: for a file the camera wrote,
 * which no photo picker has read the EXIF of. No turn for a file without one.
 */
export function jpegRotationDegrees(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 4 || view.getUint16(0) !== 0xffd8) return 0;
  let at = 2;
  while (at + 4 <= bytes.length) {
    const marker = view.getUint16(at);
    // The start of the image data, past every metadata segment.
    if (marker === 0xffda || (marker & 0xff00) !== 0xff00) return 0;
    const length = view.getUint16(at + 2);
    if (marker === 0xffe1) return exifSegmentRotation(view, at + 4, at + 2 + length);
    at += 2 + length;
  }
  return 0;
}

/** The orientation's turn in an APP1 segment's Exif data, from `start` to `end`. */
function exifSegmentRotation(view: DataView, start: number, end: number): number {
  const fits = (offset: number, size: number) => offset + size <= Math.min(end, view.byteLength);
  // "Exif" and two zero bytes, then a TIFF header.
  if (!fits(start, 14) || view.getUint32(start) !== 0x45786966) return 0;
  const tiff = start + 6;
  const little = view.getUint16(tiff) === 0x4949;
  const ifd = tiff + view.getUint32(tiff + 4, little);
  if (!fits(ifd, 2)) return 0;
  const entries = view.getUint16(ifd, little);
  for (let i = 0; i < entries; i++) {
    const entry = ifd + 2 + i * 12;
    if (!fits(entry, 12)) return 0;
    if (view.getUint16(entry, little) === EXIF_ORIENTATION_TAG) {
      return exifRotationDegrees({ Orientation: view.getUint16(entry + 8, little) });
    }
  }
  return 0;
}
