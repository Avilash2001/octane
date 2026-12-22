import type { Effect } from "../motion/effect.ts";
import { gsap } from "../motion/gsap.ts";
import { onMouseMove } from "../motion/mouse.ts";

/** How far the dial turns from the top of the page to its end, in degrees. */
const TURN = 48;
/** How far it moves away from the cursor at the edges of the screen, in px. */
const AWAY = { x: 18, y: 12 };

/**
 * The gauge dial behind the page (spec #63, story 76a). Its arc shows the
 * Economy Range of the chapter in view, where there is one. It turns slowly as
 * the page scrolls, steps back once the story is over, and moves a little
 * against the cursor, which sets it further away than the page. Calm: the dial
 * holds still, and the arc is simply at each range.
 */
export const gaugeDial: Effect = ({ calm, finePointer, stage, signal }) => {
  const dial = document.querySelector<HTMLElement>("[data-gauge-dial]")!;
  const arc = dial.querySelector<SVGElement>("[data-dial-arc]")!;

  stage.onChapter(({ dataset: { rangeLow, rangeHigh } }) => {
    arc.toggleAttribute("data-lit", rangeLow !== undefined);
    // With no range to show, it goes out where it is.
    if (rangeLow === undefined || rangeHigh === undefined) return;
    arc.style.setProperty("--low", rangeLow);
    arc.style.setProperty("--high", rangeHigh);
  });
  signal.addEventListener("abort", () => {
    arc.removeAttribute("data-lit");
    arc.style.removeProperty("--low");
    arc.style.removeProperty("--high");
  });

  if (calm) return;
  gsap.to(dial, { rotation: TURN, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: 1.2 } });
  gsap.to(dial, {
    opacity: 0.45,
    ease: "none",
    scrollTrigger: { trigger: "#try", start: "top 90%", end: "top 30%", scrub: true },
  });

  if (!finePointer) return;
  const slowly = { duration: 1.6, ease: "power3.out" };
  const toX = gsap.quickTo(dial, "x", slowly);
  const toY = gsap.quickTo(dial, "y", slowly);
  const moveAway = (event: PointerEvent) => {
    toX((0.5 - event.clientX / window.innerWidth) * 2 * AWAY.x);
    toY((0.5 - event.clientY / window.innerHeight) * 2 * AWAY.y);
  };
  onMouseMove(window, moveAway, signal);
};
