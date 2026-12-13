/**
 * How a ready update reaches the phone: an over-the-air JS update (EAS Update)
 * or a new store build (Google Play In-App Updates).
 */
export type UpdateKind = "ota" | "store";

/**
 * Where the update lifecycle stands:
 * idle → checking → (upToDate | downloading → ready(kind) | error)
 */
export type UpdateStatus =
  | { phase: "idle" }
  | { phase: "checking" }
  | { phase: "upToDate" }
  | { phase: "downloading" }
  | { phase: "ready"; kind: UpdateKind }
  | { phase: "error" };

/**
 * Whether a new check may start: not while one is running, and not once an
 * update is ready (it only waits for a restart).
 */
export function canCheckForUpdate(status: UpdateStatus): boolean {
  return (
    status.phase !== "checking" &&
    status.phase !== "downloading" &&
    status.phase !== "ready"
  );
}

/**
 * The store's view of in-app updates. It hides every update mechanism behind
 * one check/apply pair, so the store runs the same lifecycle for each.
 */
export interface UpdaterPort {
  /**
   * Whether this platform gets in-app updates at all. False on web, which
   * updates on reload: Settings shows no update row there.
   */
  readonly supported: boolean;
  /** The version running on this phone, for display and bug reports. */
  currentVersion: () => string;
  /**
   * Looks for a newer version and, when there is one, downloads it quietly.
   * Calls `onDownloading` when a download starts. Resolves to the kind of the
   * update now ready to apply, or null when this phone is up to date. Rejects
   * when the check or the download fails.
   */
  check: (onDownloading: () => void) => Promise<UpdateKind | null>;
  /** Restarts into a ready update. */
  apply: (kind: UpdateKind) => Promise<void>;
}

/** One answer from a fake updater's check: up to date, ready, or a failure. */
export type FakeUpdateOutcome = UpdateKind | null | Error;

export interface FakeUpdater extends UpdaterPort {
  /** How many checks have run. */
  readonly checkCount: number;
  /** Every kind applied, in order. */
  readonly applied: UpdateKind[];
}

/**
 * In-memory updater for tests and previews. Each check answers with the next
 * of `outcomes` (the last one repeats); a kind downloads first, so the
 * lifecycle passes through `downloading`.
 */
export function createFakeUpdater(
  options: {
    outcomes?: FakeUpdateOutcome[];
    version?: string;
    supported?: boolean;
  } = {}
): FakeUpdater {
  const outcomes = options.outcomes ?? [null];
  const applied: UpdateKind[] = [];
  let checkCount = 0;
  return {
    supported: options.supported ?? true,
    currentVersion: () => options.version ?? "0.3.0",
    get checkCount() {
      return checkCount;
    },
    applied,
    async check(onDownloading) {
      const outcome = outcomes[Math.min(checkCount, outcomes.length - 1)] ?? null;
      checkCount += 1;
      if (outcome instanceof Error) throw outcome;
      if (outcome) onDownloading();
      return outcome;
    },
    async apply(kind) {
      applied.push(kind);
    },
  };
}
