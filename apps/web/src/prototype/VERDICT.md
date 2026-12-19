# Prototype verdict: Octane landing page (spec #63)

- **Question:** what should the Octane landing page look like? Three structurally different variants were built on `/prototype/landing`: A (editorial long-scroll), B (pinned product stage) and C (the page as a ledger).
- **Date:** 19 Dec 2026. Branch `prototype/landing`, never merged to main.
- **Winner: B, the pinned product stage.** No mix with A or C.

## Why B

The owner's reasons, in their words where possible:

- "Variant B looks absolutely gorgeous."
- The interactive Fill-Up, where the visitor takes over and logs one, is the highlight.
- While scrolling, the phone steps through the app's screens, rebuilt in HTML and SVG: "that is really nice."

## Refinements the owner asked for, now in the prototype

1. **Desktop spacing and centring.** The page had no shared container. At wide screens the text hugged the left edge and the phone sat far right. Every section now sits in one centred 1280px column, with a gutter of `max(pad, (100vw - 1280px) / 2)`. The story is a two-column grid: a wider text column (1.15fr) and the phone (1fr, at least 400px). Type scales up on large screens, so the left column fills its space.
2. **Phone layout, second pass.** The owner rejected the first fix (bottom-sheet cards): cards in the middle of the screen covered the phone, left a large empty space below, and did not match the seamless desktop. The phone layout now uses the desktop's language:
   - The phone is pinned at the top and fades into the dark.
   - The story flows on the bare canvas beneath it, with no cards, and slips under the fade as you read.
   - The phone always shows the screen for the text in view.
   - Chapters sit close together. They have no fixed heights, so a one-line Economy Range step takes one line, not half a screen.
   - Features keep the desktop's panels. A sticky switcher shows the current group (for example "02 / 07, The Economy Range engine") with previous and next buttons. Tapping it opens the full list of seven groups, and a sideways swipe also changes group, so a reader can switch from anywhere in a long group. An accordion was tried first; it gave no clear line between the controls and the content.
   - The shipped log runs vertically.
   - The owner froze desktop as "literally perfect". The only later desktop change is the shipped rail: it now scrolls with the mouse wheel, by dragging, and with arrow buttons, and its right edge fades while more releases remain.
3. **The letter ("what it is and where I'm coming from"), made more premium:**
   - It opens with a dateline under the mark.
   - The opening paragraph is set large in Playfair, and its words light up as you scroll.
   - Its three questions (what my vehicle returns, what I spend, whether a different fuel is worth it) underline in champagne one by one. At the same moment, the phone's Insights screen highlights the part that answers each question.
   - The rest of the letter plays against a "maker" screen (the mark, "Made in Kolkata by Avilash Ghosh", Free · MIT · No account). It ends with the signature drawing itself and the name in Playfair.
4. **"All 45 things it does", which looked basic:**
   - It opens with a giant champagne "45" that rolls like an odometer.
   - Below it is a feature explorer. On desktop, the seven groups are a sticky list on the left. Each group opens a slice of the app rebuilt for it: the Live Readout and fields, the Economy Range band with Fuel Left, the five finishes fanned out, a scrubber chart, labelled benchmark prices, privacy pills and Erase Data, and the Update-ready pill.
   - Under each slice, the group's features sit in two columns, each linking to its issue.

5. **Ambient background and cursor motion** (asked for once the layout was settled; the owner said to keep them). Add `?ambient=0` to the URL to compare without them.
   - **Background.** A large, faint fuel-gauge dial sits behind the phone. It uses the app's own 20–60 km/L scale, with champagne major ticks. It turns slowly with the page and drifts against the cursor for depth. Its champagne arc lights up during the Economy Range chapters and narrows with each fill, down to 39–45 at the verdict. A fine film grain gives the black some texture. No orbs, particles or gradient blobs.
   - **Cursor (desktop).** The phone turns toward the cursor, and a soft highlight moves across its glass. The feature previews, the try-it card (except while you type in it) and the shipped releases tilt gently, with a sheen under the cursor. The "Try a Fill-Up" button gets the same magnetic pull as the NeoPOP buttons.
   - **Reduced motion.** The dial still shows, but it doesn't turn or drift, and there's no tilt. The grain stops animating.

## What this verdict changes in spec #63

- **The pinned moment grows.** In the spec, only the Economy Range sequence is pinned (story 17). In B, one phone stays on stage from the hero through the letter, the four pillars, the Economy Range sequence and the Peak-End verdict. On phones, the phone is pinned at the top and fades out, and the text flows on the canvas below it.
- **Where the hero Vehicle Pass lives.** In B, the Vehicle Pass sits on the phone's Overview screen. Stories 4–7 (WebGL pass, pointer light, tilt, the five finishes) need a decision:
  - render the WebGL pass inside the phone screen, or
  - keep the CSS metallic pass inside the phone and drop the WebGL scene.

  The prototype does the second.
- **The letter reveal (story 13)** becomes: words light up, the three questions are each tied to an Insights highlight on the phone, and the signature draws. Each pillar also gets its own phone screen: Your data, Live Readout with sources and a Conflict, Log Fill-Up, and licence.
- **Features (stories 29–30)** become a grouped explorer (a sticky group switcher on phones): tabs, each with a rebuilt app vignette and its rows. This replaces one long ledger that prints in like a receipt. The odometer roll moves to the "45" count. Every row still links to its issue.
- **New motion moments.** The gauge dial, which echoes the Economy Range, and cursor tilt on the phone and the cards. Both belong in the spec's motion stack, and both need calm versions (story 71).
- **The shipped log (story 45)** is a horizontal rail on desktop (wheel, drag and arrows) and a vertical log on phones.
- **The try-it demo (stories 18–24)** comes straight after the sequence, as "Your turn at the pump." It has the Live Readout, the Full Fill guess from round or odd amounts, a NeoPOP Seal button, haptics, and a verdict or a Conflict.
- **"Building now" (story 40)** puts the CSS pump display inside a second phone frame, as the Scan camera view.
- **Section order is unchanged** from #63.
- **Not covered by the prototype, still required by #63:** a scrubbable Insights chart (story 25), live Rate Sheet prices with fallback (stories 26–28), page transitions, the legal pages and the 404 page.
- **Copy added beyond #63, kept by the owner's pick (confirm when the tickets are cut):** "Sharper with every fill.", "Your turn at the pump.", "Building now: Scan", "45 things Octane does", the five Economy Range step captions, and "Software developer and designer · Kolkata" under the signature.

## Also on this branch

- `apps/web/PRODUCT.md`, approved by the owner.
- `apps/web/DESIGN.md` and `.impeccable/design.json` ("The Gilded Logbook"), derived from the mobile app's tokens. The build tickets can adopt them.
