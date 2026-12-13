-- Erase Point (ADR 0002): Erase Data reaches the cloud.
--
-- Adds one row per Sync Profile holding its Erase Point, the server-clock moment
-- its data was last erased, and the `erase_data` RPC that hard-deletes the
-- caller's cloud Vehicles and Fill-Ups and sets that Erase Point in one
-- transaction. Builds on `schema.sql` (migration `init_octane_schema`).
--
-- Not applied to the live project yet: the 0.3.0 release ticket applies it.

create table if not exists public.sync_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Null until the first Erase Data.
  erase_point timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.sync_profiles enable row level security;

create policy "Authenticated users select own sync profile"
  on public.sync_profiles
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- `erase_data` runs as the caller, so the caller needs to write their own row.
-- The trigger below stamps every write with the server's clock, so a client
-- writing the row directly still can't choose an Erase Point.
create policy "Authenticated users insert own sync profile"
  on public.sync_profiles
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Authenticated users update own sync profile"
  on public.sync_profiles
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.stamp_sync_profile_erase_point()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.erase_point := now();
  new.updated_at := now();
  return new;
end;
$$;

create trigger sync_profiles_stamp_erase_point
  before insert or update on public.sync_profiles
  for each row
  execute function public.stamp_sync_profile_erase_point();

-- Erase Data, cloud side: hard-deletes the caller's Fill-Ups and Vehicles and
-- sets their Erase Point to the server's now(), all or nothing. Runs as the
-- caller (security invoker), so RLS scopes every statement to auth.uid(); it
-- takes no arguments, so the client never supplies a user or a timestamp.
-- Returns the new Erase Point.
create or replace function public.erase_data()
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  new_erase_point timestamptz;
begin
  if caller is null then
    raise exception 'Sign in to erase cloud data.' using errcode = '28000';
  end if;

  delete from public.fill_ups where user_id = caller;
  delete from public.vehicles where user_id = caller;

  insert into public.sync_profiles (user_id)
  values (caller)
  on conflict (user_id) do update set erase_point = excluded.erase_point
  returning erase_point into new_erase_point;

  return new_erase_point;
end;
$$;

revoke execute on function public.erase_data() from public, anon;
grant execute on function public.erase_data() to authenticated;
