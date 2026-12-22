// Arriving (spec #63, stories 1, 2, 71 and 78): the intro plays on a first
// visit only, one switch says whether the page may move, and without scripts
// neither the intro nor any motion is asked for.
//
// These run the landing page's own inline scripts, the ones a browser runs
// before it first paints, against a stand-in browser.
import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { SITE_ORIGIN, builtPage } from "./built-site.ts";

/** A visitor's browser: what it remembers between visits, and its "reduce motion" setting. */
class Browser {
  #reduceMotion: boolean;
  #memory: Map<string, string> | undefined;
  #listeners: (() => void)[] = [];

  constructor({ reduceMotion = false, storage = true } = {}) {
    this.#reduceMotion = reduceMotion;
    this.#memory = storage ? new Map() : undefined;
  }

  /**
   * Opens the landing page, from a link on the page at `from` if there is one,
   * and returns the flags its scripts leave on <html>.
   */
  visit(from = ""): Record<string, string | undefined> {
    this.#listeners = [];
    const browser = this;
    const dataset: Record<string, string | undefined> = {};
    const window = {
      document: { documentElement: { dataset }, referrer: from },
      location: { origin: SITE_ORIGIN },
      get localStorage() {
        const memory = browser.#memory;
        if (!memory) throw new Error("SecurityError: storage is blocked");
        return {
          getItem: (key: string) => memory.get(key) ?? null,
          setItem: (key: string, value: string) => void memory.set(key, value),
        };
      },
      matchMedia: (query: string) => {
        assert.equal(query, "(prefers-reduced-motion: reduce)");
        return {
          get matches() {
            return browser.#reduceMotion;
          },
          addEventListener: (_: "change", listener: () => void) => void browser.#listeners.push(listener),
        };
      },
    };
    const context = vm.createContext(Object.defineProperties({}, Object.getOwnPropertyDescriptors(window)));
    for (const script of inlineScripts()) vm.runInContext(script, context);
    return dataset;
  }

  setReduceMotion(on: boolean): void {
    this.#reduceMotion = on;
    for (const listener of this.#listeners) listener();
  }
}

/** The classic scripts written into the page, in order. */
const inlineScripts = () =>
  builtPage("before-production", "/")
    .doc.querySelectorAll("script")
    .filter((s) => !s.hasAttribute("src") && !s.hasAttribute("type"))
    .map((s) => s.textContent);

test("the intro plays on a first visit and is skipped on the next", () => {
  const browser = new Browser();
  assert.equal(browser.visit().arrival, "intro");
  assert.equal(browser.visit().arrival, "quick");
  assert.equal(browser.visit().arrival, "quick");
});

test("the intro opens the site, so it is skipped when the visitor is already on it", () => {
  assert.equal(new Browser().visit(`${SITE_ORIGIN}/privacy/`).arrival, "quick");
  assert.equal(new Browser().visit("https://github.com/").arrival, "intro");
});

test("a browser that blocks storage still gets the page", () => {
  assert.equal(new Browser({ storage: false }).visit().arrival, "intro");
});

test("one switch follows the visitor's 'reduce motion' setting, also while the page is open", () => {
  assert.equal(new Browser().visit().motion, "full");

  const browser = new Browser({ reduceMotion: true });
  const flags = browser.visit();
  assert.equal(flags.motion, "calm");
  browser.setReduceMotion(false);
  assert.equal(flags.motion, "full");
  assert.equal(flags.arrival, undefined, "the arrival does not replay when the setting changes");
});

test("without scripts the page asks for no intro and no motion", () => {
  const html = builtPage("before-production", "/").doc.querySelector("html")!;
  assert.equal(html.getAttribute("data-arrival"), undefined);
  assert.equal(html.getAttribute("data-motion"), undefined);
});
