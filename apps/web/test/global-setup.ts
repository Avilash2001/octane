// Builds the site once per launch setting before any test file runs.
import { LAUNCH_STAGES, buildSite } from "./built-site.ts";

export function globalSetup(): void {
  for (const stage of LAUNCH_STAGES) buildSite(stage);
}
