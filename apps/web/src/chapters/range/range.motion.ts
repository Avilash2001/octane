import type { Effect } from "../../motion/effect.ts";

/**
 * Plays the Economy Range sequence on the phone. Each step's chapter lands its
 * Fill-Up in the ledger, shows the range after it, and moves the band to that
 * range's ends. It only says where things are; RangeScreen.astro's CSS decides
 * how they get there, and with reduced motion they are simply there.
 */
export const rangeSequence: Effect = ({ stage }) => {
  const screen = document.querySelector<HTMLElement>("[data-range-screen]");
  const band = screen?.querySelector<HTMLElement>("[data-range-band]");
  const ledger = screen?.querySelector<HTMLElement>("[data-range-ledger]");
  if (!screen || !band || !ledger) return;
  const readings = [...screen.querySelectorAll("[data-range-reading]")];
  /** Oldest first, though the ledger lists the newest on top. */
  const fills = [...ledger.querySelectorAll("[data-range-fill]")].reverse();

  stage.onChapter(({ dataset }) => {
    if (dataset.step === undefined) return;
    const step = Number(dataset.step);
    readings.forEach((reading, i) => reading.classList.toggle("is-on", i === step));
    fills.forEach((fill, i) => fill.classList.toggle("is-in", i <= step));
    ledger.style.setProperty("--landed", String(step + 1));

    const { rangeLow, rangeHigh } = dataset;
    band.classList.toggle("is-on", rangeLow !== undefined);
    // Back at the first Fill-Up there is no range: the band fades out where it stands.
    if (rangeLow === undefined || rangeHigh === undefined) return;
    band.style.setProperty("--low", rangeLow);
    band.style.setProperty("--high", rangeHigh);
  });
};
