/**
 * Where Octane stands on Google Play. It decides the call to action everywhere
 * on the site (spec #63, "Launch setting"):
 * - "before-production": a "Coming to Google Play" badge that is not a link,
 *   with "Join the closed test"
 * - "in-production": "Get it on Google Play", with "Rate it on Google Play"
 */
export type LaunchStage = "before-production" | "in-production";

/**
 * THE launch setting. On launch day, once Play approves production, change
 * this one line to "in-production".
 */
export const LAUNCH_STAGE: LaunchStage = "before-production";

const STAGES: readonly LaunchStage[] = ["before-production", "in-production"];

/**
 * The launch stage this build uses: LAUNCH_STAGE, unless the OCTANE_LAUNCH_STAGE
 * environment variable names the other value. The built-site tests use the
 * variable to build both states; a preview deployment can too. Build time
 * only: call it from component frontmatter, never from a browser script.
 */
export function launchStage(override = process.env.OCTANE_LAUNCH_STAGE): LaunchStage {
  if (override === undefined || override === "") return LAUNCH_STAGE;
  const stage = STAGES.find((s) => s === override);
  if (!stage) {
    throw new Error(`OCTANE_LAUNCH_STAGE must be one of ${STAGES.join(", ")}, not "${override}"`);
  }
  return stage;
}
