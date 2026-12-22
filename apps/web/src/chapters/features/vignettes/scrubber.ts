/**
 * Lets a visitor read a drawn chart mark by mark (spec #63, story 25): by
 * dragging a finger or a mouse across it, or from the keyboard. The markup is
 * InsightsVignette.astro's.
 *
 * This is behaviour, not motion, so it runs from the component's own script
 * and works even if the motion layer never loads.
 */

/** One mark of a scrubber chart, such as a month's bar, as the build wrote it into the page. */
export interface ScrubberReading {
  /** Where its middle sits across the plot, 0 to 1. */
  x: number;
  /** "₹4,132" */
  value: string;
  /** "Dec 2026 · 1 Fill-Up · 36.4 L" */
  date: string;
  /** What a screen reader says: "December 2026: ₹4,132, 1 Fill-Up, 36.4 litres". */
  spoken: string;
}

/** How far a finger moves sideways before it is reading the chart, not scrolling the page: the app's distance, in pixels. */
const SCRUBS_AFTER = 6;

/** `slice` holds the drawn chart and the slider that lies over it, one step for each reading. */
export function startScrubber(slice: HTMLElement): void {
  const slider = slice.querySelector<HTMLInputElement>("[data-scrubber-slider]")!;
  const plot = slice.querySelector<HTMLElement>("[data-scrubber-plot]")!;
  const value = slice.querySelector<HTMLElement>("[data-scrubber-value]")!;
  const date = slice.querySelector<HTMLElement>("[data-scrubber-date]")!;
  const hint = slice.querySelector<HTMLElement>("[data-scrubber-hint]")!;
  const marks = [...plot.querySelectorAll<HTMLElement>("[data-scrubber-mark]")];
  const readings: ScrubberReading[] = JSON.parse(slider.dataset.readings!);

  let shown = slider.valueAsNumber;
  const read = (index: number): void => {
    const reading = readings[index]!;
    shown = index;
    slider.value = String(index);
    slider.setAttribute("aria-valuetext", reading.spoken);
    value.textContent = reading.value;
    date.textContent = reading.date;
    marks.forEach((mark, i) => mark.classList.toggle("is-read", i === index));
  };
  const readNearest = (event: PointerEvent): void => {
    const { left, width } = plot.getBoundingClientRect();
    const across = (event.clientX - left) / width;
    const away = readings.map(({ x }) => Math.abs(x - across));
    read(away.indexOf(Math.min(...away)));
  };

  // Browsers disagree on touch: some move a slider only by its thumb, which
  // nobody can see here, and some jump to any finger that lands, even one that
  // scrolls the page. So while a pointer is down, the chart follows it alone.
  let press: { id: number; x: number; y: number; scrubs: boolean } | null = null;

  slider.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    // The drag goes on when the pointer strays off the chart.
    slider.setPointerCapture(event.pointerId);
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, scrubs: event.pointerType === "mouse" };
    if (press.scrubs) readNearest(event);
  });
  slider.addEventListener("pointermove", (event) => {
    if (event.pointerId !== press?.id) return;
    const sideways = Math.abs(event.clientX - press.x);
    press.scrubs ||= sideways > SCRUBS_AFTER && sideways > Math.abs(event.clientY - press.y);
    if (press.scrubs) readNearest(event);
  });
  slider.addEventListener("pointerup", (event) => {
    if (event.pointerId !== press?.id) return;
    press = null;
    readNearest(event);
  });
  slider.addEventListener("pointercancel", (event) => {
    if (event.pointerId !== press?.id) return;
    press = null;
    // It was a scroll. The slider goes back to the mark the chart still shows.
    read(shown);
  });

  // The arrow keys, Home, End and a screen reader's own gestures move the slider by themselves.
  slider.addEventListener("input", () => {
    if (!press) read(slider.valueAsNumber);
  });

  slider.hidden = false;
  hint.hidden = false;
}
