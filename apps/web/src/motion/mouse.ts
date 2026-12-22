import type { MotionSetup } from "./effect.ts";

/** Only a mouse on the desktop composition: phones have no cursor to follow, and calm holds everything still. */
export const followsCursor = ({ calm, desktop, finePointer }: MotionSetup): boolean => !calm && desktop && finePointer;

/** Follows a mouse as it moves over `target`. A finger is left alone: it scrolls and taps, and never rests on a thing. */
export function onMouseMove(target: HTMLElement | Window, follow: (event: PointerEvent) => void, signal: AbortSignal): void {
  const listener = (event: Event) => {
    if ((event as PointerEvent).pointerType === "mouse") follow(event as PointerEvent);
  };
  target.addEventListener("pointermove", listener, { passive: true, signal });
}
