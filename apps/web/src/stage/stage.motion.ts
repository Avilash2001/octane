import { gsap, ScrollTrigger } from "../motion/gsap.ts";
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
 * phone. The chapter in view is the last one whose text has reached the reading
 * line, so a jump or a reload mid-story lands on the right screen too.
 *
 * With motion on, the other chapters' text dims while the reader is in this
 * one (`is-away`, Chapter.astro). At the very top nothing is dimmed.
 */
export function createStage({ calm, desktop, signal }: Pick<MotionSetup, "calm" | "desktop" | "signal">): Stage {
  const chapters = [...document.querySelectorAll<HTMLElement>("[data-screen]")];
  const screens = [...document.querySelectorAll<HTMLElement>("[data-phone-screen]")];
  const listeners = new Set<(chapter: HTMLElement) => void>();
  let current: HTMLElement | undefined;
  /**
   * True while the lines below are being drawn, or ScrollTrigger is measuring
   * the page and the scroll position is not the reader's. ScrollTrigger calls
   * back at those times too.
   */
  let measuring = true;

  const lines = chapters.map((chapter) => {
    // Where a chapter begins: its text's top edge meets a line two thirds down
    // the screen. A chapter whose panel is itself sticky never sees its text
    // move that way, so it passes data-track="chapter" to be tracked whole. On
    // phones chapters are only as tall as their text.
    const byPanel = desktop && chapter.dataset.track !== "chapter";
    return {
      chapter,
      trigger: ScrollTrigger.create({
        trigger: (byPanel && chapter.querySelector("[data-chapter-panel]")) || chapter,
        start: byPanel ? "top 68%" : desktop ? "top 60%" : "top 74%",
        end: "max",
        onToggle: () => sync(),
      }),
    };
  });
  // The first pixel of scrolling, which ends the undimmed top of the page.
  const top = ScrollTrigger.create({ start: 1, end: "max", onToggle: () => sync() });

  function sync(): void {
    if (measuring) return;
    const scroll = top.scroll();
    const chapter = lines.findLast(({ trigger }) => scroll >= trigger.start)?.chapter ?? chapters[0];
    if (!chapter) return;

    for (const other of chapters) other.classList.toggle("is-away", !calm && scroll > 0 && other !== chapter);
    if (chapter === current) return;
    current = chapter;
    for (const screen of screens) screen.classList.toggle("is-on", screen.dataset.phoneScreen === chapter.dataset.screen);
    for (const listener of listeners) listener(chapter);
  }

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
      if (current) listener(current);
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
