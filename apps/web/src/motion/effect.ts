import type { Stage } from "../stage/stage.motion.ts";

/** What an effect may count on while it runs. */
export interface MotionSetup {
  /**
   * The reduced-motion switch, for scripts: true when the visitor asked for
   * less motion. Show the calm version: the end state, with nothing travelling,
   * turning or looping.
   */
  calm: boolean;
  /** The two-column composition (900px and wider). */
  desktop: boolean;
  /** There is a mouse or trackpad, so effects may follow the cursor. */
  finePointer: boolean;
  /** The pinned phone, and which chapter it is showing. */
  stage: Stage;
  /**
   * Ends with this setup. Pass it to addEventListener, and listen for its
   * "abort" to undo anything GSAP does not know about (timers, observers,
   * classes).
   */
  signal: AbortSignal;
}

/**
 * One piece of motion. It runs when the motion layer starts, and again from a
 * clean slate whenever `calm`, `desktop` or `finePointer` changes: the GSAP
 * animations and ScrollTriggers it made are reverted first, and `signal` ends.
 *
 * Without the motion layer the page must read well, so an effect hides or dims
 * things itself; the markup and CSS never do it in advance.
 */
export type Effect = (setup: MotionSetup) => void;
