/**
 * Builds recognised-text frames the way ML Kit reports them: blocks of lines
 * of elements, each with a bounding box. Shared by the Scan Reader tests and
 * the Log Fill-Up screen tests' fake ScanPort.
 */
import type { ScanFrame, ScanTextLine } from "../scan/scan-reader.ts";

const CHAR_WIDTH = 30;
const ROW_HEIGHT = 60;
const ROW_GAP = 60;
const ELEMENT_GAP = 40;

/**
 * One frame whose rows are text lines, top to bottom, each a list of
 * space-separated elements laid out left to right.
 */
export function frameOf(rows: readonly (readonly string[])[]): ScanFrame {
  const lines: ScanTextLine[] = rows.map((words, row) => {
    const y = row * (ROW_HEIGHT + ROW_GAP);
    let x = 0;
    const elements = words.map((text) => {
      const box = { x, y, width: text.length * CHAR_WIDTH, height: ROW_HEIGHT };
      x += box.width + ELEMENT_GAP;
      return { text, box };
    });
    return {
      text: words.join(" "),
      box: { x: 0, y, width: Math.max(0, x - ELEMENT_GAP), height: ROW_HEIGHT },
      elements,
    };
  });
  return {
    blocks: lines.map((line) => ({ text: line.text, box: line.box, lines: [line] })),
  };
}

/** A pump display: amount, volume and rate, each beside its label. */
export function pumpFrame({
  amount,
  volume,
  rate,
  preset,
}: {
  amount?: string;
  volume?: string;
  rate?: string;
  preset?: string;
}): ScanFrame {
  const rows: string[][] = [];
  if (preset !== undefined) rows.push(["PRESET", preset]);
  if (amount !== undefined) rows.push(["AMOUNT", amount]);
  if (volume !== undefined) rows.push(["VOLUME", volume]);
  if (rate !== undefined) rows.push(["RATE", rate]);
  return frameOf(rows);
}

/**
 * An instrument cluster: each row a line of the display, e.g.
 * `[["ODO", "18520", "km"], ["TRIP", "A", "245.3"], ["10:45"]]`.
 */
export function dashboardFrame(...rows: readonly (readonly string[])[]): ScanFrame {
  return frameOf(rows);
}
