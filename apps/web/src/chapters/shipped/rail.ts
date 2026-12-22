/** How fast the rail catches up with where it was sent, in ms: the page's own pace (motion/smooth-scroll.ts). */
const GLIDE_MS = 150;
/** The wheel has stopped when it has been quiet this long, in ms. */
const WHEEL_QUIET_MS = 140;
/** Less than this past a release, in px, the rail stays put instead of going on to the next one. */
const NUDGE = 48;
/** A release that would rest closer than this to the rail's end, in px, gives way to the end. */
const NEAR_END = 48;
/** A wheel may count in lines: how many px a line is. The page uses the same (Lenis). */
const LINE = 100 / 6;

interface RailParts {
  /** The scrolling list, one child per release. */
  rail: HTMLElement;
  newer: HTMLElement;
  older: HTMLElement;
}

/**
 * Moves the shipped rail sideways by wheel, by dragging with the mouse and with
 * its arrows (spec #63, story 45). It uses the wheel only while it can still
 * move that way, and prevents only the events it uses, so the page takes over
 * at either end (story 76d).
 *
 * The rail glides, and carries on to rest with a release on the page's left
 * edge. Calm: it goes straight to where it is sent, and stays where it was left.
 *
 * On phones the log is vertical: there is nowhere to go sideways, so none of
 * this does anything.
 */
export function startRail({ rail, newer, older }: RailParts): void {
  const releases = [...rail.children] as HTMLElement[];

  /** Where the rail is and where it is going, in px from its start. */
  let position = rail.scrollLeft;
  let target = position;
  let goingOlder = true;

  let frame = 0;
  let lastFrame = 0;
  let quiet = 0;
  let drag: { fromX: number; fromPosition: number } | undefined;

  const isCalm = () => document.documentElement.dataset.motion !== "full";
  const end = () => rail.scrollWidth - rail.clientWidth;

  function stop(): void {
    window.clearTimeout(quiet);
    cancelAnimationFrame(frame);
    frame = 0;
    target = position;
  }

  function place(left: number): void {
    position = left;
    rail.scrollLeft = left;
  }

  function glide(now: number): void {
    const elapsed = lastFrame ? now - lastFrame : 1000 / 60;
    lastFrame = now;
    const next = position + (target - position) * (1 - Math.exp(-elapsed / GLIDE_MS));
    const arrived = Math.abs(target - next) < 0.5;
    place(arrived ? target : next);
    frame = arrived ? 0 : requestAnimationFrame(glide);
  }

  function go(to: number, { jump = isCalm() } = {}): void {
    const next = Math.min(end(), Math.max(0, to));
    if (next !== target) goingOlder = next > target;
    target = next;
    if (jump) {
      place(next);
      stop();
    } else if (!frame) {
      lastFrame = 0;
      frame = requestAnimationFrame(glide);
    }
  }

  /** The nearest place to rest at or past a point: a release on the left edge, or the rail's end. */
  function restPast(point: number, older: boolean): number {
    const last = end();
    const first = releases[0]?.offsetLeft ?? 0;
    const rests = releases.map((release) => release.offsetLeft - first).filter((left) => left < last - NEAR_END);
    rests.push(last);
    return (older ? rests.find((left) => left >= point) : rests.findLast((left) => left <= point)) ?? point;
  }

  /**
   * Lets the rail carry on, the way it was going, to the next place to rest. It
   * never goes back: small turns of the wheel have to add up.
   */
  function settle(): void {
    if (isCalm()) return;
    const rest = restPast(goingOlder ? target - NUDGE : target + NUDGE, goingOlder);
    if (goingOlder ? rest > target : rest < target) go(rest);
  }

  rail.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey || drag) return; // Ctrl and the wheel zoom the page
      const turned = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      const canMove = turned > 0 ? target < end() - 1 : turned < 0 && target > 1;
      if (!canMove) return;
      event.preventDefault();
      const unit = [1, LINE, rail.clientWidth][event.deltaMode] ?? 1; // px, lines or pages
      go(target + turned * unit);
      window.clearTimeout(quiet);
      quiet = window.setTimeout(settle, WHEEL_QUIET_MS);
    },
    { passive: false },
  );

  rail.addEventListener("pointerdown", (event) => {
    stop(); // Whatever is pressed, the rail holds still under it
    const pressed = event.target as HTMLElement;
    const onScrollbar = pressed === rail && event.offsetY >= rail.clientHeight;
    if (event.pointerType !== "mouse" || event.button !== 0 || onScrollbar || pressed.closest("a") || end() <= 1) return;
    drag = { fromX: event.clientX, fromPosition: position };
    rail.setPointerCapture(event.pointerId);
    rail.classList.add("is-dragging");
  });
  rail.addEventListener("pointermove", (event) => {
    if (drag) go(drag.fromPosition - (event.clientX - drag.fromX), { jump: true });
  });
  rail.addEventListener("lostpointercapture", () => {
    if (!drag) return; // A finger lets go too, when the browser takes over its pan
    drag = undefined;
    rail.classList.remove("is-dragging");
    settle();
  });

  // The browser brings a link reached with the keyboard into view; let it.
  rail.addEventListener("focusin", stop);

  newer.addEventListener("click", () => go(restPast(target - 1, false)));
  older.addEventListener("click", () => go(restPast(target + 1, true)));

  /** Keeps up with the rail, and shows what is left of it: the arrows that still lead somewhere, and the fade (ShippedLog.astro). */
  function keepUp(): void {
    // Moved by something else: touch, the scrollbar, a resize, or the keyboard reaching a link
    if (!frame && !drag) position = target = rail.scrollLeft;
    const remaining = Math.max(0, end() - rail.scrollLeft);
    rail.style.setProperty("--rail-remaining", `${remaining}px`);
    newer.setAttribute("aria-disabled", String(rail.scrollLeft <= 2));
    older.setAttribute("aria-disabled", String(remaining <= 2));
  }
  rail.addEventListener("scroll", keepUp, { passive: true });
  window.addEventListener("resize", keepUp);
  keepUp();
}
