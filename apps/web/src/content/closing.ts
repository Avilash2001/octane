/**
 * The end of the page: "Build it with me" and the closing call to action
 * (spec #63, stories 47–59). No star, follower or download counts, and no
 * testimonials.
 */
import { links } from "../site/links.ts";

/** Facts about Octane that anyone can check, next to the closing call to action. */
export const proofPoints = ["Open source, MIT", "No ads", "No account needed", "Works offline", "Free"] as const;

/**
 * How to join the closed test (story 56), for the closing before production.
 * The group is named, not linked: groups.google.com is not in the spec's
 * outside links.
 */
export const howToJoinClosedTest = {
  title: "How to join the closed test",
  who: "It runs in India, on Android 8.0 or later.",
  steps: [
    "Join the Google Group \u201cOctane India Testers\u201d with the Google account you use on Google Play.",
    "Open \u201cJoin the closed test\u201d with the same account, and become a tester.",
    "Install Octane from Google Play.",
  ],
} as const;

export interface WayToHelp {
  label: string;
  note: string;
  href: string;
  /** A second place to start, linked on the same row. */
  also?: { label: string; href: string };
}

/**
 * The rows of "Build it with me". They keep to the words of the app's About
 * section (apps/mobile/src/components/settings/about-section.tsx), with two
 * differences: the app's "Report a bug or share an idea" is two rows here, one
 * for each form, and the coffee link is never in the app (Play Payments policy).
 */
export const waysToHelp: readonly WayToHelp[] = [
  { label: "Star Octane on GitHub", note: "Support it in one click.", href: links.repo },
  { label: "Follow on GitHub", note: "See what I build next.", href: links.profile },
  {
    label: "Share an idea or a review",
    note: "Ideas and reviews land where I read them.",
    href: links.featureRequest,
  },
  { label: "Report a bug", note: "Straight to the bug-report form.", href: links.bugReport },
  {
    label: "Contribute",
    note: "Octane is open source. Pull requests are welcome.",
    href: links.contributing,
    also: { label: "Good first issues", href: links.goodFirstIssues },
  },
  {
    label: "Buy me a coffee",
    note: "Octane is free and always will be. If it\u2019s saved you a few rupees, you can buy me a coffee.",
    href: links.coffee,
  },
];
