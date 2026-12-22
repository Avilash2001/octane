import type { Effect } from "../../motion/effect.ts";
import { gsap, ScrollTrigger, SplitText } from "../../motion/gsap.ts";

/** How faint a word is before the reader gets to it. */
const UNREAD = 0.18;
/** How many words are on their way up at once, the first nearly lit and the last barely. */
const LIGHTING = 5;

/**
 * How the opening is read as it scrolls: from its top edge entering at the
 * bottom of the screen until `end`. The words begin to light at `from`, and the
 * three questions are asked at `asks`, each a share of that way.
 */
interface Pace {
  end: string;
  from: number;
  asks: readonly [number, number, number];
}

/**
 * The prototype's: the words start to light 38% of a screen in, and take 70%
 * of a screen. The first question comes 20% after they start, and so on.
 */
const DESKTOP: Pace = { end: "+=108%", from: 38 / 108, asks: [58 / 108, 78 / 108, 98 / 108] };

/**
 * On phones the next chapter takes the phone when it rises to 74% of the way
 * down the screen (stage.motion.ts), so the paragraph is all lit just before
 * that. Each question is asked as its own words begin to light.
 */
const PHONE: Pace = { end: "bottom 72%", from: 0.2, asks: [0.36, 0.54, 0.72] };

/**
 * The opening (spec #63, story 13): its words light up as the reader comes to
 * them, and its questions underline one by one while the phone's Insights
 * screen lights the part that answers each.
 *
 * Nothing is dimmed until the paragraph first comes into view. Calm: the words
 * are lit from the start; a question's underline and its answer still come
 * together as the reader reaches it, but at once, with nothing drawn or
 * travelling (LetterChapter.astro, InsightsScreen.astro).
 */
export const letterOpening: Effect = ({ calm, desktop, signal }) => {
  const opening = document.querySelector<HTMLElement>("[data-letter-opening]")!;
  // Spans that stay inline, and no labels: a screen reader still meets one paragraph.
  const words = calm ? [] : (new SplitText(opening, { type: "words", tag: "span", aria: "none" }).words as HTMLElement[]);
  const questions = [...opening.querySelectorAll<HTMLElement>("[data-question]")];
  const insights = document.querySelector<HTMLElement>("[data-letter-answers]")!;
  const answers = [...insights.querySelectorAll<HTMLElement>("[data-answer]")];

  /** Lights the words up to a point in the paragraph: 0 before the first, 1 once all are lit. */
  const light = (read: number) => {
    const reached = read * (words.length - 1 + LIGHTING);
    words.forEach((word, i) => {
      const lit = gsap.utils.clamp(0, 1, (reached - i) / LIGHTING);
      word.style.opacity = String(UNREAD + (1 - UNREAD) * lit);
    });
  };

  let asked = -1;
  /** Underlines the first `count` questions, and answers the latest of them on the phone. */
  const ask = (count: number) => {
    if (count === asked) return;
    asked = count;
    questions.forEach((question, i) => question.classList.toggle("is-waiting", i >= count));
    const asking = questions[count - 1]?.dataset.question;
    const answer = answers.find((each) => each.dataset.answer === asking);
    for (const each of answers) {
      each.classList.toggle("is-answer", each === answer);
      each.classList.toggle("is-aside", answer !== undefined && each !== answer);
    }
    // Phones show only the top of the screen: scroll it until the answer is where the first one was.
    if (!desktop) insights.style.setProperty("--scrolled", `${answer ? answer.offsetTop - answers[0]!.offsetTop : 0}px`);
  };

  const { end, from, asks } = desktop ? DESKTOP : PHONE;
  ask(0);
  ScrollTrigger.create({
    trigger: opening,
    start: "top bottom",
    end,
    // Makes onUpdate follow the scroll at every change, a jump or a reload included.
    scrub: true,
    onUpdate: ({ progress }) => {
      light(gsap.utils.clamp(0, 1, (progress - from) / (1 - from)));
      ask(asks.filter((at) => progress >= at).length);
    },
  });

  signal.addEventListener("abort", () => {
    for (const question of questions) question.classList.remove("is-waiting");
    for (const answer of answers) answer.classList.remove("is-answer", "is-aside");
    insights.style.removeProperty("--scrolled");
  });
};

/**
 * The rest of the letter settles into place paragraph by paragraph. It fades
 * by opacity alone, so a screen reader never misses a paragraph that has not
 * come into view. Calm: it is simply there.
 */
export const letterParagraphs: Effect = ({ calm }) => {
  if (calm) return;
  for (const paragraph of document.querySelectorAll("[data-letter-paragraph]")) {
    gsap.from(paragraph, {
      opacity: 0,
      y: 18,
      duration: 1,
      ease: "expo.out",
      scrollTrigger: { trigger: paragraph, start: "top 85%" },
    });
  }
};

/**
 * The signature writes itself once, as one unbroken line at the hand's own pace:
 * quick on the long strokes, slower in the turns, never stopping. Then the i is
 * dotted and a faint light comes up behind. Calm: the letter is already signed,
 * and lit.
 */
export const letterSignature: Effect = ({ calm }) => {
  if (calm) return;
  const signature = document.querySelector("[data-signature]")!;
  const write = (part: string) => {
    const pen = gsap.timeline();
    for (const piece of signature.querySelectorAll<SVGPathElement>(`${part} path`)) {
      // Each piece is 1 long and its dash gap 1.1 (Signature.astro): this hides it, round ends and all.
      // No easing: the pieces' own times carry the pace, and any easing would show as a stop between them.
      pen.from(piece, {
        strokeDashoffset: 1.05,
        // GSAP rounds to whole pixels unless told not to: a piece 1 long would jump into view.
        autoRound: false,
        duration: Number(piece.dataset.seconds),
        ease: "none",
        immediateRender: true,
      });
    }
    return pen;
  };
  gsap
    .timeline({ scrollTrigger: { trigger: signature, start: "top 75%" } })
    .add(write("[data-signature-line]"))
    .add(write("[data-signature-dot]"), "+=0.16")
    .from("[data-signature-light]", { opacity: 0, duration: 2, ease: "sine.out", immediateRender: true }, "-=0.4");
};
