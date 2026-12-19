/**
 * The site's name and hero copy (spec #63, stories 3 and 8). Plain language,
 * domain terms as in GLOSSARY.md.
 */
export const site = {
  name: "Octane",
  /** The store name's second line, set under the wordmark. */
  secondaryLine: "Fuel & Mileage Tracker",
  /** The hero headline, one entry per line as it is set on the page. */
  headline: ["Every litre,", "accounted for."],
  subline:
    "A private, bloat-free fuel log that learns what your vehicle really returns. Free, open source, and on your phone, not someone\u2019s cloud.",
} as const;

/** The headline as one sentence, for titles and alt text. */
export const headline = site.headline.join(" ");
