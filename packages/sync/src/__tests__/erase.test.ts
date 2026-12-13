import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { eraseCloudData, type EraseDataClient } from "../erase.ts";

function fakeClient(
  respond: () => Promise<{ data: unknown; error: unknown }>
): EraseDataClient & { calls: unknown[][] } {
  const calls: unknown[][] = [];
  return {
    calls,
    rpc: ((...args: unknown[]) => {
      calls.push(args);
      return respond();
    }) as never,
  };
}

describe("eraseCloudData", () => {
  it("calls the erase_data RPC with no arguments and returns the server's Erase Point", async () => {
    const client = fakeClient(async () => ({
      data: "2026-12-14T09:30:00.123456+00:00",
      error: null,
    }));

    const result = await eraseCloudData(client);

    assert.deepEqual(client.calls, [["erase_data"]]);
    assert.deepEqual(result, { erasePoint: "2026-12-14T09:30:00.123456+00:00" });
  });

  it("rejects with the server's error", async () => {
    const serverError = { message: "permission denied", code: "42501" };
    const client = fakeClient(async () => ({ data: null, error: serverError }));

    await assert.rejects(eraseCloudData(client), (err) => err === serverError);
  });

  it("rejects when the request never reaches the cloud", async () => {
    const client = fakeClient(async () => {
      throw new TypeError("Network request failed");
    });

    await assert.rejects(eraseCloudData(client), /Network request failed/);
  });

  it("rejects when the cloud returns no Erase Point", async () => {
    const client = fakeClient(async () => ({ data: null, error: null }));

    await assert.rejects(eraseCloudData(client), /didn't confirm the erase/);
  });
});
