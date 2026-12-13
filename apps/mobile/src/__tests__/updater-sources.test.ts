/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createUpdater,
  UpdateDeclinedError,
  type UpdateKind,
  type UpdateSource,
} from "../services/updater-port.ts";

type FakeAnswer = boolean | Error;

/** A source that answers each check with `answer`, and records what ran. */
function fakeSource(kind: UpdateKind, answer: FakeAnswer) {
  const log = { checks: 0, downloads: 0, applies: 0 };
  const source: UpdateSource = {
    kind,
    async check(onDownloading) {
      log.checks += 1;
      if (answer instanceof Error) throw answer;
      if (answer) {
        log.downloads += 1;
        onDownloading();
      }
      return answer;
    },
    async apply() {
      log.applies += 1;
    },
  };
  return { source, log };
}

function updaterOf(...sources: UpdateSource[]) {
  return createUpdater({ currentVersion: () => "0.3.0", sources });
}

async function check(updater: ReturnType<typeof updaterOf>) {
  let downloading = 0;
  const kind = await updater.check(() => {
    downloading += 1;
  });
  return { kind, downloading };
}

describe("the device updater's order: OTA first, then Play", () => {
  it("takes a compatible OTA update without asking Play", async () => {
    const ota = fakeSource("ota", true);
    const play = fakeSource("store", true);

    const result = await check(updaterOf(ota.source, play.source));

    assert.deepEqual(result, { kind: "ota", downloading: 1 });
    assert.equal(play.log.checks, 0);
  });

  it("asks Play when there is no OTA update", async () => {
    const ota = fakeSource("ota", false);
    const play = fakeSource("store", true);

    const result = await check(updaterOf(ota.source, play.source));

    assert.deepEqual(result, { kind: "store", downloading: 1 });
    assert.equal(ota.log.checks, 1);
  });

  it("is up to date when neither has an update", async () => {
    const result = await check(
      updaterOf(fakeSource("ota", false).source, fakeSource("store", false).source)
    );

    assert.deepEqual(result, { kind: null, downloading: 0 });
  });

  it("still asks Play when the OTA check fails", async () => {
    const play = fakeSource("store", true);

    const result = await check(
      updaterOf(fakeSource("ota", new Error("EAS down")).source, play.source)
    );

    assert.equal(result.kind, "store");
  });

  it("counts as up to date when one source answered and the other failed", async () => {
    // A sideloaded build: OTA answers, Play refuses because Play didn't install it.
    const result = await check(
      updaterOf(
        fakeSource("ota", false).source,
        fakeSource("store", new Error("not owned")).source
      )
    );

    assert.equal(result.kind, null);
  });

  it("fails when no source could answer (offline)", async () => {
    const offline = new Error("offline");

    await assert.rejects(
      check(
        updaterOf(
          fakeSource("ota", offline).source,
          fakeSource("store", new Error("offline too")).source
        )
      ),
      offline
    );
  });

  it("passes on a declined Play prompt, even when OTA answered", async () => {
    await assert.rejects(
      check(
        updaterOf(
          fakeSource("ota", false).source,
          fakeSource("store", new UpdateDeclinedError()).source
        )
      ),
      UpdateDeclinedError
    );
  });

  it("is up to date with no sources at all", async () => {
    assert.equal((await check(updaterOf())).kind, null);
  });

  it("applies an update through the source that found it", async () => {
    const ota = fakeSource("ota", false);
    const play = fakeSource("store", true);
    const updater = updaterOf(ota.source, play.source);

    await updater.apply("store");

    assert.equal(play.log.applies, 1);
    assert.equal(ota.log.applies, 0);
  });

  it("is supported, and reports the version it was given", () => {
    const updater = updaterOf();

    assert.equal(updater.supported, true);
    assert.equal(updater.currentVersion(), "0.3.0");
  });
});
