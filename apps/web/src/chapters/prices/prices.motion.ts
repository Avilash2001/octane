import { gsap } from "../../motion/gsap.ts";
import type { Effect } from "../../motion/effect.ts";

/**
 * The price table fills in row by row as it arrives, like a ledger being
 * written up. Calm: the rows are simply there.
 *
 * Only opacity, never visibility: a screen reader may read the rows before the
 * reader has scrolled to them.
 */
export const priceRows: Effect = ({ calm }) => {
  if (calm) return;
  gsap.from("[data-prices] tbody tr", {
    opacity: 0,
    y: 12,
    duration: 0.8,
    ease: "expo.out",
    stagger: 0.035,
    scrollTrigger: { trigger: "[data-prices] table", start: "top 82%" },
  });
};
