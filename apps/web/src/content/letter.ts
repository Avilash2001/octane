/**
 * The owner's letter, word for word as agreed (the end of spec #63). Change
 * the words there first: test/letter.test.ts holds the page to them.
 */

/** What the letter asks. Each one has its answer on the phone's Insights screen. */
export type Question = "returns" | "spend" | "fuel";

export interface OpeningSentence {
  text: string;
  /** The question this sentence asks, if it asks one. */
  question?: Question;
}

/** The first paragraph, set large. */
const opening: readonly OpeningSentence[] = [
  { text: "I like knowing exactly where my things stand." },
  { text: "What my vehicle really returns on a litre.", question: "returns" },
  { text: "What I actually spend on fuel.", question: "spend" },
  { text: "Whether a different fuel is worth the extra, or just a better story.", question: "fuel" },
];

export const letter = {
  /** Under the mark, where a letter says where and when it was written. */
  dateline: "Kolkata \u00b7 December 2026",
  opening,
  rest: [
    "I wanted a tool that gave me that, and nothing else. No bloat. No account. No company holding my data, or charging me for a look at my own numbers.",
    "I\u2019m a software developer and a designer, so I built it myself. Octane keeps everything on your phone unless you ask it to sync. Its numbers admit what they don\u2019t know yet, and get sharper with every fill.",
    "It costs nothing, and it always will. The code is open, so you can check every claim on this page, or make it your own.",
  ],
  name: "Avilash Ghosh",
  craft: "Software developer and designer",
  city: "Kolkata",
} as const;
