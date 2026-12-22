/**
 * Every address the site links to. Outside links are limited to the set in
 * spec #63 ("Outside links"); the built-site tests hold that set and fail on
 * any other outside address, so add new ones here and to the spec together.
 * The site's own address is `site` in astro.config.mjs.
 */

const REPO = "https://github.com/Avilash2001/octane";
const PLAY_PACKAGE = "com.octane.fueltracker";

/** Where people write for deletion requests and privacy questions. */
export const OWNER_EMAIL = "avilashghosh2001@gmail.com";
export const DELETION_SUBJECT = "Octane Account Deletion Request";

/** The GitHub issue where something was specced or is tracked. */
export const issue = (n: number): string => `${REPO}/issues/${n}`;

/** A change in the repo, by its commit. */
export const commit = (sha: string): string => `${REPO}/commit/${sha}`;

export const links = {
  // Pages on this site (spec #63, "Pages on the site")
  home: "/",
  privacy: "/privacy",
  deleteAccount: "/delete-account",

  // Account Deletion without the app: an email with its address and subject filled in
  deletionEmail: `mailto:${OWNER_EMAIL}?subject=${encodeURIComponent(DELETION_SUBJECT)}`,

  // The Octane app itself, by its deep-link scheme (`scheme` in apps/mobile/app.json)
  openApp: "octane://",

  // The repo, its issue forms and the good first issue list
  repo: REPO,
  issues: `${REPO}/issues`,
  featureRequest: `${REPO}/issues/new?template=feature_request.yml`,
  bugReport: `${REPO}/issues/new?template=bug_report.yml`,
  contributing: `${REPO}/blob/main/CONTRIBUTING.md`,
  goodFirstIssues: `${REPO}/labels/good%20first%20issue`,

  // The owner
  profile: "https://github.com/Avilash2001",
  ownerSite: "https://avilash.org",
  coffee: "https://buymeacoffee.com/avilashghop",

  // The Ministry of Petroleum's price office, where the Rate Sheet's Published Rates come from
  ppac: "https://ppac.gov.in",

  // Google Play
  playStore: `https://play.google.com/store/apps/details?id=${PLAY_PACKAGE}`,
  closedTest: `https://play.google.com/apps/testing/${PLAY_PACKAGE}`,
  // The closed test's Google Group: the opt-in link works only for its members
  testersGroup: "https://groups.google.com/g/octane-india-testers",
} as const;
