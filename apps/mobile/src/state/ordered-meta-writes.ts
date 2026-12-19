import { useCallback, useRef } from "react";
import type { OctaneStorageAdapter } from "@/services/storage-shared";

/**
 * Device-only meta writes that land in the order they were asked for, so a
 * late save can't bring back a value that has since been cleared. A failed
 * write is let go: what each caller keeps this way costs little to lose.
 */
export function useOrderedMetaWrites(storage: OctaneStorageAdapter) {
  const writesRef = useRef<Promise<void>>(Promise.resolve());
  return useCallback(
    (key: string, value: string) => {
      const next = writesRef.current
        .then(() => storage.setMetaValue(key, value))
        .catch(() => {});
      writesRef.current = next;
      return next;
    },
    [storage]
  );
}
