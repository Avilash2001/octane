/**
 * Lets the visitor log the Pulsar's next Fill-Up (spec #63, stories 18–24). The
 * markup is TryFillUp.astro's, and what it says comes from next-fill-up.ts.
 *
 * This is behaviour, not motion, so it runs from the section's own script and
 * works even if the motion layer never loads.
 */
import type { FullFill } from "@octane/core";
import { PLACEHOLDER, PUMP_FIELDS, type PeakEndVerdict, type PumpNumbers } from "../../demo/demo-model.ts";
import { errorsIn, readoutOf, seal, spokenFigures, tankFull, type SpokenFigures } from "./next-fill-up.ts";

/** How long the phone buzzes on "Seal Fill-Up", in ms: a tap, as in the app. */
const TAP = 12;
/** How long typing must pause before a screen reader hears the new figures, in ms. */
const TYPING_PAUSE = 900;

function find<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`The try-it card has no ${selector}`);
  return found;
}

/** The app draws a figure that isn't known yet as a dash. */
const shown = (value: string) => (value === PLACEHOLDER ? "\u2014" : value);

/**
 * Tells a screen reader the figures that changed. Every figure at every key
 * would drown the typing, so it waits for a pause.
 */
function createTeller(status: HTMLElement) {
  let told: Partial<SpokenFigures> = {};
  let pause: ReturnType<typeof setTimeout> | undefined;
  const skip = (figures: SpokenFigures): void => {
    clearTimeout(pause);
    told = figures;
  };
  return {
    /** Leaves these unsaid: they were there from the start, or a verdict matters more. */
    skip,
    /** `heard`: the figure the visitor has already had from the control itself. */
    tellSoon(figures: SpokenFigures, heard?: keyof SpokenFigures): void {
      if (heard) told = { ...told, [heard]: figures[heard] };
      clearTimeout(pause);
      pause = setTimeout(() => {
        const changed = (Object.keys(figures) as (keyof SpokenFigures)[])
          .filter((figure) => figures[figure] !== told[figure])
          .map((figure) => figures[figure])
          .filter(Boolean);
        if (changed.length > 0) status.textContent = changed.join(" ");
        told = figures;
      }, TYPING_PAUSE);
    },
    /** Says why at once. Focus may already be in the wrong field, and then nothing else would read it out. */
    refuse(figures: SpokenFigures): void {
      skip(figures);
      status.textContent = `Not sealed. ${figures.errors}`;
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
  const sealedVerdict = find<HTMLTemplateElement>(card, "[data-try-sealed]");
  const teller = createTeller(find(card, "[data-try-status]"));

  /** The visitor's own "Tank full"; null while Octane is guessing. */
  let answer: FullFill | null = null;
  /** The last Seal was refused, so a number still empty says "Required". */
  let refused = false;

  const typed = (): PumpNumbers => ({
    fuel: fields.fuel.value,
    cost: fields.cost.value,
    odometer: fields.odometer.value,
  });
  const spoken = (): SpokenFigures => spokenFigures(typed(), { answer, submitted: refused });

  /** Shows what follows from the numbers as they are now. */
  const show = (): void => {
    const readout = readoutOf(typed());
    price.textContent = shown(readout.pumpUnitPrice.value);
    interval.textContent = shown(readout.interval.value);
    delta.textContent = readout.benchmark?.delta ?? "";
    delta.dataset.tone = readout.benchmark?.tone;

    const tank = tankFull(typed(), answer);
    fullSwitch.checked = tank.fullFill === "full";
    fullNote.textContent = tank.note;

    const errors = errorsIn(typed(), { submitted: refused });
    for (const { field } of PUMP_FIELDS) {
      const message = find(card, `[data-try-error="${field}"]`);
      message.textContent = errors[field] ?? "";
      message.hidden = !errors[field];
      fields[field].setAttribute("aria-invalid", String(Boolean(errors[field])));
    }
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
    find<SVGElement>(verdict, conflict ? "[data-sealed-check]" : "[data-sealed-flag]").remove();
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
    show();
    teller.tellSoon(spoken(), isSwitch ? "tankFull" : undefined);
  });
  card.addEventListener("submit", (event) => {
    event.preventDefault();
    // Only some browsers can (Chrome on Android); the rest have no vibrate at all.
    navigator.vibrate?.(TAP);
    const step = seal(typed(), answer);
    refused = !step;
    show();
    if (step) {
      teller.skip(spoken());
      showVerdict(step.verdict);
      return;
    }
    verdictSlot.replaceChildren();
    verdictSlot.dataset.tryVerdict = "";
    teller.refuse(spoken());
    const errors = errorsIn(typed(), { submitted: true });
    fields[PUMP_FIELDS.find(({ field }) => errors[field])!.field].focus();
  });
  // The browser may have kept what was typed before a reload.
  show();
  teller.skip(spoken());
  find<HTMLFieldSetElement>(card, "[data-try-entry]").disabled = false;
}
