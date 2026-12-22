import type { Effect, MotionSetup } from "../motion/effect.ts";
import { gsap } from "../motion/gsap.ts";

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

/** Only a mouse on the desktop composition: phones have no cursor to follow, and calm holds everything still. */
const followsCursor = ({ calm, desktop, finePointer }: MotionSetup) => !calm && desktop && finePointer;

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
  el.append(sheen);
  signal.addEventListener("abort", () => sheen.remove());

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
    if (event.pointerType !== "mouse" || event.buttons !== 0) return;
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
  el.addEventListener("pointermove", follow, { passive: true, signal });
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
    button.addEventListener(
      "pointermove",
      (event) => {
        if (event.pointerType !== "mouse") return;
        // Measured where it is now: the closer it gets, the weaker the pull, so it settles.
        const box = button.getBoundingClientRect();
        toX((event.clientX - (box.left + box.width / 2)) * 0.18);
        toY((event.clientY - (box.top + box.height / 2)) * 0.28);
      },
      { passive: true, signal },
    );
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
