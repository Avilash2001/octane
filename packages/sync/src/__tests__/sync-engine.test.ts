import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Vehicle } from "@octane/core";
import { mergeLastWriteWins } from "../sync-engine.ts";

describe("Octane sync engine LWW merge", () => {
  const baseVehicle: Vehicle = {
    id: "v1",
    name: "GTI",
    distanceUnit: "km",
    volumeUnit: "L",
    currency: "INR",
    defaultFuelVariant: "petrol_xp95",
    accentColor: "#F59E0B",
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-01T10:00:00.000Z",
  };

  it("pushes local-only items and pulls remote-only items", () => {
    const localOnly: Vehicle = { ...baseVehicle, id: "local-1" };
    const remoteOnly: Vehicle = { ...baseVehicle, id: "remote-1" };

    const result = mergeLastWriteWins([localOnly], [remoteOnly]);
    assert.equal(result.toPush.length, 1);
    assert.equal(result.toPush[0]?.id, "local-1");
    assert.equal(result.toSaveLocally.length, 1);
    assert.equal(result.toSaveLocally[0]?.id, "remote-1");
  });

  it("picks newer updatedAt on conflict", () => {
    const olderLocal: Vehicle = {
      ...baseVehicle,
      name: "Old Name",
      updatedAt: "2026-11-02T10:00:00.000Z",
    };
    const newerRemote: Vehicle = {
      ...baseVehicle,
      name: "New Name",
      updatedAt: "2026-11-03T10:00:00.000Z",
    };

    const result = mergeLastWriteWins([olderLocal], [newerRemote]);
    assert.equal(result.toSaveLocally.length, 1);
    assert.equal(result.toSaveLocally[0]?.name, "New Name");
    assert.equal(result.toPush.length, 0);
  });
});
