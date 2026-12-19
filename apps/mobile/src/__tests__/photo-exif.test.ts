/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { exifRotationDegrees, exifTakenAtMs } from "../scan/photo-exif.ts";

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
