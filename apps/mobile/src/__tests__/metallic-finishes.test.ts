/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getMetallicFinish,
  METALLIC_FINISHES,
  resolveMetallicFinish,
} from "../theme/metallic-finishes.ts";
import { fonts, obsidian } from "../theme/obsidian.ts";

describe("Obsidian Design Tokens", () => {
  it("defines the dark-only Obsidian & Warm Champagne palette", () => {
    assert.equal(obsidian.canvas, "#070709");
    assert.equal(obsidian.canvasElevated, "#0E0E12");
    assert.equal(obsidian.surface, "#121216");
    assert.equal(obsidian.surfaceRaised, "#18181E");
    assert.equal(obsidian.ivory, "#F5F1E8");
    assert.equal(obsidian.champagne, "#DFC07C");
    assert.equal(obsidian.champagneBright, "#F3D999");
    assert.equal(obsidian.champagneShadow, "#7E6431");
    assert.equal(obsidian.emerald, "#34D399");
    assert.equal(obsidian.crimson, "#F87171");
  });

  it("defines bundled editorial font family tokens", () => {
    assert.equal(fonts.display, "PlayfairDisplay_700Bold");
    assert.equal(fonts.displayItalic, "PlayfairDisplay_600SemiBold_Italic");
    assert.equal(fonts.sans, "PlusJakartaSans_500Medium");
    assert.equal(fonts.sansSemi, "PlusJakartaSans_600SemiBold");
    assert.equal(fonts.sansBold, "PlusJakartaSans_700Bold");
    assert.equal(fonts.mono, "JetBrainsMono_500Medium");
    assert.equal(fonts.monoBold, "JetBrainsMono_700Bold");
  });
});

describe("Curated Metallic Finishes", () => {
  it("looks up a finish by id", () => {
    assert.equal(getMetallicFinish("crimson-satin").label, "Crimson Satin");
    assert.equal(getMetallicFinish("brushed-titanium").accent, "#CBD5E1");
  });

  it("exposes the 5 curated metallic finishes with required gradient and accent metadata", () => {
    assert.equal(METALLIC_FINISHES.length, 5);
    assert.deepEqual(
      METALLIC_FINISHES.map((f) => [f.id, f.label]),
      [
        ["obsidian-brass", "Obsidian Brass"],
        ["brushed-titanium", "Brushed Titanium"],
        ["racing-emerald", "British Racing"],
        ["cobalt-carbon", "Cobalt Carbon"],
        ["crimson-satin", "Crimson Satin"],
      ]
    );

    for (const finish of METALLIC_FINISHES) {
      assert.match(finish.gradientStart, /^#[0-9A-Fa-f]{6}$/);
      assert.match(finish.gradientMid, /^#[0-9A-Fa-f]{6}$/);
      assert.match(finish.gradientEnd, /^#[0-9A-Fa-f]{6}$/);
      assert.match(finish.accent, /^#[0-9A-Fa-f]{6}$/);
      assert.match(finish.glow, /^rgba\(/);
    }
  });

  it("maps legacy vehicle accentColor hex values onto the corresponding metallic finish", () => {
    assert.equal(resolveMetallicFinish("#F59E0B").id, "obsidian-brass");
    assert.equal(resolveMetallicFinish("#dfc07c").id, "obsidian-brass");
    assert.equal(resolveMetallicFinish("#A78BFA").id, "brushed-titanium");
    assert.equal(resolveMetallicFinish("#CBD5E1").id, "brushed-titanium");
    assert.equal(resolveMetallicFinish("#10B981").id, "racing-emerald");
    assert.equal(resolveMetallicFinish("#34d399").id, "racing-emerald");
    assert.equal(resolveMetallicFinish("#38BDF8").id, "cobalt-carbon");
    assert.equal(resolveMetallicFinish("#7DD3FC").id, "cobalt-carbon");
    assert.equal(resolveMetallicFinish("#FB7185").id, "crimson-satin");
    assert.equal(resolveMetallicFinish("#FDA4AF").id, "crimson-satin");
    assert.equal(resolveMetallicFinish("#EF4444").id, "crimson-satin");
  });

  it("falls back to Obsidian Brass when accentColor is missing or unrecognized", () => {
    assert.equal(resolveMetallicFinish(undefined).id, "obsidian-brass");
    assert.equal(resolveMetallicFinish("").id, "obsidian-brass");
    assert.equal(resolveMetallicFinish("#123456").id, "obsidian-brass");
  });
});
