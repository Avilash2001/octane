import { useCallback, useEffect, useRef, useState } from "react";
import { deleteScanPhotos, type ScanPort } from "@/services/scan-port";
import {
  FILL_UP_DRAFT_META_KEY,
  type OctaneStorageAdapter,
} from "@/services/storage-shared";
import { useOrderedMetaWrites } from "@/state/ordered-meta-writes";
import {
  fillUpDraftExpiresAtMs,
  fillUpDraftOutlives,
  isFillUpDraftLive,
  parseFillUpDraft,
  serializeFillUpDraft,
  type FillUpDraft,
} from "@/view-models/fill-up-draft";

/**
 * This phone's one Fill-Up Draft, kept in a device-only meta key (it never
 * syncs). Ending it, however it ends, deletes its photos. A failed write
 * costs the draft only if the app is killed before the next one.
 */
export function useFillUpDraftStore(storage: OctaneStorageAdapter, scanPort: ScanPort) {
  const [fillUpDraft, setFillUpDraft] = useState<FillUpDraft | null>(null);
  // Read synchronously, so ending right after a save sees the saved photos.
  const draftRef = useRef<FillUpDraft | null>(null);
  const writeMeta = useOrderedMetaWrites(storage);
  const write = useCallback(
    (value: string) => writeMeta(FILL_UP_DRAFT_META_KEY, value),
    [writeMeta]
  );

  const setDraft = useCallback((draft: FillUpDraft | null) => {
    draftRef.current = draft;
    setFillUpDraft(draft);
  }, []);

  /** Starts or updates the draft with the form as it stands. */
  const saveFillUpDraft = useCallback(
    async (draft: FillUpDraft) => {
      setDraft(draft);
      await write(serializeFillUpDraft(draft));
    },
    [setDraft, write]
  );

  /** Seal, Discard draft, expiry or its Vehicle gone: the draft and its photos go. */
  const endFillUpDraft = useCallback(async () => {
    const ending = draftRef.current;
    if (!ending) return;
    setDraft(null);
    deleteScanPhotos(scanPort, ending.form.photos);
    await write("");
  }, [scanPort, setDraft, write]);

  /** Ends the draft when its Vehicle is no longer among these (archived, or deleted elsewhere). */
  const endFillUpDraftWithout = useCallback(
    (liveVehicleIds: readonly string[]) => {
      const draft = draftRef.current;
      if (draft && !fillUpDraftOutlives(draft, liveVehicleIds)) void endFillUpDraft();
    },
    [endFillUpDraft]
  );

  /** Takes in the stored draft at launch; one that expired while the app was closed ends now. */
  const hydrateFillUpDraft = useCallback(
    (raw: string | null) => {
      const stored = parseFillUpDraft(raw);
      if (!stored) return;
      draftRef.current = stored;
      if (isFillUpDraftLive(stored, Date.now())) setFillUpDraft(stored);
      else void endFillUpDraft();
    },
    [endFillUpDraft]
  );

  /**
   * Erase Data (and Account Deletion with Erase Data) removed the stored draft
   * with the rest of Scan's device-only state: its photos go too.
   */
  const forgetFillUpDraftAfterErase = useCallback(() => {
    const erased = draftRef.current;
    setDraft(null);
    if (erased) deleteScanPhotos(scanPort, erased.form.photos);
  }, [scanPort, setDraft]);

  // A draft ends three hours after it started, even with the sheet open.
  useEffect(() => {
    if (!fillUpDraft) return;
    const timer = setTimeout(
      () => void endFillUpDraft(),
      Math.max(0, fillUpDraftExpiresAtMs(fillUpDraft) - Date.now())
    );
    return () => clearTimeout(timer);
  }, [fillUpDraft, endFillUpDraft]);

  return {
    fillUpDraft,
    saveFillUpDraft,
    endFillUpDraft,
    endFillUpDraftWithout,
    hydrateFillUpDraft,
    forgetFillUpDraftAfterErase,
  };
}
