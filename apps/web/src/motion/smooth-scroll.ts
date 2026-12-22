import Lenis from "lenis";
import { gsap, ScrollTrigger } from "./gsap.ts";

/**
 * Smooth scrolling for the whole page, until the signal ends. It stays on
 * everywhere (spec #63, story 76d): an area that uses the wheel itself calls
 * preventDefault on just the events it uses, and the page sits those out.
 * Touch scrolling is the browser's own.
 */
export function smoothScroll(signal: AbortSignal): void {
  const lenis = new Lenis({
    lerp: 0.11,
    anchors: { duration: 1.4 },
    // Lenis itself scrolls on a wheel event even after preventDefault.
    virtualScroll: ({ event }) => !event.defaultPrevented,
  });
  // One clock: Lenis moves the page inside GSAP's tick, and ScrollTrigger reads it there.
  const tick = (seconds: number) => lenis.raf(seconds * 1000);
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  signal.addEventListener("abort", () => {
    gsap.ticker.remove(tick);
    lenis.destroy();
  });
}
