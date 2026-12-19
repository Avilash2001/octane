/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { exifRotationDegrees, exifTakenAtMs, jpegRotationDegrees } from "../scan/photo-exif.ts";

describe("exifTakenAtMs", () => {
  it("reads when the photo was taken as local wall time when no offset is given (Android)", () => {
    assert.equal(
      exifTakenAtMs({ DateTimeOriginal: "2026:12:17 18:42:05" }),
      new Date(2026, 11, 17, 18, 42, 5).getTime()
    );
  });

  it("honours the offset the camera recorded (iOS)", () => {
    assert.equal(
      exifTakenAtMs({ DateTimeOriginal: "2026:12:17 18:42:05", OffsetTimeOriginal: "+05:30" }),
      Date.UTC(2026, 11, 17, 13, 12, 5)
    );
  });

  it("falls back to when it was digitised, but never to when the file was last changed", () => {
    assert.equal(
      exifTakenAtMs({ DateTimeDigitized: "2026:12:16 07:00:00", DateTime: "2026:12:18 09:00:00" }),
      new Date(2026, 11, 16, 7, 0, 0).getTime()
    );
    assert.equal(exifTakenAtMs({ DateTime: "2026:12:18 09:00:00" }), null);
  });

  it("gives null for a photo with no usable date", () => {
    assert.equal(exifTakenAtMs(null), null);
    assert.equal(exifTakenAtMs(undefined), null);
    assert.equal(exifTakenAtMs({}), null);
    assert.equal(exifTakenAtMs({ DateTimeOriginal: "0000:00:00 00:00:00" }), null);
    assert.equal(exifTakenAtMs({ DateTimeOriginal: "    :  :     :  :  " }), null);
    assert.equal(exifTakenAtMs({ DateTimeOriginal: 42 }), null);
  });
});

describe("exifRotationDegrees", () => {
  it("turns the EXIF orientation into the clockwise turn that stands the photo upright", () => {
    assert.equal(exifRotationDegrees({ Orientation: 1 }), 0);
    assert.equal(exifRotationDegrees({ Orientation: 3 }), 180);
    assert.equal(exifRotationDegrees({ Orientation: 6 }), 90);
    assert.equal(exifRotationDegrees({ Orientation: 8 }), 270);
  });

  it("leaves a photo with no (or a mirrored) orientation as it is", () => {
    assert.equal(exifRotationDegrees(null), 0);
    assert.equal(exifRotationDegrees({}), 0);
    assert.equal(exifRotationDegrees({ Orientation: 2 }), 0);
  });
});

describe("jpegRotationDegrees", () => {
  /** A JPEG's first bytes: SOI, then an APP1 Exif segment whose IFD0 holds `Orientation`. */
  function jpegWithOrientation(orientation: number, littleEndian: boolean): Uint8Array {
    const u16 = (n: number) => (littleEndian ? [n & 0xff, n >> 8] : [n >> 8, n & 0xff]);
    const u32 = (n: number) =>
      littleEndian
        ? [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, n >>> 24]
        : [n >>> 24, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
    const tiff = [
      ...(littleEndian ? [0x49, 0x49] : [0x4d, 0x4d]),
      ...u16(42),
      ...u32(8),
      ...u16(2), // two entries: a width tag first, then Orientation
      ...u16(0x0100), ...u16(3), ...u32(1), ...u16(4000), 0, 0,
      ...u16(0x0112), ...u16(3), ...u32(1), ...u16(orientation), 0, 0,
      ...u32(0),
    ];
    const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
    const length = exif.length + 2;
    return Uint8Array.from([
      0xff, 0xd8,
      // A JFIF APP0 segment comes first in many files.
      0xff, 0xe0, 0, 4, 0, 0,
      0xff, 0xe1, length >> 8, length & 0xff, ...exif,
      0xff, 0xda,
    ]);
  }

  it("reads the turn that stands the pixels upright, in either byte order", () => {
    for (const littleEndian of [true, false]) {
      assert.equal(jpegRotationDegrees(jpegWithOrientation(6, littleEndian)), 90);
      assert.equal(jpegRotationDegrees(jpegWithOrientation(3, littleEndian)), 180);
      assert.equal(jpegRotationDegrees(jpegWithOrientation(8, littleEndian)), 270);
      assert.equal(jpegRotationDegrees(jpegWithOrientation(1, littleEndian)), 0);
    }
  });

  it("is no turn for a file with no Exif, or one that isn't a JPEG", () => {
    assert.equal(jpegRotationDegrees(Uint8Array.from([0xff, 0xd8, 0xff, 0xda])), 0);
    assert.equal(jpegRotationDegrees(Uint8Array.from([0x89, 0x50, 0x4e, 0x47])), 0);
    assert.equal(jpegRotationDegrees(new Uint8Array(0)), 0);
  });

  it("is no turn when the bytes stop short", () => {
    assert.equal(jpegRotationDegrees(jpegWithOrientation(6, true).slice(0, 20)), 0);
  });
});
