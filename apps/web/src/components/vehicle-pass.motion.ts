import type { Effect } from "../motion/effect.ts";

/** How long each finish holds before the next one fades in. */
const HOLD_MS = 4200;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * Brings every Vehicle Pass to life (spec #63, stories 5–7): its metal catches
 * the light from the pointer, or from tilting the phone where the browser
 * allows it, and a pass with several faces cycles through them, resting while
 * the cursor is on it. Calm: the pass lies still in its first finish.
 */
export const vehiclePasses: Effect = ({ calm, finePointer, signal }) => {
  const passes = [...document.querySelectorAll<HTMLElement>("[data-vehicle-pass]")];
  signal.addEventListener("abort", () => passes.forEach(settle));
  if (calm) return;

  for (const pass of passes) cycle(pass, signal);
  if (finePointer) followPointer(passes, signal);
  else followTilt(passes, signal);
};

/** False while the pass is on a phone screen that is not showing. */
const isShown = (pass: HTMLElement) => pass.checkVisibility({ visibilityProperty: true });

/** Sets where the light falls: 0 to 1 across and down the pass. VehiclePass.astro turns it into the turn and the glint. */
function light(pass: HTMLElement, x: number, y: number): void {
  pass.style.setProperty("--light-x", x.toFixed(3));
  pass.style.setProperty("--light-y", y.toFixed(3));
}

const facesOf = (pass: HTMLElement) => [...pass.querySelectorAll<HTMLElement>("[data-pass-face]")];

const showFace = (faces: readonly HTMLElement[], index: number) =>
  faces.forEach((face, i) => face.classList.toggle("is-on", i === index));

/** Back to how the page was served: flat, evenly lit, the first finish. */
function settle(pass: HTMLElement): void {
  pass.style.removeProperty("--light-x");
  pass.style.removeProperty("--light-y");
  showFace(facesOf(pass), 0);
}

function followPointer(passes: readonly HTMLElement[], signal: AbortSignal): void {
  window.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType !== "mouse") return;
      for (const pass of passes) {
        if (!isShown(pass)) continue;
        const box = pass.getBoundingClientRect();
        light(
          pass,
          clamp((event.clientX - box.left) / box.width, -0.2, 1.2),
          clamp((event.clientY - box.top) / box.height, -0.2, 1.2),
        );
      }
    },
    { passive: true, signal },
  );
}

/**
 * Follows the phone's tilt from how it is usually held, leaning back 45°.
 * Browsers that ask first (iOS) send nothing, and the pass stays as it is: a
 * permission prompt is too much to ask for a glint.
 */
function followTilt(passes: readonly HTMLElement[], signal: AbortSignal): void {
  window.addEventListener(
    "deviceorientation",
    ({ beta, gamma }) => {
      if (beta === null || gamma === null) return;
      const x = 0.5 + clamp(gamma / 50, -0.5, 0.5);
      const y = 0.5 + clamp((beta - 45) / 60, -0.5, 0.5);
      for (const pass of passes) if (isShown(pass)) light(pass, x, y);
    },
    { passive: true, signal },
  );
}

function cycle(pass: HTMLElement, signal: AbortSignal): void {
  const faces = facesOf(pass);
  if (faces.length < 2) return;

  let index = 0;
  let timer = 0;
  const rest = () => window.clearInterval(timer);
  const go = () => {
    rest();
    timer = window.setInterval(() => {
      if (!isShown(pass)) return;
      index = (index + 1) % faces.length;
      showFace(faces, index);
    }, HOLD_MS);
  };

  pass.addEventListener("pointerenter", rest, { signal });
  pass.addEventListener("pointerleave", go, { signal });
  signal.addEventListener("abort", rest);
  go();
}
