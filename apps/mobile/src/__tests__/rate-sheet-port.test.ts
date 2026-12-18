/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createFetchRateSheetPort,
  RATE_SHEET_URL,
} from "../services/rate-sheet-port.ts";

type Init = { signal: AbortSignal; credentials: "omit"; cache: "no-store" };

function recordingFetch(answer: (init: Init) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>) {
  const calls: { url: string; init: Init }[] = [];
  return {
    calls,
    fetch: (url: string, init: Init) => {
      calls.push({ url, init });
      return answer(init);
    },
  };
}

describe("fetch Rate Sheet port", () => {
  it("GETs the Pages copy of the Rate Sheet with no user data and returns its JSON", async () => {
    const sheet = { schemaVersion: 1 };
    const { calls, fetch } = recordingFetch(async () => ({
      ok: true,
      status: 200,
      json: async () => sheet,
    }));

    const result = await createFetchRateSheetPort({ fetch }).download();

    assert.deepEqual(result, sheet);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.url, RATE_SHEET_URL);
    assert.equal(RATE_SHEET_URL, "https://avilash2001.github.io/octane/rate-sheet-v1.json");
    // A bare request: no query string, no headers, no body, no cookies.
    assert.deepEqual(Object.keys(calls[0]!.init).sort(), ["cache", "credentials", "signal"]);
    assert.equal(calls[0]!.init.credentials, "omit");
  });

  it("rejects on an HTTP error", async () => {
    const { fetch } = recordingFetch(async () => ({
      ok: false,
      status: 404,
      json: async () => ({}),
    }));
    await assert.rejects(createFetchRateSheetPort({ fetch }).download(), /404/);
  });

  it("gives up and aborts the request when it takes longer than the timeout", async () => {
    let aborted = false;
    const { fetch } = recordingFetch(
      (init) =>
        new Promise((_, reject) => {
          init.signal.addEventListener("abort", () => {
            aborted = true;
            reject(new Error("aborted"));
          });
        })
    );
    const started = Date.now();

    await assert.rejects(
      createFetchRateSheetPort({ fetch, timeoutMs: 50 }).download(),
      /timed out/
    );

    assert.ok(Date.now() - started < 1_000);
    assert.equal(aborted, true);
  });

  it("times out a body that never finishes reading", async () => {
    const { fetch } = recordingFetch(async () => ({
      ok: true,
      status: 200,
      json: () => new Promise<unknown>(() => {}),
    }));
    await assert.rejects(
      createFetchRateSheetPort({ fetch, timeoutMs: 50 }).download(),
      /timed out/
    );
  });

  it("defaults to a 5 second timeout", async () => {
    const { RATE_SHEET_TIMEOUT_MS } = await import("../services/rate-sheet-port.ts");
    assert.equal(RATE_SHEET_TIMEOUT_MS, 5_000);
  });
});
