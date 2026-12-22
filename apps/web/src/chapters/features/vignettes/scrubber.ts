/**
 * Lets a visitor read a drawn chart point by point (spec #63, story 25): by
 * dragging a finger or a mouse across it, or from the keyboard. The markup is
 * InsightsVignette.astro's.
 *
 * This is behaviour, not motion, so it runs from the component's own script
 * and works even if the motion layer never loads.
 */

/** One point of a scrubber chart, as the build wrote it into the page. */
export interface ScrubberReading {
  /** Where it sits on the plot: 0 to 1, across and down. */
  x: number;
  y: number;
  /** "₹7.23" */
  value: string;
  /** "16 Nov" */
  date: string;
  /** What a screen reader says: "16 November: ₹7.23 per km". */
  spoken: string;
}

/** `slice` holds the drawn chart and the slider that lies over it, one step for each reading. */
export function startScrubber(slice: HTMLElement): void {
  const slider = slice.querySelector<HTMLInputElement>("[data-scrubber-slider]")!;
  const plot = slice.querySelector<HTMLElement>("[data-scrubber-plot]")!;
  const value = slice.querySelector<HTMLElement>("[data-scrubber-value]")!;
  const date = slice.querySelector<HTMLElement>("[data-scrubber-date]")!;
  const hint = slice.querySelector<HTMLElement>("[data-scrubber-hint]")!;
  const readings: ScrubberReading[] = JSON.parse(slider.dataset.readings!);

  const read = (index: number): void => {
    const reading = readings[index]!;
    slider.value = String(index);
    slider.setAttribute("aria-valuetext", reading.spoken);
    value.textContent = reading.value;
    date.textContent = reading.date;
    plot.style.setProperty("--x", String(reading.x));
    plot.style.setProperty("--y", String(reading.y));
  };

  // The arrow keys, Home, End and a screen reader's own gestures move the slider by themselves.
  slider.addEventListener("input", () => read(slider.valueAsNumber));

  // Some phones move a slider only by its thumb, which nobody can see here. So
  // a pointer reads the point nearest to it, wherever on the chart it is.
  const readNearest = (event: PointerEvent): void => {
    const { left, width } = plot.getBoundingClientRect();
    const across = Math.min(1, Math.max(0, (event.clientX - left) / width));
    read(Math.round(across * (readings.length - 1)));
  };
  slider.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    // The drag goes on when the pointer strays off the chart.
    slider.setPointerCapture(event.pointerId);
    readNearest(event);
  });
  slider.addEventListener("pointermove", (event) => {
    if (slider.hasPointerCapture(event.pointerId)) readNearest(event);
  });

  slider.hidden = false;
  hint.hidden = false;
}
