-- Erase Point (ADR 0002): Erase Data reaches the cloud.
--
-- Adds one row per Sync Profile holding its Erase Point, the server-clock moment
-- its data was last erased, and the `erase_data` RPC that hard-deletes the
-- caller's cloud Vehicles and Fill-Ups and sets that Erase Point in one
-- transaction. Builds on `schema.sql` (migration `init_octane_schema`).
--
-- Not applied to the live project yet: the 0.3.0 release ticket applies it.
-- Safe to re-run: policies and the trigger are dropped and recreated.

create table if not exists public.erase_points (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Null until the first Erase Data.
  erase_point timestamptz
);

alter table public.erase_points enable row level security;

drop policy if exists "Authenticated users select own erase point"
  on public.erase_points;
create policy "Authenticated users select own erase point"
  on public.erase_points
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- `erase_data` runs as the caller (never a privileged role), so the caller can
-- write their own row. The trigger below stamps every write of the Erase Point
-- with the server's clock, so a client writing the row directly can't choose an
-- Erase Point; at most it moves its own forward without erasing, which affects
-- only its own data.
drop policy if exists "Authenticated users insert own erase point"
  on public.erase_points;
create policy "Authenticated users insert own erase point"
  on public.erase_points
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Authenticated users update own erase point"
  on public.erase_points;
create policy "Authenticated users update own erase point"
  on public.erase_points
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.stamp_erase_point()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.erase_point := now();
  return new;
end;
$$;

-- Only writes of the Erase Point itself: a column added later must not move it,
-- since a newer Erase Point erases data on the user's other phones.
drop trigger if exists erase_points_stamp_erase_point on public.erase_points;
create trigger erase_points_stamp_erase_point
  before insert or update of erase_point on public.erase_points
  for each row
  execute function public.stamp_erase_point();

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

  insert into public.erase_points (user_id)
  values (caller)
  on conflict (user_id) do update set erase_point = excluded.erase_point
  returning erase_point into new_erase_point;

  return new_erase_point;
end;
$$;

revoke execute on function public.erase_data() from public, anon;
grant execute on function public.erase_data() to authenticated;
