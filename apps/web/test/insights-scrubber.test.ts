// The Insights chart that can be scrubbed (spec #63, stories 25, 77 and 78):
// drag across it, or use the arrow keys, and it reads out any point.
//
// The tests open the built page in jsdom and run the scripts the features
// section came with. The motion layer is never loaded, so whatever works here
// works without it.
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { SITE_ORIGIN, builtPage, outPath } from "./built-site.ts";

const STAGE = "before-production";

/** The chart's place on the screen: 350px wide, from 20px in. */
const CHART = { left: 20, width: 350 };

const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

interface Insights {
  /** What the slice's figure and its month read now, e.g. "₹4,132" and "Dec 2026 · 1 Fill-Up · 36.4 L". */
  figure(): string;
  date(): string;
  /** The month whose bar is lit. */
  lit(): string[];
  /** Whether the slice says it can be dragged. */
  invites(): boolean;
  control: HTMLInputElement;
  /** Moves the control by its keys: the browser steps a range input itself, then tells the page. */
  key(key: "ArrowRight" | "ArrowLeft" | "Home"): void;
  /** What a screen reader says for the control's value. */
  spoken(): string | null;
  /** The slice's description, for a reader who cannot see the chart. */
  description: string;
  /** What a finger or a mouse does on the chart, `across` it (0 to 1) and `down` it in pixels. */
  point(type: string, across: number, pointerType: string, down?: number): void;
  /** Where the browser's own slider jumps to by itself, as some do for any finger that lands on them. */
  jump(index: number): void;
  /** A sideways swipe over the group's list of features. */
  swipeLeftBesideTheChart(): void;
  /** The group the explorer is showing, by its title. */
  group(): string;
}

let visits = 0;

/** The landing page, before or after its features section's own scripts have run, with the Insights group chosen. */
async function open(t: TestContext, { scripts = true } = {}): Promise<Insights> {
  const { window } = new JSDOM(builtPage(STAGE, "/").text, { url: SITE_ORIGIN });
  const { document } = window;
  const section = document.querySelector("#features")!;
  const group = section.querySelector("#features-insights")!;
  const slice = group.querySelector("[data-vignette]")!;
  const control = slice.querySelector<HTMLInputElement>('input[type="range"]')!;
  assert.ok(control, "the Insights slice has a slider");

  // jsdom leaves out layout and pointer capture.
  Object.assign(window.Element.prototype, {
    setPointerCapture() {},
    scrollIntoView() {},
    getBoundingClientRect: () => ({ ...CHART, right: CHART.left + CHART.width, top: 0, bottom: 90, height: 90, x: CHART.left, y: 0 }),
  });

  if (scripts) {
    const browser = { window, document, CustomEvent: window.CustomEvent };
    const node = Object.fromEntries(Object.keys(browser).map((key) => [key, Reflect.get(globalThis, key)]));
    Object.assign(globalThis, browser);
    t.after(() => Object.assign(globalThis, node));
    for (const script of section.querySelectorAll('script[type="module"]')) {
      const src = script.getAttribute("src");
      const address = src
        ? pathToFileURL(outPath(STAGE, src.slice(1))).href
        : `data:text/javascript,${encodeURIComponent(script.textContent!)}`;
      // Something new in each address, so the script runs afresh.
      await import(src ? `${address}?visit=${++visits}` : `${address}//${++visits}`);
    }
    [...section.querySelectorAll<HTMLElement>('[role="tab"]')].find((tab) => /Overview and Insights/.test(text(tab)))!.click();
  }

  const pointerOn = (el: Element, type: string, clientX: number, pointerType: string, clientY = 45): void => {
    const pointer = { pointerId: 1, isPrimary: true, pointerType };
    // jsdom has no PointerEvent: a mouse event with the pointer's own fields added.
    el.dispatchEvent(Object.assign(new window.MouseEvent(type, { bubbles: true, clientX, clientY }), pointer));
  };

  const reading = /(₹[\d,]+) (\w{3} \d{4} · \d+ Fill-Ups? · [\d.]+ L)/;
  const shown = () => {
    const drawing = slice.querySelector('[aria-hidden="true"]')!.cloneNode(true) as Element;
    drawing.querySelectorAll("[hidden]").forEach((el) => el.remove());
    return text(drawing);
  };
  const read = () => {
    const found = reading.exec(shown());
    assert.ok(found, `${reading} in: ${shown()}`);
    return found;
  };
  return {
    figure: () => read()[1]!,
    date: () => read()[2]!,
    lit: () => [...slice.querySelectorAll("[data-scrubber-mark].is-read")].map(text),
    invites: () => /drag to read/.test(shown()),
    control,
    key(key) {
      if (key === "Home") control.value = control.min;
      else if (key === "ArrowRight") control.stepUp();
      else control.stepDown();
      control.dispatchEvent(new window.Event("input", { bubbles: true }));
    },
    jump(index) {
      control.value = String(index);
      control.dispatchEvent(new window.Event("input", { bubbles: true }));
    },
    spoken: () => control.getAttribute("aria-valuetext"),
    description: text(slice.querySelector("figcaption")),
    point: (type, across, pointerType, down) =>
      pointerOn(control, type, CHART.left + across * CHART.width, pointerType, down),
    swipeLeftBesideTheChart() {
      const features = group.querySelector("[data-feature]")!;
      pointerOn(features, "pointerdown", 300, "touch");
      pointerOn(features, "pointerup", 100, "touch");
    },
    group: () => text([...section.querySelectorAll("[data-feature-group]")].find((g) => !(g as HTMLElement).hidden)!.querySelector("h3")),
  };
}

test("the Insights slice opens on the newest month's spend, as the app does", async (t) => {
  const insights = await open(t);
  assert.equal(insights.figure(), "₹4,132");
  assert.equal(insights.date(), "Dec 2026 · 1 Fill-Up · 36.4 L");
  assert.deepEqual(insights.lit(), ["Dec"]);
  assert.equal(insights.group(), "Overview and Insights");
});

for (const pointerType of ["mouse", "touch"]) {
  test(`dragging across the chart by ${pointerType} reads the bar under it`, async (t) => {
    const insights = await open(t);
    const at = () => `${insights.lit().join()}: ${insights.figure()}`;

    insights.point("pointerdown", 0, pointerType);
    insights.point("pointermove", 0.3, pointerType);
    assert.equal(at(), "Aug: ₹11,896");
    insights.point("pointermove", 0.35, pointerType);
    assert.equal(at(), "Sep: ₹7,968", "a new bar starts a third of the way across");
    insights.point("pointermove", 1, pointerType);
    assert.equal(at(), "Dec: ₹4,132");
    insights.point("pointermove", 1.3, pointerType);
    assert.equal(at(), "Dec: ₹4,132", "past the end it holds the last bar");
    insights.point("pointermove", 0.75, pointerType);

    insights.point("pointerup", 0.75, pointerType);
    insights.point("pointermove", 0.2, pointerType);
    assert.equal(at(), "Nov: ₹8,275", "once let go, it stays");
    assert.equal(insights.spoken(), "November 2026: ₹8,275, 2 Fill-Ups, 72.9 litres", "and a screen reader hears the same");
  });
}

test("a press with the mouse reads the bar under it, and so does a tap", async (t) => {
  const insights = await open(t);
  insights.point("pointerdown", 0, "mouse");
  assert.deepEqual(insights.lit(), ["Jul"], "at once");
  insights.point("pointerup", 0, "mouse");

  insights.point("pointerdown", 0.6, "touch");
  insights.point("pointerup", 0.6, "touch");
  assert.deepEqual(insights.lit(), ["Oct"]);
});

test("scrolling the page by a finger that lands on the chart leaves its reading alone", async (t) => {
  const insights = await open(t);
  insights.point("pointerdown", 0.05, "touch", 80);
  insights.jump(0);
  insights.point("pointermove", 0.02, "touch", 40);
  assert.deepEqual(insights.lit(), ["Dec"], "while the finger moves up");
  // The browser takes the touch over once it scrolls.
  insights.point("pointercancel", 0.02, "touch", 40);
  assert.equal(insights.spoken(), "December 2026: ₹4,132, 1 Fill-Up, 36.4 litres");

  insights.key("ArrowLeft");
  assert.deepEqual(insights.lit(), ["Nov"], "and the keys go on from the same bar");
});

test("the arrow keys read bar by bar, and a screen reader hears each one", async (t) => {
  const insights = await open(t);
  assert.ok(insights.control.getAttribute("aria-label"), "the slider has a name");
  assert.equal(insights.control.closest('[hidden], [aria-hidden="true"], [tabindex="-1"]'), null, "and takes focus");
  assert.equal(insights.spoken(), "December 2026: ₹4,132, 1 Fill-Up, 36.4 litres");

  insights.key("ArrowLeft");
  assert.deepEqual([insights.lit(), insights.figure()], [["Nov"], "₹8,275"]);
  insights.key("Home");
  assert.equal(insights.spoken(), "July 2026: ₹8,105, 2 Fill-Ups, 71.4 litres");
  insights.key("ArrowLeft");
  assert.deepEqual(insights.lit(), ["Jul"], "it stops at the first bar");
});

test("scrubbing never changes group, while a swipe anywhere else in the group still does", async (t) => {
  const insights = await open(t);
  insights.point("pointerdown", 0.9, "touch");
  insights.point("pointermove", 0.1, "touch");
  insights.point("pointerup", 0.1, "touch");
  assert.deepEqual(insights.lit(), ["Jul"]);
  assert.equal(insights.group(), "Overview and Insights");

  insights.swipeLeftBesideTheChart();
  assert.equal(insights.group(), "Honest local fuel prices");
});

test("the slice says in words every reading the chart holds", async (t) => {
  const insights = await open(t);
  insights.key("Home");
  for (let i = Number(insights.control.min); i <= Number(insights.control.max); i++) {
    assert.ok(insights.description.includes(insights.spoken()!), `${insights.spoken()} in: ${insights.description}`);
    insights.key("ArrowRight");
  }
  assert.deepEqual(insights.lit(), ["Dec"], "that was all of them");
});

test("the slice says it can be dragged only once it can: without scripts it is a plain drawing", async (t) => {
  assert.ok((await open(t)).invites());

  const still = await open(t, { scripts: false });
  assert.equal(still.invites(), false);
  assert.ok(still.control.hidden, "the slider would do nothing, so it is not there");
  assert.equal(still.figure(), "₹4,132");
  assert.deepEqual(still.lit(), ["Dec"]);
});
