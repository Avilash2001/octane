/**
 * The shipped log (spec #63, stories 45 and 46): every release and
 * over-the-air update, newest first, each in one or two plain lines. The dates
 * and contents come from docs/RELEASE_HANDOFF.md and the closed specs. Add a
 * new release at the top.
 */
interface ReleaseNotes {
  version: string;
  /** The day it was published, as an ISO date. */
  date: string;
  title: string;
  summary: string;
}

/** Each links to where it came from: the issue that specced it, or the change itself. */
export type Release = ReleaseNotes &
  (
    | {
        /** The GitHub issue that specced it. */
        spec: number;
        /** The link's words, when "Spec #n" would not be true. */
        specLabel?: string;
      }
    | {
        /** The commit that brought it in, when no issue did. */
        change: string;
      }
  );

export const releases: readonly Release[] = [
  {
    version: "0.4.0",
    date: "2026-12-22",
    title: "Over the air: a tidier ten",
    summary:
      "A Fuel Economy just under 10 now reads 10, not 10.0. The fix came from a contributor.",
    spec: 102,
    specLabel: "Issue #102",
  },
  {
    version: "0.4.0",
    date: "2026-12-22",
    title: "Over the air: buttons in reach",
    summary:
      "Seal Fill-Up and Save Vehicle show as soon as the form opens, and stay above the keyboard. Settings links the privacy policy.",
    change: "2d36da9",
  },
  {
    version: "0.4.0",
    date: "2026-12-19",
    title: "Scan",
    summary:
      "A Dashboard Photo and a Pump Photo fill in the Fill-Up. You check it and seal it. Needs Android 8.0 or later.",
    spec: 47,
  },
  {
    version: "0.3.0",
    date: "2026-12-19",
    title: "Over the air: Settings and About",
    summary:
      "The Settings gear sits in the header of every tab. A new About section says who makes Octane and how to help.",
    spec: 47,
  },
  {
    version: "0.3.0",
    date: "2026-12-19",
    title: "Over the air: the estimation engine",
    summary:
      "An Economy Range that works with partial fills and narrows as you log. With it came Fuel Left, the Gauge Curve, Conflict hints and Drift.",
    spec: 32,
  },
  {
    version: "0.3.0",
    date: "2026-12-19",
    title: "Over the air: daily Local Benchmark Prices",
    summary:
      "A Rate Sheet published every day keeps them current, each price labelled PPAC, Estimated or Checked by hand.",
    spec: 22,
  },
  {
    version: "0.3.0",
    date: "2026-12-14",
    title: "Seamless launch and your data",
    summary:
      "The splash hands straight over to your garage. Erase Data, Account Deletion, the Location Primer and in-app updates arrived too.",
    spec: 7,
  },
  {
    version: "0.2.0",
    date: "2026-12-13",
    title: "Obsidian and NeoPOP",
    summary:
      "The redesign: the Vault Deck, pump-fast logging, the Collector Vault and Insights. 0.2.1 followed the same day and asks only for approximate location.",
    spec: 1,
  },
  {
    version: "0.1.0",
    date: "2026-12-02",
    title: "The first Fill-Up",
    summary: "A fuel log kept on your phone, with Indian Fuel Variants, \u20b9 and city pump rates.",
    // Built before there were specs. The first one, opened later that day, set out what to change.
    spec: 1,
    specLabel: "Led to spec #1",
  },
];
