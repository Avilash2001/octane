import { gsap, ScrollTrigger } from "./gsap.ts";
import { createStage } from "../stage/stage.motion.ts";
import type { Effect, MotionSetup } from "./effect.ts";
import { effects } from "./effects.ts";
import { REDUCED_MOTION } from "./reduced-motion.ts";
import { smoothScroll } from "./smooth-scroll.ts";

/** Runs one effect. If it fails, its own animations are undone and the rest go on. */
function run(effect: Effect, setup: MotionSetup): void {
  let failure: unknown;
  const scope = gsap.context(() => {
    try {
      effect(setup);
    } catch (error) {
      failure = error ?? new Error("unknown");
    }
  });
  if (failure === undefined) return;
  scope.revert();
  console.error("An effect failed, and its part of the page stays still.", failure);
}

/**
 * Starts the motion layer: smooth scrolling, the phone stage and every effect.
 * All of it is set up again, from a clean slate, when the visitor's
 * "reduce motion" setting, the composition or the pointer changes.
 */
export function startMotion(): void {
  gsap.matchMedia().add(
    {
      calm: REDUCED_MOTION,
      desktop: "(min-width: 900px)",
      finePointer: "(pointer: fine)",
      // GSAP runs the setup only while some condition holds; a phone may meet none of the others.
      always: "all",
    },
    ({ conditions }) => {
      const { calm = false, desktop = false, finePointer = false } = conditions ?? {};
      const end = new AbortController();
      const { signal } = end;

      if (!calm) smoothScroll(signal);
      const setup: MotionSetup = { calm, desktop, finePointer, signal, stage: createStage({ calm, desktop, signal }) };
      for (const effect of effects) run(effect, setup);

      return () => end.abort();
    },
  );
  // Line breaks settle when the fonts arrive; measure the story again.
  void document.fonts.ready.then(() => ScrollTrigger.refresh());
}
