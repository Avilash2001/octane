---
name: Octane
description: Every litre, accounted for. A private, bloat-free fuel log, dark-only, Obsidian & Warm Champagne.
colors:
  obsidian-canvas: "#070709"
  obsidian-elevated: "#0E0E12"
  obsidian-surface: "#121216"
  obsidian-raised: "#18181E"
  hairline: "rgba(255, 255, 255, 0.08)"
  hairline-bright: "rgba(255, 255, 255, 0.16)"
  specular-top: "rgba(255, 255, 255, 0.22)"
  ivory: "#F5F1E8"
  ivory-soft: "#CFCABE"
  ivory-muted: "#A39E93"
  ivory-subtle: "#6E6A61"
  ink: "#0A0A0C"
  champagne: "#DFC07C"
  champagne-bright: "#F3D999"
  champagne-shadow: "#7E6431"
  champagne-soft: "rgba(223, 192, 124, 0.13)"
  emerald: "#34D399"
  crimson: "#F87171"
  sky: "#7DD3FC"
  variant-petrol: "#DFC07C"
  variant-xp95: "#E2A06E"
  variant-xp100: "#EE9CA4"
  variant-diesel: "#8DB8D6"
  variant-diesel-premium: "#C3CFDC"
  variant-cng: "#B3A3DB"
  variant-e20: "#86C9A6"
typography:
  display:
    fontFamily: "Playfair Display, Georgia, serif"
    fontSize: "clamp(3.25rem, 9vw, 6rem)"
    fontWeight: 700
    lineHeight: 0.98
    letterSpacing: "-0.03em"
    fontFeature: "\"tnum\", \"lnum\""
  hero-metric:
    fontFamily: "Playfair Display, Georgia, serif"
    fontSize: "48px"
    fontWeight: 700
    lineHeight: 1.125
    letterSpacing: "-1px"
    fontFeature: "\"tnum\""
  headline:
    fontFamily: "Playfair Display, Georgia, serif"
    fontSize: "clamp(2rem, 4.2vw, 3.25rem)"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.27
    letterSpacing: "-0.4px"
  body:
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.47
  body-long:
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "clamp(1.0625rem, 1.3vw, 1.25rem)"
    fontWeight: 500
    lineHeight: 1.6
  caption:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1.45
    letterSpacing: "0.4px"
  micro:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "10px"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "1.8px"
  metric-small:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1.28
    fontFeature: "\"tnum\""
  button:
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 700
    lineHeight: 1.28
    letterSpacing: "0.9px"
rounded:
  sm: "8px"
  md: "12px"
  button: "14px"
  lg: "16px"
  xl: "22px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
  xxxl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.champagne}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.button}"
    padding: "0 20px"
    height: "52px"
  button-secondary:
    backgroundColor: "{colors.obsidian-raised}"
    textColor: "{colors.ivory}"
    typography: "{typography.button}"
    rounded: "{rounded.button}"
    padding: "0 20px"
    height: "52px"
  vehicle-pass:
    backgroundColor: "{colors.obsidian-surface}"
    textColor: "{colors.ivory}"
    rounded: "{rounded.xl}"
    padding: "26px"
  ledger-row:
    textColor: "{colors.ivory}"
    padding: "18px 0"
  pill:
    backgroundColor: "{colors.obsidian-surface}"
    textColor: "{colors.ivory-muted}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    padding: "4px 10px"
  input-pump:
    backgroundColor: "{colors.obsidian-surface}"
    textColor: "{colors.ivory}"
    typography: "{typography.metric-small}"
    rounded: "{rounded.lg}"
    height: "64px"
---

# Design System: Octane

<!-- Derived on 19 Dec 2026 from the mobile app's tokens (apps/mobile/src/theme/*) and components (vehicle-pass, neo-pop-button, fill-up-ledger, live-readout, peak-end-verdict, octane-logo) and the store screenshots, for the landing site (spec #63). The app is the source of truth; when they disagree, the app wins and this file is refreshed. -->

## Overview

**Creative North Star: "The Gilded Logbook"**

Octane is a well-made logbook kept in a dark leather cover: ruled with fine hairlines, its entries written in figures that add up, its one ornament a thread of brass. Every surface is obsidian, warmed rather than blue-black, and the only light on the page is champagne, used the way a jeweller uses gold: on the thing that matters and nowhere else. Character comes from the content only Octane has (₹ figures, litres, odometer readings, Fuel Variants, the Economy Range admitting what it does not know yet), set in big Playfair numerals beside tiny tracked mono units.

Density follows the app's own rhythm: a single big statement or figure, then a tight cluster of small mono labels, then generous dark space. Depth is physical, not glassy: metallic Vehicle Passes with a specular top edge and a soft accent glow, and NeoPOP buttons with a solid bevelled edge that the face presses into. Motion is instrumental, on the app's 120–340 ms tokens, with exponential ease-out.

The system rejects the generic dark-SaaS look (blue-black glass, gradient text, purple glows), the cream-page thin-italic-serif default, card grids, icon tiles and invented social proof.

**Key Characteristics:**
- Dark-only obsidian canvas, warmed toward ivory, never pure white text.
- One accent, champagne, rationed to the primary action and the key figure.
- Playfair Bold for numerals and statements; JetBrains Mono for units, labels and dates; Plus Jakarta Sans for reading and controls. Mixed families inside one line ("42 km/L ± 3").
- Hairline rules and ledger rows instead of boxes.
- Metallic Vehicle Passes and tactile NeoPOP presses as the two physical objects.

## Colors

A restrained palette: tinted obsidian neutrals, one champagne accent, and semantic and Fuel Variant tones that appear only when they carry meaning.

### Primary
- **Warm Champagne** (champagne): the primary action face, the key figure on a screen, the active state. Bright champagne is its highlight and bevel border; Champagne Shadow is the NeoPOP edge beneath it and the dark end of the logo's gilding. Champagne Soft is a 13% wash for selected pills.

### Neutral
- **Obsidian Canvas** (obsidian-canvas): the page itself.
- **Obsidian Elevated / Surface / Raised** (obsidian-elevated, obsidian-surface, obsidian-raised): three steps of tonal lift for sheets, fields and pressed-out controls.
- **Hairline / Hairline Bright** (hairline, hairline-bright): every rule, divider and field outline. Specular Top is the bright top edge of a Vehicle Pass.
- **Ivory** (ivory): primary text and big numerals. **Soft Ivory** (ivory-soft): long-form reading text on the legal pages, where full ivory glares. **Muted Ivory** (ivory-muted): secondary text. **Subtle Ivory** (ivory-subtle): mono labels and tertiary text, large or uppercase only.
- **Ink** (ink): text on champagne.

### Semantic
- **Emerald** (emerald): good outcomes: economy figures in the ledger, "₹4.20 saved", "0.9% below".
- **Crimson** (crimson): Conflicts and warnings.
- **Sky** (sky): informational states.

### Fuel Variant tones
A muted metallic set so grades stay distinguishable without a rainbow: Petrol champagne, XP95 copper, XP100 rose, Diesel steel, Diesel premium titanium, CNG lavender, E20 sage. They appear only as the thin bar beside a ledger row, a pill dot or a grade tag.

### Named Rules
**The One Gold Thread Rule.** Champagne marks the primary action and the single most important figure in view. If two things are champagne, one of them is wrong.

**The Meaningful Colour Rule.** Emerald, crimson, sky and the Fuel Variant tones appear only where they carry a meaning the app gives them. Never as decoration.

**The Warm Dark Rule.** Text is ivory (#F5F1E8), never #FFFFFF; the canvas is obsidian (#070709), never #000000 or blue-black.

## Typography

**Display Font:** Playfair Display 700 (with Georgia, serif)
**Body Font:** Plus Jakarta Sans 500/600/700 (with system-ui)
**Label/Mono Font:** JetBrains Mono 500/700 (with ui-monospace)

**Character:** A high-contrast editorial serif used only at weight 700, for figures and short statements, against a crisp modern sans and a precise mono. The pairing reads as a logbook written by an engineer.

### Hierarchy
- **Display** (700, clamp up to 6rem, 0.98): the hero statement and the one giant figure per section, tabular numerals.
- **Hero Metric** (700, 48px, 54px): the app's own big figure ("42", "30–50", "₹112.49"), always beside a mono unit.
- **Headline** (700, up to 3.25rem, 1.08): section statements.
- **Title** (Jakarta 700, 22px): names: a vehicle, a feature, a release.
- **Body** (Jakarta 500, 15px/22px) and **Body Long** (up to 20px/1.6) for the letter and essays, 60–68ch.
- **Caption** (Mono 500, 11px, 0.4px): figures in rows, units, metadata.
- **Micro** (Mono 700, 10px, 1.8px tracking, uppercase): labels such as "ODOMETER", "PUMP UNIT PRICE", "FILL-UP LEDGER · 4".
- **Button** (Jakarta 700, 14px, 0.9px tracking, uppercase).

### Named Rules
**The Mixed-Line Rule.** A figure is Playfair, its unit is mono, in one line on one baseline: "42 km/L ± 3", "₹7.42 / km". This is Octane's signature.

**The Bold-Only Serif Rule.** Playfair appears at 700 only. No thin or italic serif headlines.

**The Tabular Rule.** Every figure that can change or sit in a column uses tabular numerals.

## Layout

The app is a single 390-point column with 24px gutters: big figure, then a three-up row of small figures separated by vertical hairlines, then a full-width action, then ledger rows. On the web the same grammar scales: a 12-column grid at desktop with wide margins, and the phone column at 390–412px. Spacing steps are 4, 8, 12, 16, 24, 32, 48 px; between sections the web uses 96–192px of dark space so each statement owns its moment. Big/small rhythm beats uniform rhythm: a 96px figure beside 10px labels.

## Elevation & Depth

Depth is tonal first: the canvas rises through elevated, surface and raised obsidian. Shadows are dark and soft (they read as absence of light), and the only coloured light is the champagne glow under the primary action and the accent glow inside a Vehicle Pass.

### Shadow Vocabulary
- **Card** (`0 2px 10px rgba(0,0,0,0.32)`): resting surfaces.
- **Raised** (`0 10px 28px rgba(0,0,0,0.48)`): sheets.
- **Floating dock** (`0 14px 34px rgba(0,0,0,0.65)`): the active Vehicle Pass and floating navigation.
- **Champagne glow** (`0 6px 20px rgba(223,192,124,0.24)`): the primary action only.

### Named Rules
**The Physical Object Rule.** The NeoPOP edge is a solid bevel offset 4px down and right (3px compact) in Champagne Shadow, and the face presses into it on touch. It is the app's own tactile language, used only on buttons, never as a decorative shadow on cards.

## Shapes

Continuous corners from 8 to 22px: 22px for Vehicle Passes, 16px for fields and sheets, 14px for buttons, full pills for status and Fuel Variant chips. Rules are 1px hairlines. The Octane mark is a gilded octagon; the gauge sweep is an arc.

## Components

### Buttons
- **Shape:** gently rounded (14px), 52px tall (44px compact).
- **Primary:** champagne face, ink uppercase Jakarta label, 1px bright champagne border, sitting on a champagne-shadow bevel offset 4px down and right.
- **Press:** the face moves 4px down and right into the bevel over 110ms (cubic-bezier(0.23, 1, 0.32, 1)); under reduced motion it dims to 86% opacity instead.
- **Secondary:** raised obsidian face, ivory label, bright hairline border, #2A2A34 bevel.

### Chips
- **Style:** full pill, hairline border, mono caption. A Fuel Variant chip leads with a 6px dot in its tone. Selected: champagne-soft fill and champagne border.

### Vehicle Pass (signature)
- **Corner Style:** 22px, 1px border (specular top when active).
- **Background:** the finish's three-stop diagonal gradient plus a radial accent glow at the top right (88%, 14%).
- **Content:** finish name in micro mono in the finish accent, the vehicle's nickname in Jakarta 700, its model in muted ivory, a Playfair hero metric with a mono unit, a hairline, then "ODOMETER 19,930 km" and "4 Fill-Ups".
- **Finishes:** Obsidian Brass, Brushed Titanium, British Racing, Cobalt Carbon, Crimson Satin.

### Fill-Up ledger row (signature)
- Date column (Playfair day over mono month), a 3px Fuel Variant bar, litres in Jakarta with the grade in mono, then odometer and ₹/L in mono; on the right the ₹ total and the economy in emerald mono. Rows separated by hairlines.

### Inputs / Fields
- **Style:** obsidian surface, 1px hairline, 16px radius, mono value at 18–28px, unit right-aligned in mono.
- **Focus:** champagne border.

### Live Readout and Peak-End verdict
- Live Readout: micro label "PUMP UNIT PRICE", a champagne Playfair figure "₹112.49" with "/L" in mono, then two columns split by a vertical hairline: Local Benchmark Price with an emerald "0.9% below", and Interval "+341 km".
- Peak-End verdict: a champagne check disc, "Fill-Up Sealed" in Playfair, the Economy Range as a champagne hero metric with how this Fill-Up moved it, a hairline, then "₹4.20 saved" in emerald.

## Do's and Don'ts

### Do:
- **Do** set every figure in Playfair 700 with its unit in mono, on one baseline.
- **Do** ration champagne to the primary action and the key figure.
- **Do** use hairline rules (rgba(255,255,255,0.08)) and ledger rows to structure information.
- **Do** rebuild the app's real UI from these tokens rather than showing screenshots.
- **Do** give every motion a designed reduced-motion state.

### Don't:
- **Don't** use thin or italic serif headlines, gradient text, glassmorphism as decoration, or purple or blue glows.
- **Don't** build grids of same-size cards with icon tiles.
- **Don't** use pure white text or a pure black or blue-black canvas.
- **Don't** use Fuel Variant tones or semantic colours as decoration.
- **Don't** show testimonials, logo strips, invented stats, or star or download counts.
