import { ScrollTrigger } from "../../motion/gsap.ts";
import type { Effect } from "../../motion/effect.ts";

/**
 * The card grows when a verdict or an error lands in it, which moves every
 * chapter below. Their triggers are measured again, once any scrolling is over.
 * The movement itself is CSS (TryFillUp.astro), so it needs none of this.
 */
export const tryCardResize: Effect = ({ signal }) => {
  const card = document.querySelector("[data-try-card]");
  if (!card) return;
  const observer = new ResizeObserver(() => ScrollTrigger.refresh(true));
  observer.observe(card);
  signal.addEventListener("abort", () => observer.disconnect());
};
