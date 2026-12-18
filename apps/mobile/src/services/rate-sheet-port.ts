/**
 * Where the published Rate Sheet lives: the GitHub Pages copy a daily
 * workflow keeps current (ADR 0003). A breaking format change ships under a
 * new file name, so this build keeps reading v1.
 */
export const RATE_SHEET_URL = "https://avilash2001.github.io/octane/rate-sheet-v1.json";

/** A download that takes longer than this gives up: the app never waits on it. */
export const RATE_SHEET_TIMEOUT_MS = 5_000;

/**
 * The store's view of the published Rate Sheet. The store checks what comes
 * back before using it, so the port only fetches.
 */
export interface RateSheetPort {
  /**
   * Downloads the published Rate Sheet and resolves to its parsed, still
   * untrusted JSON. Rejects when it can't be fetched or parsed in time.
   */
  download: () => Promise<unknown>;
}

/** The slice of `fetch` the port uses. */
export type FetchLike = (
  url: string,
  init: { signal: AbortSignal; credentials: "omit"; cache: "no-store" }
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

/**
 * A Rate Sheet port over plain `fetch`. The request is a bare GET of a public
 * file: no headers, no cookies, no city, location or Sync Profile.
 */
export function createFetchRateSheetPort(options: {
  fetch: FetchLike;
  timeoutMs?: number;
}): RateSheetPort {
  const timeoutMs = options.timeoutMs ?? RATE_SHEET_TIMEOUT_MS;
  return {
    async download() {
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timedOut = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error(`Rate Sheet download timed out after ${timeoutMs} ms`));
        }, timeoutMs);
      });
      const fetched = (async () => {
        const response = await options.fetch(RATE_SHEET_URL, {
          signal: controller.signal,
          credentials: "omit",
          cache: "no-store",
        });
        if (!response.ok) {
          throw new Error(`Rate Sheet download failed with HTTP ${response.status}`);
        }
        return response.json();
      })();
      // The timeout covers reading the body too, whatever fetch does with the signal.
      fetched.catch(() => {});
      try {
        return await Promise.race([fetched, timedOut]);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/** The device's Rate Sheet port: the global `fetch`, read at call time. */
export const deviceRateSheetPort: RateSheetPort = createFetchRateSheetPort({
  fetch: (url, init) => globalThis.fetch(url, init),
});
