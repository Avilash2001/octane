// "Your turn at the pump." (spec #63, stories 18–24 and 77): the visitor logs
// the Pulsar's next Fill-Up. The figures are the demo model's, which
// demo-model.test.ts covers; here they are read off the built page.
//
// To see what a visitor would, the tests run the built page's own script on the
// built page, then type, press keys and seal as a visitor does.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mock, test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { SITE_ORIGIN, builtFiles, builtPage, outPath, textOf } from "./built-site.ts";

const STAGE = "before-production";

/** What an element says, piece by piece: its parts are laid out in rows and columns, not separated by spaces. */
function says(node: Node): string {
  const pieces = [...node.childNodes].map((child) => (child.nodeType === 3 ? child.textContent! : says(child)));
  return pieces.join(" ").replace(/\s+/g, " ").trim();
}

/** The page as built, in a DOM that has fields, focus and events, but with no script run on it. */
const openPage = () => new JSDOM(builtPage(STAGE, "/").text, { url: `${SITE_ORIGIN}/`, pretendToBeVisual: true }).window;

let visits = 0;

/** Opens the page with the section's script running, and hands back what a visitor can see and do there. */
async function visit(t: TestContext, { vibrate }: { vibrate?: Navigator["vibrate"] } = {}) {
  const window = openPage();
  const { document } = window;
  if (vibrate) Object.assign(window.navigator, { vibrate });
  // jsdom lays nothing out, so it has nothing to scroll.
  window.Element.prototype.scrollIntoView = () => {};
  /** Times the browser was left to send the form somewhere. */
  let sent = 0;
  window.addEventListener("submit", (event) => {
    if (!event.defaultPrevented) sent += 1;
  });
  const scripts = new Map(builtFiles(STAGE, ".js").map((file) => ["/" + file.path, file]));
  const script = [...document.querySelectorAll("script[src]")]
    .map((el) => scripts.get(el.getAttribute("src")!))
    .find((file) => file?.text.includes("data-try-card"));
  assert.ok(script, "the section has a script of its own");

  const node = Object.getOwnPropertyDescriptors(globalThis);
  for (const name of ["document", "navigator"] as const) {
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
    t.after(() => {
      if (node[name]) Object.defineProperty(globalThis, name, node[name]);
      else delete (globalThis as Partial<typeof globalThis>)[name];
    });
  }
  t.after(() => window.close());
  // A new query each time, so the module runs afresh.
  await import(`${pathToFileURL(outPath(STAGE, script.path)).href}?visit=${++visits}`);

  const section = document.querySelector("#try")!;
  /** A form control by the name a screen reader gives it. */
  const control = (name: string): HTMLInputElement => {
    const found = [...section.querySelectorAll("input")].find((input) => {
      const names = input.getAttribute("aria-labelledby")?.split(" ").map((id) => document.getElementById(id)!);
      return says((names ?? [...input.labels!])[0]!) === name;
    });
    assert.ok(found, `there is a control named "${name}"`);
    return found;
  };
  /** What a screen reader adds after a control's name and value. */
  const describes = (input: HTMLElement) =>
    (input.getAttribute("aria-describedby") ?? "")
      .split(" ")
      .map((id) => says(document.getElementById(id)!))
      .filter(Boolean)
      .join(" ");
  const sealButton = [...section.querySelectorAll("button")].find((button) => says(button) === "Seal Fill-Up");
  assert.ok(sealButton, "there is a Seal Fill-Up button");
  return {
    document,
    section,
    seal: () => sealButton.click(),
    sent: () => sent,
    /** What a screen reader is told about the figures while the visitor types. */
    heard: () => says(section.querySelector('[role="status"]:not([aria-atomic])')!),
    /** The Peak-End verdict, where a screen reader announces it; empty until a Fill-Up is sealed. */
    verdict: () => says(section.querySelector('[role="status"][aria-atomic="true"]')!),
    control,
    readout: () => says(section.querySelector('[aria-label="Live Readout"]')!),
    /** The fields marked wrong, and what each says is the matter. */
    errors: () =>
      Object.fromEntries(
        ["Fuel", "Cost", "Odometer"].flatMap((name) => {
          const input = control(name);
          if (input.getAttribute("aria-invalid") !== "true") return [];
          const unit = says(input.parentElement!);
          return [[name, describes(input).replace(unit, "").trim()]];
        }),
      ),
    /** The "Tank full" switch, with the reason given beside it. */
    tankFull: () => ({ on: control("Tank full").checked, why: describes(control("Tank full")) }),
    type(name: string, text: string) {
      const input = control(name);
      input.focus();
      input.value = text;
      input.dispatchEvent(new window.Event("input", { bubbles: true }));
    },
  };
}

/** Petrol in Kolkata, from the Rate Sheet the site is built with. */
const kolkataPetrol = (): number => {
  const sheet = JSON.parse(readFileSync(new URL("../../../docs/rate-sheet-v1.json", import.meta.url), "utf8"));
  return sheet.cities.find(({ city }: { city: string }) => city === "Kolkata").petrol.value;
};

test("the visitor takes over straight after the Peak-End verdict, before today's prices", () => {
  const headings = builtPage(STAGE, "/").doc.querySelectorAll("h2").map(textOf);
  const turn = headings.indexOf("Your turn at the pump.");
  assert.deepEqual(headings.slice(turn - 1, turn + 2), [
    "Sharper with every fill.",
    "Your turn at the pump.",
    "What your city pays.",
  ]);
});

test("the header leads there, under its own name", () => {
  const link = builtPage(STAGE, "/").doc.querySelectorAll("header a").find((a) => textOf(a) === "Try a Fill-Up");
  assert.equal(link?.getAttribute("href"), "#try");
});

test("without scripts, the sample Fill-Up and its Live Readout are there to read, and nothing can be sent", () => {
  const section = openPage().document.querySelector("#try")!;
  const fields = [...section.querySelectorAll<HTMLInputElement>('input:not([type="checkbox"])')];
  assert.deepEqual(fields.map((field) => [says(field.labels![0]!), field.value]), [
    ["Fuel", "8.2"],
    ["Cost", "928.24"],
    ["Odometer", "13729"],
  ]);
  const text = says(section.querySelector('[aria-label="Live Readout"]')!);
  assert.match(text, /Pump Unit Price ₹113\.20 \/L/);
  assert.match(text, /Interval \+341 km since 13,388 km/);
  // The price is the Rate Sheet's own, with its city and source, never a sample.
  assert.ok(text.includes(`Local Benchmark Price ₹${kolkataPetrol().toFixed(2)}/L`), text);
  assert.match(text, /Kolkata · (PPAC|Estimated|Checked by hand)/);

  // "Nothing you type leaves this page": a form that no script has taken over can't be used or submitted.
  assert.match(says(section), /Nothing you type leaves this page/);
  for (const control of section.querySelectorAll("input, button")) {
    assert.ok(control.matches(":disabled"), "it waits for the script");
    assert.ok(!control.hasAttribute("name"), "it has no name to be sent under");
  }
  assert.match(section.querySelector("noscript")!.innerHTML, /needs JavaScript/);
});

test("the Live Readout follows what is typed", async (t) => {
  const { type, readout } = await visit(t);
  type("Fuel", "10");
  type("Cost", "1150");
  assert.match(readout(), /Pump Unit Price ₹115\.00 \/L/);
  type("Odometer", "13700");
  assert.match(readout(), /Interval \+312 km since 13,388 km/);
  type("Odometer", "13,729"); // as the card itself writes the last reading
  assert.match(readout(), /Interval \+341 km since 13,388 km/);
});

test("the pump's price is compared with the Local Benchmark Price as it changes", async (t) => {
  const { type, readout } = await visit(t);
  const benchmark = kolkataPetrol();
  type("Fuel", "10");
  type("Cost", (benchmark * 11).toFixed(2));
  assert.match(readout(), /10\.0% above Kolkata/);
  type("Cost", (benchmark * 9).toFixed(2));
  assert.match(readout(), /10\.0% below Kolkata/);
});

test("a figure waits, rather than guess, until its numbers are in", async (t) => {
  const { type, readout } = await visit(t);
  type("Cost", "");
  type("Odometer", "137");
  assert.match(readout(), /Pump Unit Price — \/L/);
  assert.match(readout(), /Interval — since 13,388 km/);
  assert.doesNotMatch(readout(), /% (above|below)/);
});

test("Tank full is guessed from the amounts, and says why", async (t) => {
  const { type, tankFull } = await visit(t);
  assert.deepEqual(tankFull(), { on: true, why: "an odd amount, so probably full" });
  type("Cost", "900");
  assert.deepEqual(tankFull(), { on: false, why: "a round amount, so probably partial" });
  type("Cost", "928.24");
  assert.deepEqual(tankFull(), { on: true, why: "an odd amount, so probably full" });
  type("Cost", "");
  assert.deepEqual(tankFull(), { on: false, why: "guessed once fuel and cost are in" });
});

test("the visitor's own Tank full answer beats the guess, whatever they type next", async (t) => {
  const { type, control, tankFull } = await visit(t);
  control("Tank full").click();
  assert.deepEqual(tankFull(), { on: false, why: "a partial fill" });
  type("Cost", "931.17");
  assert.deepEqual(tankFull(), { on: false, why: "a partial fill" });
  control("Tank full").click();
  type("Cost", "900");
  assert.deepEqual(tankFull(), { on: true, why: "filled until the pump stopped" });
});

test("Seal Fill-Up ends on the Peak-End verdict: how this Fill-Up moved the Economy Range", async (t) => {
  const { type, seal, verdict } = await visit(t);
  assert.equal(verdict(), "", "nothing is claimed before a Fill-Up is sealed");
  seal();
  assert.equal(
    verdict(),
    "Fill-Up Sealed. Narrowed to 42 km/L ± 2 Was 42 km/L ± 3 before this Fill-Up. The tank is now known to be full.",
  );
  type("Fuel", "8.54");
  type("Cost", "900");
  seal();
  assert.equal(verdict(), "Fill-Up Sealed. Widened to 40 km/L ± 3 Was 42 km/L ± 3 before this Fill-Up.");
});

test("each Seal is another try at the same Fill-Up, so the same numbers always teach the same", async (t) => {
  const { type, seal, verdict } = await visit(t);
  seal();
  const first = verdict();
  type("Odometer", "13600");
  seal();
  assert.notEqual(verdict(), first);
  type("Odometer", "13729");
  seal();
  assert.equal(verdict(), first);
});

test("sealing keeps what was typed on the page", async (t) => {
  const { type, control, seal, sent } = await visit(t);
  type("Odometer", "13700");
  seal();
  type("Odometer", "");
  seal();
  assert.equal(sent(), 0, "the form is never sent, sealed or refused");
  assert.equal(control("Fuel").value, "8.2");
});

test("the visitor's Tank full answer is what gets sealed", async (t) => {
  const { control, seal, verdict } = await visit(t);
  control("Tank full").click();
  seal();
  assert.doesNotMatch(verdict(), /known to be full/);
});

test("numbers that don't fit the history are sealed with a Conflict and its likely causes", async (t) => {
  const { type, seal, verdict } = await visit(t);
  type("Odometer", "14100");
  seal();
  assert.match(verdict(), /^Fill-Up Sealed\. Widened to 37–52 km\/L /);
  assert.match(
    verdict(),
    /This Fill-Up conflicts with the ones before it: a Fill-Up before this looks unlogged, or the odometer looks too high\.$/,
  );
});

test("numbers that don't make a Fill-Up are refused, each with its reason, and the first takes focus", async (t) => {
  const { document, type, control, seal, verdict, errors } = await visit(t);
  type("Cost", "");
  type("Odometer", "13388");
  seal();
  assert.deepEqual(errors(), { Cost: "Required", Odometer: "Must be above the last odometer" });
  assert.equal(document.activeElement, control("Cost"));
  assert.equal(verdict(), "");

  type("Cost", "928.24");
  assert.deepEqual(errors(), { Odometer: "Must be above the last odometer" }, "a corrected number is fine at once");
  type("Odometer", "13729");
  seal();
  assert.deepEqual(errors(), {});
  assert.match(verdict(), /^Fill-Up Sealed/);
});

test("while typing, a number that can't be right says why, but an empty one waits for Seal, as in the app", async (t) => {
  const { type, errors } = await visit(t);
  type("Fuel", "eight");
  type("Cost", "0");
  type("Odometer", "13388");
  assert.deepEqual(errors(), {
    Fuel: "Numbers only",
    Cost: "Cost must be more than 0",
    Odometer: "Must be above the last odometer",
  });
  for (const name of ["Fuel", "Cost", "Odometer"]) type(name, "");
  assert.deepEqual(errors(), {});
});

test("a screen reader hears why a Seal is refused, even from the field that is wrong", async (t) => {
  const { type, control, heard, seal } = await visit(t);
  control("Odometer").focus();
  type("Odometer", "13388");
  type("Cost", "");
  seal();
  assert.equal(heard(), "Not sealed. Cost: Required. Odometer: Must be above the last odometer.");
});

test("a Conflict keeps its own mark once the numbers change", async (t) => {
  const { section, type, seal } = await visit(t);
  const mark = () => [...section.querySelectorAll('[role="status"] svg')].map((svg) => svg.innerHTML);
  seal();
  const sealed = mark();
  type("Odometer", "14100");
  seal();
  const conflict = mark();
  assert.equal(sealed.length, 1);
  assert.equal(conflict.length, 1);
  assert.notDeepEqual(conflict, sealed);
  type("Odometer", "13729");
  assert.deepEqual(mark(), conflict);
});

test("a refused Fill-Up takes the last one's verdict away", async (t) => {
  const { type, seal, verdict } = await visit(t);
  seal();
  type("Fuel", "eight");
  seal();
  assert.equal(verdict(), "");
});

test("Seal Fill-Up gives one short vibration where the browser can", async (t) => {
  const pulses: unknown[] = [];
  const { seal } = await visit(t, { vibrate: (pattern) => pulses.push(pattern) > 0 });
  assert.deepEqual(pulses, []);
  seal();
  assert.equal(pulses.length, 1);
  assert.equal(typeof pulses[0], "number", "one pulse, not a pattern");
});

test("a screen reader hears the figures that changed once typing pauses, not at every key", async (t) => {
  mock.timers.enable({ apis: ["setTimeout"] });
  t.after(() => mock.timers.reset());
  const { type, control, heard, seal } = await visit(t);
  const pause = () => mock.timers.tick(1500);
  // Ten litres at 10% above today's Kolkata price, so the Rate Sheet can change without failing this.
  const cost = (kolkataPetrol() * 11).toFixed(2);

  type("Fuel", "10");
  type("Cost", cost.slice(0, 2));
  type("Cost", cost);
  assert.equal(heard(), "", "nothing yet, while the keys are going down");
  pause();
  assert.match(heard(), /^Pump Unit Price ₹[\d.]+\/L\. Local Benchmark Price ₹[\d.]+\/L, 10\.0% above\./);
  assert.match(heard(), /Tank full off, a round amount, so probably partial\.$/);
  assert.doesNotMatch(heard(), /Interval/, "the distance has not changed");

  type("Odometer", "13700");
  pause();
  assert.equal(heard(), "Interval +312 km.");

  // The switch says its own state, and the verdict is worth hearing by itself.
  control("Tank full").click();
  pause();
  assert.equal(heard(), "Interval +312 km.");
  type("Odometer", "13729");
  seal();
  pause();
  assert.equal(heard(), "Interval +312 km.");

  // Reaching the switch before the pause is over loses nothing that was typed.
  type("Odometer", "13650");
  control("Tank full").click();
  pause();
  assert.equal(heard(), "Interval +262 km.");

  type("Odometer", "13388");
  pause();
  assert.equal(heard(), "Odometer: Must be above the last odometer.");
});
