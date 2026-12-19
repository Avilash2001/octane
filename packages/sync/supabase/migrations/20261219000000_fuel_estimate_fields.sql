-- Fuel-level estimation facts (spec #32, ADR 0004): what a Fill-Up and a
-- Vehicle record so the engine can infer Fuel Economy.
--
-- Adds nullable columns only, with no backfill: null means unknown (Full
-- Fill), none (Gauge Reading) or not set (gauge). Tank Capacity already
-- exists. Sync upserts only the columns it maps, so a phone on an older app
-- version leaves these out and Postgres keeps their values (ADR 0001's
-- last-write-wins is unchanged). Builds on `schema.sql`.
--
-- Not applied to the live project yet: the release ticket applies it. Apply it
-- before shipping an app version that maps these columns: that app sends them
-- on every push, which fails while the columns are missing.
-- Safe to re-run: each column is added only if missing.

-- Whether the fill left the tank full.
alter table public.fill_ups
  add column if not exists full_fill text
    check (full_fill in ('full', 'partial'));

-- The Gauge Reading just before fuelling: the marks showing as digits, or 'reserve'.
alter table public.fill_ups
  add column if not exists gauge_reading text
    check (gauge_reading = 'reserve' or gauge_reading ~ '^[0-9]+$');

-- A bar gauge counts its bars; a needle gauge is read in eighths.
alter table public.vehicles
  add column if not exists gauge_type text
    check (gauge_type in ('bars', 'needle'));

-- How many bars a 'bars' gauge has.
alter table public.vehicles
  add column if not exists gauge_bar_count smallint
    check (gauge_bar_count > 0);
