/**
 * Every address the site links to. Outside links are limited to the set in
 * spec #63 ("Outside links"); the built-site tests hold that set and fail on
 * any other outside address, so add new ones here and to the spec together.
 */

/** Where the site is served. Canonical and social preview addresses use it. */
export const SITE_ORIGIN = "https://octane.avilash.org";

const REPO = "https://github.com/Avilash2001/octane";
const PLAY_PACKAGE = "com.octane.fueltracker";

/** The GitHub issue where something was specced or is tracked. */
export const issue = (n: number): string => `${REPO}/issues/${n}`;

export const links = {
  // Pages on this site (spec #63, "Pages on the site"; #65 builds them)
  home: "/",
  privacy: "/privacy",
  deleteAccount: "/delete-account",

  // The repo, its issue forms and the good first issue list
  repo: REPO,
  featureRequest: `${REPO}/issues/new?template=feature_request.yml`,
  bugReport: `${REPO}/issues/new?template=bug_report.yml`,
  contributing: `${REPO}/blob/main/CONTRIBUTING.md`,
  goodFirstIssues: `${REPO}/labels/good%20first%20issue`,

  // The owner
  profile: "https://github.com/Avilash2001",
  ownerSite: "https://avilash.org",
  coffee: "https://buymeacoffee.com/avilashghop",

  // Google Play
  playStore: `https://play.google.com/store/apps/details?id=${PLAY_PACKAGE}`,
  closedTest: `https://play.google.com/apps/testing/${PLAY_PACKAGE}`,
} as const;
