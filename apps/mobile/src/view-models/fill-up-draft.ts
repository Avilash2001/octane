/**
 * The Fill-Up Draft: a Log Fill-Up form kept on this phone across the
 * fuelling, so a Dashboard Photo taken on arrival survives until the Pump
 * Photo (spec #47). Pure, so it runs under `node --test`.
 */
import { newFillUpForm, type FillUpForm } from "./log-fill-up-view-model.ts";

/** A draft ends this long after it started, with its photos. */
export const FILL_UP_DRAFT_LIFETIME_MS = 3 * 60 * 60 * 1000;

export interface FillUpDraft {
  /** When the first photo was read (epoch ms). */
  startedAtMs: number;
  /** The whole form, tags and photo cache paths included, for its Vehicle. */
  form: FillUpForm;
}

/** When this draft ends unless it is sealed or discarded first (epoch ms). */
export function fillUpDraftExpiresAtMs(draft: FillUpDraft): number {
  return draft.startedAtMs + FILL_UP_DRAFT_LIFETIME_MS;
}

export function isFillUpDraftLive(draft: FillUpDraft, nowMs: number): boolean {
  return nowMs < fillUpDraftExpiresAtMs(draft);
}

/** The private-cache photos that go when the draft ends. */
export function fillUpDraftPhotos(draft: FillUpDraft): string[] {
  return Object.values(draft.form.photos).filter(
    (uri): uri is string => typeof uri === "string" && uri !== ""
  );
}

export function serializeFillUpDraft(draft: FillUpDraft): string {
  return JSON.stringify(draft);
}

/** A stored draft, or null for none (empty) or one that can't be read. */
export function parseFillUpDraft(raw: string | null): FillUpDraft | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<FillUpDraft> | null;
    if (
      !parsed ||
      typeof parsed.startedAtMs !== "number" ||
      typeof parsed.form !== "object" ||
      parsed.form === null
    ) {
      return null;
    }
    // A field the form gained since this draft was saved starts blank.
    const blank = newFillUpForm();
    const form = { ...blank, ...parsed.form };
    return {
      startedAtMs: parsed.startedAtMs,
      form: { ...form, inputs: { ...blank.inputs, ...form.inputs } },
    };
  } catch {
    return null;
  }
}
