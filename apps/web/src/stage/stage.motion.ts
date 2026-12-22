import { gsap, ScrollTrigger } from "../motion/gsap.ts";
import { followsCursor, onMouseMove } from "../motion/mouse.ts";
import type { Effect, MotionSetup } from "../motion/effect.ts";

/** The pinned phone, as effects see it. */
export interface Stage {
  /**
   * Calls back with the chapter in view: once now, then whenever the reader
   * moves to another one, in either direction. Read the chapter's own data
   * attributes to tell chapters apart (`data-screen`, or one you pass to
   * `<Chapter>`, such as `data-step`).
   */
  onChapter(listener: (chapter: HTMLElement) => void): void;
}

/**
 * Maps the scroll position to a chapter, and shows that chapter's screen on the
 * phone. A chapter takes the phone when its text rises to the reading line, and
 * scrolling back it takes the phone again when its text returns, so the screen
 * never changes to a chapter whose text is still out of sight. A jump or a
 * reload mid-story lands on the right chapter too.
 *
 * With motion on, the other chapters' text dims while the reader is in this
 * one (`is-away`, Chapter.astro). At the very top nothing is dimmed.
 */
export function createStage({ calm, desktop, signal }: Pick<MotionSetup, "calm" | "desktop" | "signal">): Stage {
  const chapters = [...document.querySelectorAll<HTMLElement>("[data-screen]")];
  const screens = [...document.querySelectorAll<HTMLElement>("[data-phone-screen]")];
  const listeners = new Set<(chapter: HTMLElement) => void>();
  /** The chapter in view, by its place in the story; -1 until the first look. */
  let current = -1;
  /**
   * True while the spans below are being made, or ScrollTrigger is measuring
   * the page and the scroll position is not the reader's. ScrollTrigger calls
   * back at those times too.
   */
  let measuring = true;

  const sync = (): void => {
    if (measuring || spans.length === 0) return;
    const scroll = top.scroll();
    const reached = Math.max(0, spans.findLastIndex((span) => scroll >= span.start));
    const notBackYet = reached === current - 1 && scroll > spans[reached]!.end;
    const next = notBackYet ? current : reached;

    chapters.forEach((chapter, i) => chapter.classList.toggle("is-away", !calm && scroll > 0 && i !== next));
    if (next === current) return;
    current = next;
    const chapter = chapters[next]!;
    for (const screen of screens) screen.classList.toggle("is-on", screen.dataset.phoneScreen === chapter.dataset.screen);
    for (const listener of listeners) listener(chapter);
  };
  const crossings = { onEnter: sync, onLeave: sync, onEnterBack: sync, onLeaveBack: sync };

  /** Where each chapter's text comes into view, and where it has left it. */
  const spans = chapters.map((chapter) => {
    // On phones chapters are only as tall as their text and follow each other
    // closely, so one line decides. On desktop a chapter is a full screen with
    // its text in the middle, so it is the text that counts, unless its panel
    // is sticky and the chapter is tracked whole (Chapter.astro).
    if (!desktop) return ScrollTrigger.create({ trigger: chapter, start: "top 74%", end: "bottom 74%", ...crossings });
    if (chapter.dataset.track === "chapter") {
      return ScrollTrigger.create({ trigger: chapter, start: "top 60%", end: "bottom 60%", ...crossings });
    }
    const text = chapter.querySelector("[data-chapter-panel]");
    return ScrollTrigger.create({ trigger: text, start: "top 68%", end: "bottom 32%", ...crossings });
  });
  // The first pixel of scrolling, which ends the undimmed top of the page.
  const top = ScrollTrigger.create({ start: 1, end: "max", ...crossings });

  const measure = () => {
    measuring = true;
  };
  const measured = () => {
    measuring = false;
    sync();
  };
  ScrollTrigger.addEventListener("refreshInit", measure);
  ScrollTrigger.addEventListener("refresh", measured);
  signal.addEventListener("abort", () => {
    ScrollTrigger.removeEventListener("refreshInit", measure);
    ScrollTrigger.removeEventListener("refresh", measured);
  });
  measured();

  return {
    onChapter(listener) {
      listeners.add(listener);
      const chapter = chapters[current];
      if (chapter) listener(chapter);
    },
  };
}

/** On desktop the phone leans a little further away as the story goes on. Calm: it stands straight. */
export const phoneLean: Effect = ({ calm, desktop }) => {
  if (calm || !desktop) return;
  gsap.set("[data-stage-lean]", { transformPerspective: 1400 });
  gsap.to("[data-stage-lean]", {
    rotateY: -8,
    rotateZ: 1.5,
    ease: "none",
    scrollTrigger: { trigger: "[data-story]", start: "top top", end: "bottom bottom", scrub: 1 },
  });
};

/** How far the phone turns with the cursor a whole screen away from it, in degrees. */
const TURN = { x: 9, y: 14 };

/**
 * On desktop the phone also turns toward the cursor, wherever on the page it
 * is, and the highlight on its glass moves the same way (spec #63, story 76b).
 * Calm, or with no cursor: it faces the reader.
 */
export const phoneTurn: Effect = (setup) => {
  if (!followsCursor(setup)) return;
  const { signal } = setup;
  const phone = document.querySelector<HTMLElement>("[data-stage-turn]")!;
  const glass = phone.querySelector<HTMLElement>("[data-stage-glass]")!;
  gsap.set(phone, { transformPerspective: 1400 });
  const slowly = { duration: 1.1, ease: "power3.out" };
  const leanBack = gsap.quickTo(phone, "rotationX", slowly);
  const faceRight = gsap.quickTo(phone, "rotationY", slowly);

  const follow = (event: PointerEvent) => {
    const box = phone.getBoundingClientRect();
    if (box.bottom < 0) return; // The story is over, and the phone has scrolled away
    // From the phone's middle to the cursor, as a share of the screen
    const across = (event.clientX - (box.left + box.width / 2)) / window.innerWidth;
    const down = (event.clientY - (box.top + box.height / 2)) / window.innerHeight;
    leanBack(-down * TURN.x);
    faceRight(across * TURN.y);
    // The highlight starts from just above the middle of the glass, and goes a little further than the cursor.
    glass.style.setProperty("--across", (0.5 + across * 1.2).toFixed(3));
    glass.style.setProperty("--down", (0.4 + down * 0.9).toFixed(3));
  };
  onMouseMove(window, follow, signal);
  signal.addEventListener("abort", () => {
    glass.style.removeProperty("--across");
    glass.style.removeProperty("--down");
  });
};
