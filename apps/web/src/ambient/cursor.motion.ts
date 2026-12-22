import type { Effect } from "../motion/effect.ts";
import { gsap } from "../motion/gsap.ts";
import { followsCursor, onMouseMove } from "../motion/mouse.ts";

interface Tilt {
  selector: string;
  /** How far it turns to each side, with the cursor at its left or right edge. */
  degrees: number;
  /** It lies flat while something in it has the focus: nobody should type on a slope. */
  flatWhileFocused?: boolean;
}

const TILTS: readonly Tilt[] = [
  { selector: "[data-vignette]", degrees: 5 },
  { selector: "[data-try-card]", degrees: 4, flatWhileFocused: true },
  { selector: "[data-release]", degrees: 5 },
];

/**
 * The feature previews, the try-it card and the shipped releases turn gently
 * toward the cursor on them, and a sheen follows it (spec #63, story 76b). They
 * hold still under a press, so a click lands and a drag has nothing to fight.
 */
export const cursorTilt: Effect = (setup) => {
  if (!followsCursor(setup)) return;
  for (const tilt of TILTS) {
    for (const el of document.querySelectorAll<HTMLElement>(tilt.selector)) startTilt(el, tilt, setup.signal);
  }
};

function startTilt(el: HTMLElement, { degrees, flatWhileFocused = false }: Tilt, signal: AbortSignal): void {
  const sheen = document.createElement("span");
  sheen.className = "sheen"; // sheen.css
  sheen.dataset.sheen = "";
  el.append(sheen);
  signal.addEventListener("abort", () => {
    sheen.remove();
    // GSAP undoes the tilt by itself, but a group's entrance (features.motion.ts)
    // ends by putting its previews back as they were when it began: maybe tilted.
    gsap.set(el, { clearProps: "transform" });
  });

  gsap.set(el, { transformPerspective: 1100 });
  const gently = { duration: 0.7, ease: "power3.out" };
  const leanBack = gsap.quickTo(el, "rotationX", gently);
  const faceRight = gsap.quickTo(el, "rotationY", gently);

  const isInUse = () => flatWhileFocused && el.matches(":focus-within");
  const layFlat = () => {
    leanBack(0);
    faceRight(0);
    sheen.classList.remove("is-lit");
  };
  const follow = (event: PointerEvent) => {
    if (event.buttons !== 0) return;
    if (isInUse()) return layFlat();
    const box = el.getBoundingClientRect();
    const across = (event.clientX - box.left) / box.width;
    const down = (event.clientY - box.top) / box.height;
    leanBack((0.5 - down) * 1.4 * degrees);
    faceRight((across - 0.5) * 2 * degrees);
    sheen.style.setProperty("--across", across.toFixed(3));
    sheen.style.setProperty("--down", down.toFixed(3));
    sheen.classList.add("is-lit");
  };
  const holdStill = () => {
    leanBack.tween.pause();
    faceRight.tween.pause();
  };
  onMouseMove(el, follow, signal);
  el.addEventListener("pointerdown", holdStill, { signal });
  el.addEventListener("pointerleave", layFlat, { signal });
  // The mouse may rest on it when the typing starts.
  el.addEventListener("keydown", () => isInUse() && layFlat(), { signal });
}

/** The page's primary buttons pull a little toward the pointer on them (spec #63, story 76). */
export const magneticButtons: Effect = (setup) => {
  if (!followsCursor(setup)) return;
  const { signal } = setup;
  for (const button of document.querySelectorAll<HTMLElement>("[data-magnetic]")) {
    const quickly = { duration: 0.5, ease: "power3.out" };
    const toX = gsap.quickTo(button, "x", quickly);
    const toY = gsap.quickTo(button, "y", quickly);
    const pull = (event: PointerEvent) => {
      // Measured where it is now: the closer it gets, the weaker the pull, so it settles.
      const box = button.getBoundingClientRect();
      toX((event.clientX - (box.left + box.width / 2)) * 0.18);
      toY((event.clientY - (box.top + box.height / 2)) * 0.28);
    };
    onMouseMove(button, pull, signal);
    button.addEventListener(
      "pointerleave",
      () => {
        toX(0);
        toY(0);
      },
      { signal },
    );
  }
};
