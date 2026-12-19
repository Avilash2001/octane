/**
 * Helpers shared by the Scan Reader's pump and dashboard reading: the words
 * of a frame with their lines and boxes, and the letters ML Kit reads in
 * place of segment-display digits.
 */
import type { ScanBox, ScanFrame, ScanTextLine } from "./scan-reader.ts";

/** Letters ML Kit reads in place of segment-display digits. */
export const DIGIT_LOOKALIKES: Record<string, string> = {
  O: "0",
  o: "0",
  D: "0",
  Q: "0",
  I: "1",
  l: "1",
  "|": "1",
  i: "1",
  Z: "2",
  z: "2",
  S: "5",
  s: "5",
  b: "6",
  G: "6",
  B: "8",
  g: "9",
  q: "9",
};

/** A word that holds a digit, with its look-alike letters read as digits. */
export function digitsOf(text: string): string {
  return /\d/.test(text) ? [...text].map((ch) => DIGIT_LOOKALIKES[ch] ?? ch).join("") : text;
}

export function center(box: ScanBox): { x: number; y: number } {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export interface Word {
  text: string;
  box: ScanBox;
  line: ScanTextLine;
  /** Its place on its line, left to right. */
  index: number;
}

export function wordsOf(frame: ScanFrame): Word[] {
  const words: Word[] = [];
  for (const block of frame.blocks) {
    for (const line of block.lines) {
      const elements = line.elements.length
        ? line.elements
        : [{ text: line.text, box: line.box }];
      elements.forEach((element, index) => words.push({ ...element, line, index }));
    }
  }
  return words;
}
