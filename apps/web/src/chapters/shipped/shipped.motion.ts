import { gsap } from "../../motion/gsap.ts";
import type { Effect } from "../../motion/effect.ts";

/**
 * The releases rise into place as the log is reached: along the rail one after
 * another on desktop, each on its own down the page on phones. They fade by
 * opacity alone, so the keyboard can reach a link that has not risen yet.
 * Calm: they are simply there.
 */
export const shippedEntrance: Effect = ({ calm, desktop }) => {
  if (calm) return;
  document.querySelectorAll<HTMLElement>("[data-rail] > li").forEach((entry, i) => {
    gsap.from(entry, {
      opacity: 0,
      y: 24,
      duration: 0.9,
      ease: "expo.out",
      delay: desktop ? i * 0.08 : 0,
      scrollTrigger: { trigger: entry, start: "top 80%" },
    });
  });
};
