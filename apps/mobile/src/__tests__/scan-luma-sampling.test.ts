/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { photoLuma, sampleLuma } from "../scan/luma-sampling.ts";

/**
 * A 3×2 picture, upright:
 *   10 20 30
 *   40 50 60
 */
const UPRIGHT = [
  [10, 20, 30],
  [40, 50, 60],
];

describe("sampleLuma: the brightness plane a camera frame hands the Scan Reader", () => {
  it("reads a Y plane as it is, skipping each row's padding", () => {
    const pixels = Uint8Array.from([10, 20, 30, 0, 40, 50, 60, 0]);
    const luma = sampleLuma(pixels, {
      width: 3,
      height: 2,
      bytesPerRow: 4,
      format: "y",
      orientation: "up",
    });
    assert.deepEqual(luma, { width: 3, height: 2, data: UPRIGHT.flat() });
  });

  it("turns RGB pixels into brightness", () => {
    // White, black, pure green; as RGBA and as BGRA.
    const rgba = Uint8Array.from([255, 255, 255, 255, 0, 0, 0, 255, 0, 255, 0, 255]);
    const bgra = Uint8Array.from([255, 255, 255, 255, 0, 0, 0, 255, 0, 255, 0, 255]);
    for (const [format, pixels] of [
      ["rgba", rgba],
      ["bgra", bgra],
    ] as const) {
      const luma = sampleLuma(pixels, {
        width: 3,
        height: 1,
        bytesPerRow: 12,
        format,
        orientation: "up",
      });
      assert.deepEqual(luma.data, [255, 0, 150], format);
    }
    const red = sampleLuma(Uint8Array.from([255, 0, 0, 255]), {
      width: 1,
      height: 1,
      bytesPerRow: 4,
      format: "rgba",
      orientation: "up",
    });
    const blue = sampleLuma(Uint8Array.from([255, 0, 0, 255]), {
      width: 1,
      height: 1,
      bytesPerRow: 4,
      format: "bgra",
      orientation: "up",
    });
    assert.deepEqual([red.data[0], blue.data[0]], [76, 29]);
  });

  describe("turns a frame the sensor streamed on its side upright", () => {
    const cases = {
      // The upright picture turned a quarter clockwise: its top is on the right.
      right: [
        [40, 10],
        [50, 20],
        [60, 30],
      ],
      // A quarter anticlockwise: its top is on the left.
      left: [
        [30, 60],
        [20, 50],
        [10, 40],
      ],
      down: [
        [60, 50, 40],
        [30, 20, 10],
      ],
    } as const;
    for (const [orientation, rows] of Object.entries(cases)) {
      it(`from "${orientation}"`, () => {
        const width = rows[0]!.length;
        const luma = sampleLuma(Uint8Array.from(rows.flat()), {
          width,
          height: rows.length,
          bytesPerRow: width,
          format: "y",
          orientation: orientation as keyof typeof cases,
        });
        assert.deepEqual(luma, { width: 3, height: 2, data: UPRIGHT.flat() });
      });
    }
  });

  it("shrinks a big frame to the long side asked for, averaging each block", () => {
    const pixels = new Uint8Array(8 * 4);
    // The left half dark, the right half bright.
    for (let y = 0; y < 4; y++) for (let x = 4; x < 8; x++) pixels[y * 8 + x] = 200;
    const luma = sampleLuma(
      pixels,
      { width: 8, height: 4, bytesPerRow: 8, format: "y", orientation: "up" },
      4
    );
    assert.deepEqual(luma, { width: 4, height: 2, data: [0, 0, 200, 200, 0, 0, 200, 200] });
  });
});

describe("photoLuma: the brightness plane of a still photo", () => {
  // White, black, pure green, in every byte order a decoded photo comes in.
  const orders = {
    RGBA: [255, 255, 255, 255, 0, 0, 0, 255, 0, 255, 0, 255],
    BGRA: [255, 255, 255, 255, 0, 0, 0, 255, 0, 255, 0, 255],
    ARGB: [255, 255, 255, 255, 255, 0, 0, 0, 255, 0, 255, 0],
    ABGR: [255, 255, 255, 255, 255, 0, 0, 0, 255, 0, 255, 0],
    XRGB: [0, 255, 255, 255, 0, 0, 0, 0, 0, 0, 255, 0],
    BGRX: [255, 255, 255, 0, 0, 0, 0, 0, 0, 255, 0, 0],
    RGB: [255, 255, 255, 0, 0, 0, 0, 255, 0],
    BGR: [255, 255, 255, 0, 0, 0, 0, 255, 0],
  } as const;

  it("turns each byte order into the same brightness as a camera frame", () => {
    for (const [pixelFormat, bytes] of Object.entries(orders)) {
      const luma = photoLuma({
        pixels: Uint8Array.from(bytes),
        width: 3,
        height: 1,
        pixelFormat: pixelFormat as keyof typeof orders,
      });
      assert.deepEqual(luma, { width: 3, height: 1, data: Uint8Array.from([255, 0, 150]) }, pixelFormat);
    }
  });

  it("tells red from blue by the byte order", () => {
    const red = (pixelFormat: "RGBA" | "BGRA", bytes: number[]) =>
      photoLuma({ pixels: Uint8Array.from(bytes), width: 1, height: 1, pixelFormat })?.data[0];
    assert.equal(red("RGBA", [255, 0, 0, 255]), 76);
    assert.equal(red("BGRA", [0, 0, 255, 255]), 76);
  });

  it("shrinks a full-size photo to the size the gauge analysis reads", () => {
    const luma = photoLuma({
      pixels: new Uint8Array(1280 * 960 * 4).fill(128),
      width: 1280,
      height: 960,
      pixelFormat: "RGBA",
    });
    assert.equal(luma?.width, 320);
    assert.equal(luma?.height, 240);
  });

  it("gives none for a byte order it doesn't know", () => {
    assert.equal(
      photoLuma({ pixels: new Uint8Array(4), width: 1, height: 1, pixelFormat: "unknown" }),
      null
    );
  });
});
