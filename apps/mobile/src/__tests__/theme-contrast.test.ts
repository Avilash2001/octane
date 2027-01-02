/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { obsidian } from "../theme/obsidian.ts";

function relativeLuminance(hex: string): number {
  const channels = [1, 3, 5].map((index) => {
    const value = parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.04045
      ? value / 12.92
      : Math.pow((value + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(foreground: string, background: string): number {
  const lighter = Math.max(
    relativeLuminance(foreground),
    relativeLuminance(background)
  );
  const darker = Math.min(
    relativeLuminance(foreground),
    relativeLuminance(background)
  );
  return (lighter + 0.05) / (darker + 0.05);
}

describe("Obsidian text contrast", () => {
  it("keeps every ivory text level at WCAG AA contrast on app backgrounds", () => {
    const backgrounds = [
      obsidian.canvas,
      obsidian.canvasElevated,
      obsidian.surface,
      obsidian.surfaceRaised,
    ];
    const textColours = [obsidian.ivory, obsidian.ivoryMuted, obsidian.ivorySubtle];

    for (const textColour of textColours) {
      for (const background of backgrounds) {
        assert.ok(
          contrastRatio(textColour, background) >= 4.5,
          `${textColour} on ${background} is below 4.5:1`
        );
      }
    }
  });

  it("keeps subtle text quieter than muted text", () => {
    assert.ok(
      relativeLuminance(obsidian.ivorySubtle) <
        relativeLuminance(obsidian.ivoryMuted)
    );
  });
});
