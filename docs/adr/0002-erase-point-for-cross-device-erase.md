# ADR 0002: An Erase Point stops erased data coming back from other devices

- **Status:** Accepted
- **Date:** 2026-12-14

Sync merges by last-write-wins and pushes any record the cloud lacks (ADR 0001), so after one phone erases a Sync Profile's cloud data, any other signed-in phone would upload the erased Vehicles and Fill-Ups again on its next Sync Now. **Erase Data** therefore hard-deletes the cloud rows and records an **Erase Point**, a timestamp stamped by the server's own clock. When a device syncs and finds an Erase Point newer than the last one it handled, it keeps only the records it changed since its own last successful sync and discards the rest. Both of those timestamps come from that device's clock, so clock skew between phones can't make erased records survive. The device then tells the user that their data was erased from another device. Erase Data is all-or-nothing and cloud-first: if the cloud can't be reached, nothing is erased locally.

## Consequences

- **Deleted records never survive an Erase Point.** A record the device deleted since its last sync counts as changed, but nothing about it is worth keeping, and pushing it would put an erased row's contents back in Postgres. It goes with the rest.
- **A Vehicle survives when a surviving Fill-Up belongs to it**, even if the Vehicle itself is unchanged or deleted, because the cloud keeps no Fill-Up without its Vehicle.
- **"Last sync" and "handled Erase Point" belong to one Sync Profile.** A device that signs in to another Sync Profile has never synced with that one, so it keeps everything. Switching back later still uses the first profile's own history.
- **Known limitation:** "changed since the last sync" is read from each record's `updatedAt`, and a record pulled from another phone keeps that phone's time. If that phone's clock runs fast, the pulled record looks changed here, survives the erase and is pushed back. A device-clock marker set only by this device's own edits would close the gap; it needs a storage schema change and is tracked as a follow-up.

## Considered Options

- **Hard delete only:** simplest, but erased data comes back from any other synced phone.
- **Tombstone every record:** fits the existing soft-delete sync, but leaves full row contents in Postgres, which breaks the promise on the deletion page that nothing is kept.
- **Compare record `updatedAt` against the Erase Point:** this mixes the server's clock with the device's clock, and a phone whose clock runs fast would keep and re-upload erased records.
