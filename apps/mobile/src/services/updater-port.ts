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

/**
 * The user said no to the store's own update prompt (Play's "Update available"
 * dialog). Not a failure and not "up to date": there is nothing to report, and
 * the next check offers the update again.
 */
export class UpdateDeclinedError extends Error {
  constructor() {
    super("The user declined the update");
    this.name = "UpdateDeclinedError";
  }
}

/** One way an update reaches the phone: EAS Update, or Google Play. */
export interface UpdateSource {
  readonly kind: UpdateKind;
  /**
   * Looks for an update of this kind and downloads it, calling `onDownloading`
   * when the download starts. Resolves true once one is ready to apply.
   * Rejects with `UpdateDeclinedError` when the user turns it down.
   */
  check: (onDownloading: () => void) => Promise<boolean>;
  /** Restarts into the ready update. */
  apply: () => Promise<void>;
}

/**
 * The real updater: asks each source in order and takes the first ready
 * update, so a compatible OTA update (listed first) wins and Play is only
 * asked when there is none. A source that fails doesn't stop the next one;
 * the check fails only when no source could answer, so a sideloaded build that
 * Play refuses still hears "up to date" from OTA.
 */
export function createUpdater(options: {
  currentVersion: () => string;
  sources: readonly UpdateSource[];
}): UpdaterPort {
  const { sources } = options;
  return {
    supported: true,
    currentVersion: options.currentVersion,
    async check(onDownloading) {
      let failure: unknown = null;
      let answered = sources.length === 0;
      for (const source of sources) {
        try {
          if (await source.check(onDownloading)) return source.kind;
          answered = true;
        } catch (err) {
          if (err instanceof UpdateDeclinedError) throw err;
          failure ??= err;
        }
      }
      if (!answered) throw failure;
      return null;
    },
    async apply(kind) {
      await sources.find((source) => source.kind === kind)?.apply();
    },
  };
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
