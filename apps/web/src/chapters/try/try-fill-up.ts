/**
 * Lets the visitor log the Pulsar's next Fill-Up (spec #63, stories 18–24). The
 * markup is TryFillUp.astro's, and what it says comes from next-fill-up.ts.
 *
 * This is behaviour, not motion, so it runs from the section's own script and
 * works even if the motion layer never loads.
 */
import type { FullFill } from "@octane/core";
import type { PeakEndVerdict, PumpNumbers } from "../../demo/demo-model.ts";
import { errorsIn, readoutOf, seal, tankFull } from "./next-fill-up.ts";

/** How long the phone buzzes on "Seal Fill-Up", in ms: a tap, as in the app. */
const TAP = 12;
/** How long typing must pause before a screen reader hears the new figures, in ms. */
const TYPING_PAUSE = 900;

/** In the form's order. */
const FIELDS = ["fuel", "cost", "odometer"] as const;

function find<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`The try-it card has no ${selector}`);
  return found;
}

/** The demo model's figure while its numbers aren't in, which the app draws as a dash. */
const UNKNOWN = "--";
const shown = (value: string) => (value === UNKNOWN ? "\u2014" : value);

/**
 * Tells a screen reader the figures that changed. Every figure at every key
 * would drown the typing, so it waits for a pause.
 */
function createTeller(status: HTMLElement) {
  let told: readonly string[] = [];
  let pause: ReturnType<typeof setTimeout> | undefined;
  return {
    /** `heard`: a figure the visitor has already had from the control itself. */
    tellSoon(figures: readonly string[], heard?: string): void {
      if (heard) told = [...told, heard];
      clearTimeout(pause);
      pause = setTimeout(() => {
        const changed = figures.filter((figure) => !told.includes(figure));
        if (changed.length > 0) status.textContent = changed.join(" ");
        told = figures;
      }, TYPING_PAUSE);
    },
    /** Leaves these unsaid: they were there from the start, or a verdict matters more. */
    skip(figures: readonly string[]): void {
      clearTimeout(pause);
      told = figures;
    },
  };
}

export function startTryFillUp(card: HTMLFormElement): void {
  const field = (name: keyof PumpNumbers) => find<HTMLInputElement>(card, `[data-try-field="${name}"]`);
  const fields = { fuel: field("fuel"), cost: field("cost"), odometer: field("odometer") };
  const price = find(card, "[data-try-price]");
  const delta = find(card, "[data-try-delta]");
  const interval = find(card, "[data-try-interval]");
  const fullSwitch = find<HTMLInputElement>(card, "[data-try-full]");
  const fullNote = find(card, "[data-try-full-note]");

  const verdictSlot = find(card, "[data-try-verdict]");
  const teller = createTeller(find(card, "[data-try-status]"));
  const sealedVerdict = find<HTMLTemplateElement>(card, "[data-try-sealed]");

  /** The visitor's own "Tank full"; null while Octane is guessing. */
  let answer: FullFill | null = null;
  /** The last Seal was refused, so each wrong number says why until it is right. */
  let refused = false;

  const typed = (): PumpNumbers => ({
    fuel: fields.fuel.value,
    cost: fields.cost.value,
    odometer: fields.odometer.value,
  });

  /** Shows what follows from the numbers as they are now, and returns it in words. */
  const update = (): { figures: string[]; tankFigure: string } => {
    const readout = readoutOf(typed());
    price.textContent = shown(readout.pumpUnitPrice.value);
    interval.textContent = shown(readout.interval.value);
    delta.textContent = readout.benchmark?.delta ?? "";
    delta.dataset.tone = readout.benchmark?.tone;

    const tank = tankFull(typed(), answer);
    fullSwitch.checked = tank.fullFill === "full";
    fullNote.textContent = tank.note;

    const errors = refused ? errorsIn(typed()) : {};
    for (const name of FIELDS) {
      const message = find(card, `[data-try-error="${name}"]`);
      message.textContent = errors[name] ?? "";
      message.hidden = !errors[name];
      fields[name].setAttribute("aria-invalid", String(Boolean(errors[name])));
    }

    const { pumpUnitPrice, benchmark, interval: distance } = readout;
    const tankFigure = `Tank full ${fullSwitch.checked ? "on" : "off"}, ${tank.note}.`;
    const figures = [
      pumpUnitPrice.value !== UNKNOWN && `Pump Unit Price ${pumpUnitPrice.value}${pumpUnitPrice.unit}.`,
      benchmark?.delta && `Local Benchmark Price ${benchmark.price}, ${benchmark.delta}.`,
      distance.value !== UNKNOWN && `Interval ${distance.value}.`,
      tankFigure,
    ].filter((figure) => typeof figure === "string");
    return { figures, tankFigure };
  };

  /** A new element each time, so it is announced, and lands, even when it says the same again. */
  const showVerdict = ({ headline, caption, conflict }: PeakEndVerdict): void => {
    const verdict = sealedVerdict.content.cloneNode(true) as DocumentFragment;
    find(verdict, "[data-sealed-headline]").textContent = headline;
    for (const [selector, words] of [
      ["[data-sealed-caption]", caption],
      ["[data-sealed-conflict]", conflict],
    ] as const) {
      const line = find(verdict, selector);
      if (words) line.textContent = words;
      else line.remove();
    }
    verdictSlot.replaceChildren(verdict);
    verdictSlot.dataset.tryVerdict = conflict ? "conflict" : "sealed";
    // On a phone the verdict may land below the screen.
    const still = document.documentElement.dataset.motion !== "full";
    verdictSlot.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
  };

  card.addEventListener("input", (event) => {
    const isSwitch = event.target === fullSwitch;
    if (isSwitch) answer = fullSwitch.checked ? "full" : "partial";
    // The verdict is now about the numbers before this change.
    if (verdictSlot.dataset.tryVerdict) verdictSlot.dataset.tryVerdict = "past";
    const { figures, tankFigure } = update();
    teller.tellSoon(figures, isSwitch ? tankFigure : undefined);
  });
  card.addEventListener("submit", (event) => {
    event.preventDefault();
    // Only some browsers can (Chrome on Android); the rest have no vibrate at all.
    navigator.vibrate?.(TAP);
    const step = seal(typed(), answer);
    refused = !step;
    teller.skip(update().figures);
    if (step) {
      showVerdict(step.verdict);
      return;
    }
    verdictSlot.replaceChildren();
    verdictSlot.dataset.tryVerdict = "";
    fields[FIELDS.find((name) => errorsIn(typed())[name])!].focus();
  });
  // The browser may have kept what was typed before a reload.
  teller.skip(update().figures);
  find<HTMLFieldSetElement>(card, "[data-try-entry]").disabled = false;
}
