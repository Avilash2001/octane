/**
 * The Fill-Up Draft: a Log Fill-Up form kept on this phone across the
 * fuelling, so a Dashboard Photo taken on arrival survives until the Pump
 * Photo (spec #47). Pure, so it runs under `node --test`.
 */
import {
  fillUpFormReducer,
  newFillUpForm,
  type FillUpForm,
  type FillUpFormAction,
} from "./log-fill-up-view-model.ts";

/** A draft ends this long after it started, with its photos. */
export const FILL_UP_DRAFT_LIFETIME_MS = 3 * 60 * 60 * 1000;

/**
 * One per phone. It is for the Vehicle in its form (`form.vehicleId`): the
 * one it was started on, or the one the rider (or a Dashboard Photo's
 * odometer) switched it to since, which keeps the one draft and ties it to
 * the new Vehicle. It ends with that Vehicle.
 */
export interface FillUpDraft {
  /** When the first photo was taken (epoch ms). */
  startedAtMs: number;
  /** The whole form, tags and photo cache paths included, for its Vehicle. */
  form: FillUpForm;
}

/**
 * The draft the first Scan photo starts: the form as that photo leaves it,
 * for the Vehicle it was read for. It runs from when the photo was taken
 * (a gallery photo's taken-at time, never later than now), so a photo older
 * than a draft lives starts none and simply fills the form.
 */
export function startFillUpDraft(
  form: FillUpForm,
  scanRead: Extract<FillUpFormAction, { type: "scanRead" }>,
  { nowMs, takenAtMs }: { nowMs: number; takenAtMs: number | null }
): FillUpDraft | null {
  const startedAtMs = Math.min(nowMs, takenAtMs ?? nowMs);
  if (nowMs - startedAtMs >= FILL_UP_DRAFT_LIFETIME_MS) return null;
  return { startedAtMs, form: fillUpFormReducer(form, scanRead) };
}

/**
 * The draft with the form as it now stands. A Vehicle switch inside it keeps
 * the one draft, tied to the Vehicle the form is now on.
 */
export function fillUpDraftAfter(draft: FillUpDraft, form: FillUpForm): FillUpDraft {
  return { startedAtMs: draft.startedAtMs, form };
}

/** Whether the draft's Vehicle is still in the Garage; it ends with its Vehicle. */
export function fillUpDraftOutlives(
  draft: FillUpDraft,
  liveVehicleIds: readonly string[]
): boolean {
  return draft.form.vehicleId === null || liveVehicleIds.includes(draft.form.vehicleId);
}

/** When this draft ends unless it is sealed or discarded first (epoch ms). */
export function fillUpDraftExpiresAtMs(draft: FillUpDraft): number {
  return draft.startedAtMs + FILL_UP_DRAFT_LIFETIME_MS;
}

export function isFillUpDraftLive(draft: FillUpDraft, nowMs: number): boolean {
  return nowMs < fillUpDraftExpiresAtMs(draft);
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
