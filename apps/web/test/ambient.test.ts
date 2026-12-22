// The ambient layer (spec #63, stories 71, 76, 76a and 76b): the gauge dial
// behind the page, and what answers the cursor on desktop. How it all looks is
// checked by eye; here is what it follows, and when it holds still.
//
// To see what a visitor would, the tests run the built page's own motion layer
// on the built page, then scroll it and move a mouse over it.
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { SITE_ORIGIN, builtFiles, builtPage, outPath, textOf, type BuiltFile } from "./built-site.ts";

const STAGE = "before-production";

/** How tall the stand-in browser makes every chapter of the story, in px. Its text takes the middle of it. */
const CHAPTER = 1000;
/** Where it puts everything a cursor can be over. */
const BOX = { left: 600, top: 200, width: 400, height: 300 };

interface Visitor {
  /** The window is as wide as the desktop composition needs. */
  desktop?: boolean;
  mouse?: boolean;
  reduceMotion?: boolean;
}

let visits = 0;

/** How far an element is turned, in degrees: `x` is how far its top leans back, `y` how far it faces right. */
function turnOf(el: HTMLElement): { x: number; y: number } {
  const about = (axis: "X" | "Y") => Number(new RegExp(`rotate${axis}\\((-?[\\d.]+)deg\\)`).exec(el.style.transform)?.[1] ?? 0);
  return { x: about("X"), y: about("Y") };
}
const FLAT = { x: 0, y: 0 };

/** How far an element has moved from its place, in px. */
function shiftOf(el: HTMLElement): { x: number; y: number } {
  const [, x = 0, y = 0] = /translate(?:3d)?\((-?[\d.]+)px, (-?[\d.]+)px/.exec(el.style.transform) ?? [];
  return { x: Number(x), y: Number(y) };
}

/** Opens the page in a stand-in browser with the motion layer running, and hands back what a visitor can do and see. */
async function visit(t: TestContext, { desktop = true, mouse = true, reduceMotion = false }: Visitor = {}) {
  const { window } = new JSDOM(builtPage(STAGE, "/").text, { url: `${SITE_ORIGIN}/` });
  const { document } = window;

  // jsdom answers no media queries.
  const setting = { reduceMotion };
  const queries: { matches: boolean; answer: () => boolean; tell: (() => void)[] }[] = [];
  const matchMedia = (media: string) => {
    const answer = () => {
      if (media === "(min-width: 900px)") return desktop;
      if (media === "(pointer: fine)") return mouse;
      if (media === "(prefers-reduced-motion: reduce)") return setting.reduceMotion;
      return media === "all"; // GSAP asks a few more, about touch
    };
    const query = { matches: answer(), answer, tell: [] as (() => void)[] };
    queries.push(query);
    return Object.assign(query, {
      addEventListener: (_: "change", listener: () => void) => void query.tell.push(listener),
      addListener: (listener: () => void) => void query.tell.push(listener),
    });
  };

  // Nor does it lay anything out: the chapters follow each other down the page, and the rest is one box.
  const chapters = [...document.querySelectorAll<HTMLElement>("[data-screen]")];
  const boxOf = (el: Element) => {
    const chapter = el.closest<HTMLElement>("[data-screen]");
    if (!chapter) return BOX;
    const top = chapters.indexOf(chapter) * CHAPTER - window.pageYOffset;
    return el === chapter ? { ...BOX, top, height: CHAPTER } : { ...BOX, top: top + 0.3 * CHAPTER, height: 0.4 * CHAPTER };
  };
  window.Element.prototype.getBoundingClientRect = function (this: Element) {
    const { left, top, width, height } = boxOf(this);
    return { x: left, y: top, left, top, width, height, right: left + width, bottom: top + height } as DOMRect;
  };
  Object.defineProperty(document.documentElement, "scrollHeight", { value: (chapters.length + 10) * CHAPTER });
  Object.defineProperty(document.documentElement, "clientHeight", { value: 1000 });

  // Time passes only when a test lets it.
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: Date.now() });
  let frames: FrameRequestCallback[] = [];
  const pass = (ms: number) => {
    for (const until = Date.now() + ms; Date.now() < until; ) {
      t.mock.timers.tick(16);
      const due = frames;
      frames = [];
      for (const frame of due) frame(Date.now());
    }
  };

  Object.assign(window, {
    innerWidth: desktop ? 1440 : 390,
    innerHeight: 1000,
    matchMedia,
    requestAnimationFrame: (frame: FrameRequestCallback) => frames.push(frame),
    cancelAnimationFrame() {},
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    scrollTo() {},
  });
  Object.assign(document, { fonts: { ready: Promise.resolve(), status: "loaded", addEventListener() {}, removeEventListener() {} } });

  const browser = ["window", "document", "AbortController", "AbortSignal", "CustomEvent", "Window", "ResizeObserver", "requestAnimationFrame", "cancelAnimationFrame", "getComputedStyle", "MutationObserver", "Element", "HTMLElement", "Node"];
  const node = browser.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  for (const name of browser) {
    const value = name === "window" ? window : Reflect.get(window, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  t.after(() => {
    for (const [name, was] of node) {
      if (was) Object.defineProperty(globalThis, name, was);
      else Reflect.deleteProperty(globalThis, name);
    }
    window.close();
  });

  const motion = builtFiles(STAGE, ".js").find((file) => /\/motion\.[^/]+\.js$/.test(file.path));
  assert.ok(motion, "the page has a motion layer");
  const failures = t.mock.method(console, "error", () => {});
  // A new query each time, so the module runs afresh.
  const run = (file: BuiltFile) => import(`${pathToFileURL(outPath(STAGE, file.path)).href}?visit=${++visits}`);
  // The feature explorer is the one section whose own script the motion layer waits on.
  const explorer = builtFiles(STAGE, ".js").find((file) => /\/FeatureExplorer[^/]+\.js$/.test(file.path));
  assert.ok(explorer, "the feature explorer has a script");
  await run(explorer);
  (await run(motion)).startMotion();
  await document.fonts.ready;
  pass(100);
  assert.deepEqual(failures.mock.calls.map((call) => call.arguments), [], "every effect runs");

  return {
    /** Scrolls until the text of a chapter is in the middle of the screen. */
    readTo(chapter: number) {
      const top = chapter * CHAPTER;
      Object.assign(window, { pageYOffset: top, scrollY: top });
      document.documentElement.scrollTop = top;
      document.dispatchEvent(new window.Event("scroll"));
      window.dispatchEvent(new window.Event("scroll"));
      pass(3000);
    },
    chapters,
    document,
    /** Moves the pointer over an element, `across` and `down` it from 0 to 1, and gives the page `ms` to follow. */
    point(el: Element, across: number, down: number, { pressed = false, pointerType = "mouse", ms = 3000 } = {}) {
      const { left, top, width, height } = el.getBoundingClientRect();
      const at = { clientX: left + across * width, clientY: top + down * height, buttons: pressed ? 1 : 0 };
      // jsdom has no PointerEvent: a mouse event with the pointer's own field added.
      el.dispatchEvent(Object.assign(new window.MouseEvent("pointermove", { bubbles: true, ...at }), { pointerType }));
      pass(ms);
    },
    /** Presses the mouse on an element, and keeps it down. */
    hold(el: Element) {
      el.dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, buttons: 1 }));
      pass(3000);
    },
    /** Turns on "reduce motion", as the visitor can while the page is open. */
    reduceMotion() {
      setting.reduceMotion = true;
      for (const query of queries) {
        if (query.matches === query.answer()) continue;
        query.matches = query.answer();
        for (const listener of query.tell) listener();
      }
      pass(3000);
    },
    /** Presses a key in a field. */
    press(key: string, field: Element) {
      field.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true }));
      pass(3000);
    },
    /** Moves the pointer off an element. */
    leave(el: Element) {
      el.dispatchEvent(new window.MouseEvent("pointerleave"));
      pass(3000);
    },
  };
}

const home = () => builtPage(STAGE, "/").doc;

/** The part of the scale the dial's arc lights, to the nearest km/L. */
function arcOf(document: Document): string {
  const arc = document.querySelector<HTMLElement>("[data-dial-arc]")!;
  if (arc.dataset.lit === undefined) return "unlit";
  return ["--low", "--high"].map((end) => Math.round(Number(arc.style.getPropertyValue(end)))).join("–");
}

test("a gauge dial on the app's 20–60 km/L scale lies behind the page, for the eyes alone", () => {
  const dial = home().querySelector("[data-gauge-dial]");
  assert.ok(dial, "the page has the dial");
  assert.deepEqual(dial.querySelectorAll("text").map(textOf), ["20", "25", "30", "35", "40", "45", "50", "55", "60", "km / L"]);
  assert.ok(dial.closest('[aria-hidden="true"]'), "a screen reader never meets it");
});

test("the dial's arc follows the Economy Range as each Fill-Up narrows it, and back", async (t) => {
  const page = await visit(t);
  const lit = () => arcOf(page.document);
  const first = page.chapters.findIndex((chapter) => chapter.dataset.step === "0");

  page.readTo(0);
  assert.equal(lit(), "unlit", "in the hero");
  const read = Array.from({ length: 6 }, (_, i) => {
    page.readTo(first + i);
    return lit();
  });
  // The ranges the five steps and the verdict name (range-sequence.test.ts). The last, 42 ± 3, runs from 39.1 to 44.1.
  assert.deepEqual(read, ["unlit", "30–50", "31–47", "34–46", "39–44", "39–44"]);
  page.readTo(first + 1);
  assert.equal(lit(), "30–50", "scrolling back widens it again");
  page.readTo(first - 1);
  assert.equal(lit(), "unlit", "and back in the pillars it goes out");
});

test("the dial turns slowly with the page, and moves against the cursor", async (t) => {
  const page = await visit(t);
  const dial = page.document.querySelector<HTMLElement>("[data-gauge-dial]")!;
  const angle = () => Number(/rotate\((-?[\d.]+)deg\)/.exec(dial.style.transform)?.[1] ?? 0);
  page.readTo(2);
  const early = angle();
  page.readTo(8);
  assert.ok(early > 0 && angle() > early, `${early}° then ${angle()}°`);

  page.point(page.document.body, 2, 2);
  const { x, y } = shiftOf(dial);
  assert.ok(x < 0 && y < 0, `up and to the left of a cursor at the bottom right: ${dial.style.transform}`);
});

test("with reduced motion the dial holds still, while its arc still shows each range", async (t) => {
  const page = await visit(t, { reduceMotion: true });
  const dial = page.document.querySelector<HTMLElement>("[data-gauge-dial]")!;
  page.readTo(page.chapters.findIndex((chapter) => chapter.dataset.step === "1"));
  page.point(page.document.body, 2, 2);
  assert.equal(dial.style.transform, "");
  assert.equal(arcOf(page.document), "30–50");
});

/** What tilts under the cursor, by what a visitor would call it. */
const TILTING = {
  "a feature preview": "[data-vignette]",
  "the try-it card": "[data-try-card]",
  "a shipped release": "[data-release]",
};

for (const [name, selector] of Object.entries(TILTING)) {
  test(`${name} turns toward the cursor on it, and lies flat again once it leaves`, async (t) => {
    const page = await visit(t);
    const all = [...page.document.querySelectorAll<HTMLElement>(selector)];
    assert.ok(all.length > 0);
    for (const el of all) {
      page.point(el, 0.9, 0.1);
      const { x, y } = turnOf(el);
      assert.ok(x > 0 && y > 0, `it faces the top right corner: ${el.style.transform}`);
      page.point(el, 0.1, 0.9);
      const back = turnOf(el);
      assert.ok(back.x < 0 && back.y < 0, `it faces the bottom left corner: ${el.style.transform}`);
      page.leave(el);
      assert.deepEqual(turnOf(el), FLAT);
    }
  });
}

test("the phone turns toward the cursor, wherever on the page it is", async (t) => {
  const page = await visit(t);
  const phone = page.document.querySelector<HTMLElement>("[data-stage-turn]")!;
  page.point(phone, -1, -0.5);
  const { x, y } = turnOf(phone);
  assert.ok(x > 0 && y < 0, `from its top left: ${phone.style.transform}`);
  page.point(phone, 1.4, 1.4);
  const back = turnOf(phone);
  assert.ok(back.x < 0 && back.y > 0, `from its bottom right: ${phone.style.transform}`);
});

/** Everything that turns toward a cursor. */
const TURNING = ["[data-stage-turn]", ...Object.values(TILTING)].join(", ");

for (const [who, visitor] of Object.entries({
  "on phones": { desktop: false, mouse: false },
  "on a touch screen as wide as a desktop": { mouse: false },
  "in a window as narrow as a phone": { desktop: false },
  "with reduced motion": { reduceMotion: true },
})) {
  test(`nothing tilts or shines ${who}`, async (t) => {
    const page = await visit(t, visitor);
    for (const el of page.document.querySelectorAll<HTMLElement>(TURNING)) {
      page.point(el, 0.9, 0.1);
      assert.deepEqual(turnOf(el), FLAT);
    }
    assert.equal(page.document.querySelectorAll("[data-sheen]").length, 0);
  });
}

test("turning on reduced motion lays everything flat, there and then", async (t) => {
  const page = await visit(t);
  const turned = page.document.querySelectorAll<HTMLElement>(TURNING);
  for (const el of turned) page.point(el, 0.9, 0.1);
  page.reduceMotion();
  for (const el of turned) assert.deepEqual(turnOf(el), FLAT, el.style.transform);
  assert.equal(page.document.querySelectorAll("[data-sheen]").length, 0);
});

test("a preview left turned while its group was opened again goes flat too", async (t) => {
  const page = await visit(t);
  const [first, second] = page.document.querySelectorAll<HTMLElement>('[data-feature-explorer] [role="tab"]');
  const preview = page.document.querySelector<HTMLElement>("[data-feature-group] [data-vignette]")!;
  page.point(preview, 0.9, 0.1);
  second!.click();
  first!.click();
  page.reduceMotion();
  assert.deepEqual(turnOf(preview), FLAT, preview.style.transform);
});

test("a finger on a screen that also has a mouse tilts nothing", async (t) => {
  const page = await visit(t);
  for (const el of page.document.querySelectorAll<HTMLElement>(TURNING)) {
    page.point(el, 0.9, 0.1, { pointerType: "touch" });
    assert.deepEqual(turnOf(el), FLAT);
  }
});

test("the try-it card holds still while a visitor types in it", async (t) => {
  const page = await visit(t);
  const card = page.document.querySelector<HTMLElement>("[data-try-card]")!;
  const fuel = card.querySelector<HTMLInputElement>('input[inputmode="decimal"]')!;
  card.querySelector("fieldset")!.disabled = false; // Its own script does this, and does not run here

  page.point(card, 0.9, 0.1);
  fuel.focus();
  page.press("8", fuel);
  assert.deepEqual(turnOf(card), FLAT, "it lies flat as the first figure is typed");
  page.point(card, 0.1, 0.9);
  assert.deepEqual(turnOf(card), FLAT, "whatever the mouse does");

  fuel.blur();
  page.point(card, 0.1, 0.9);
  assert.notDeepEqual(turnOf(card), FLAT, "and turns again once they are done");
});

test("nothing moves under a press or a drag", async (t) => {
  const page = await visit(t);
  const chart = page.document.querySelector("[data-scrubber-slider]")!;
  const preview = chart.closest<HTMLElement>("[data-vignette]")!;
  page.point(chart, 0.9, 0.1, { ms: 100 });
  const held = turnOf(preview);
  assert.notDeepEqual(held, FLAT);
  page.hold(chart);
  assert.deepEqual(turnOf(preview), held, "it stops, though it was still turning");
  page.point(chart, 0.1, 0.9, { pressed: true });
  assert.deepEqual(turnOf(preview), held, "it stays as it was when the drag began");
  page.point(chart, 0.1, 0.9);
  assert.notDeepEqual(turnOf(preview), held, "and follows the cursor again after it");
});

test("primary buttons pull a little toward the pointer, and go back when it leaves", async (t) => {
  const page = await visit(t);
  const buttons = [...page.document.querySelectorAll<HTMLElement>("main button, header a")].filter((el) =>
    ["Seal Fill-Up", "Try a Fill-Up"].includes(el.textContent!.trim()),
  );
  assert.equal(buttons.length, 2);
  for (const button of buttons) {
    page.point(button, 1, 1);
    const { x, y } = shiftOf(button);
    assert.ok(x > 0 && y > 0, `toward its bottom right corner: ${button.style.transform}`);
    page.leave(button);
    assert.deepEqual(shiftOf(button), { x: 0, y: 0 });
  }
});

test("buttons stay where they are with reduced motion", async (t) => {
  const page = await visit(t, { reduceMotion: true });
  const button = page.document.querySelector<HTMLElement>("[data-try-card] button")!;
  page.point(button, 1, 1);
  assert.deepEqual(shiftOf(button), { x: 0, y: 0 });
});
