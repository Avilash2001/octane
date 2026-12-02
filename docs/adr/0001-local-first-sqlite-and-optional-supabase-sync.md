# ADR 0001: Local-First SQLite Storage with Optional Supabase Sync

- **Status:** Accepted
- **Date:** 2026-12-02

## Context

Octane must work immediately for every user with zero signup or sign-in friction, including offline at gas stations, while allowing users who want multi-phone backup to opt in to cloud sync.

## Decision

1. **SQLite (`expo-sqlite`)** is the primary local source of truth on mobile devices (with a clean `AsyncStorage` / `localStorage` fallback adapter for Expo Web).
2. Every `Vehicle` and `FillUp` record carries a client-generated UUID (`id`), `updatedAt` ISO timestamp, and soft-delete tombstone (`deletedAt`) for conflict-free last-write-wins sync.
3. **Supabase** (`@octane/sync`) is strictly optional: when unauthenticated, all analytics, multi-vehicle tracking, and location fuel price insights run 100% locally. When signed in, pending dirty records push and pull incrementally against Postgres with Row-Level Security (`user_id = auth.uid()`).

## Consequences

- Zero auth gate on launch or core workflows.
- Deterministic analytics engine in `@octane/core` works identically on local and synced records.
- Users can start offline for months and later link an account to upload their existing history seamlessly.
