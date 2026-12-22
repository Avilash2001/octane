import { gsap, ScrollTrigger } from "../../motion/gsap.ts";
import type { Effect } from "../../motion/effect.ts";
import { GROUP_SHOWN } from "./feature-explorer.ts";

/**
 * How many digits the odometer drum for `unit` (1, 10, …) has turned past at
 * `value`. As in a car, it moves only while the drums to its right go from 9
 * back to 0.
 */
const digitsTurned = (value: number, unit: number): number =>
  Math.floor(value / unit) + Math.max(0, (value % unit) - (unit - 1));

/**
 * The count rolls up from zero on odometer drums, once, when it comes into
 * view. The drums lie over the number and go when they reach it, so the page
 * keeps the plain number throughout. Calm: it is simply there.
 */
export const featureCountRoll: Effect = ({ calm, signal }) => {
  const count = document.querySelector<HTMLElement>("[data-feature-count]");
  if (calm || !count) return;
  const total = Number(count.textContent);

  const span = (className: string, text = ""): HTMLSpanElement => {
    const el = document.createElement("span");
    el.className = className;
    el.textContent = text;
    return el;
  };
  const odometer = span("odometer");
  odometer.setAttribute("aria-hidden", "true");
  const drums = [...String(total)].map((finalDigit, i, { length }) => {
    // Playfair's figures differ in width, so the digit it stops on, unseen, sizes the drum.
    const drum = span("odometer__drum", finalDigit);
    const digits = span("odometer__digits");
    // Round the drum once, so 9 rolls on to 0.
    for (const digit of "01234567890") digits.append(span("odometer__digit", digit));
    drum.append(digits);
    odometer.append(drum);
    return { digits, unit: 10 ** (length - 1 - i) };
  });
  const turnTo = (value: number): void => {
    // Each digit is 1em tall on its drum (FeaturesChapter.astro).
    for (const { digits, unit } of drums) digits.style.transform = `translateY(${-(digitsTurned(value, unit) % 10)}em)`;
  };
  const finish = (): void => {
    odometer.remove();
    count.classList.remove("is-rolling");
  };

  turnTo(0);
  count.append(odometer);
  count.classList.add("is-rolling");
  signal.addEventListener("abort", finish);

  const reading = { value: 0 };
  gsap.to(reading, {
    value: total,
    duration: 1.6,
    ease: "expo.out",
    onUpdate: () => turnTo(reading.value),
    onComplete: finish,
    scrollTrigger: { trigger: count, start: "top 85%", once: true },
  });
};

/** A group just chosen rises into place, its slice of the app first. Calm: it is simply there. */
export const featureGroupEntrance: Effect = ({ calm, signal }) => {
  // GSAP reverts by itself only what an effect makes while it is set up, and entrances come later.
  const entrances = gsap.context(() => {});
  signal.addEventListener("abort", () => entrances.revert());

  document.querySelector("[data-feature-explorer]")?.addEventListener(
    GROUP_SHOWN,
    (event) => {
      // Groups differ in height, so everything below has moved.
      ScrollTrigger.refresh();
      if (calm) return;
      const panel = (event as CustomEvent<HTMLElement>).detail;
      entrances.add(() => {
        gsap.fromTo(
          panel.children,
          { autoAlpha: 0, y: 10 },
          { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.03, ease: "expo.out", overwrite: "auto" },
        );
      });
    },
    { signal },
  );
};
