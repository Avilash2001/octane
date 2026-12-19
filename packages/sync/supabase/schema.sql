-- Octane Supabase Cloud Sync Schema
-- Applied to project vytirfithszetpbdkuhx (ap-south-1)

create table if not exists public.vehicles (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  make_model text,
  year integer,
  license_plate text,
  distance_unit text not null check (distance_unit in ('km', 'mi')),
  volume_unit text not null check (volume_unit in ('L', 'gal')),
  currency text not null default 'INR',
  default_fuel_variant text not null,
  tank_capacity numeric,
  -- Added by migrations/20261219000000_fuel_estimate_fields.sql.
  gauge_type text check (gauge_type in ('bars', 'needle')),
  gauge_bar_count smallint check (gauge_bar_count > 0),
  accent_color text not null default '#F59E0B',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists vehicles_user_updated_idx
  on public.vehicles (user_id, updated_at desc);

alter table public.vehicles enable row level security;

create policy "Authenticated users select own vehicles"
  on public.vehicles
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Authenticated users insert own vehicles"
  on public.vehicles
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Authenticated users update own vehicles"
  on public.vehicles
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Authenticated users delete own vehicles"
  on public.vehicles
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.fill_ups (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  fuel_amount numeric not null check (fuel_amount > 0),
  total_cost numeric not null check (total_cost >= 0),
  odometer numeric not null check (odometer >= 0),
  fuel_variant text not null,
  logged_at timestamptz not null,
  station_name text,
  location_label text,
  country_code text,
  latitude double precision,
  longitude double precision,
  local_benchmark_price numeric,
  notes text,
  -- Added by migrations/20261219000000_fuel_estimate_fields.sql.
  full_fill text check (full_fill in ('full', 'partial')),
  gauge_reading text check (gauge_reading = 'reserve' or gauge_reading ~ '^[0-9]+$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists fill_ups_user_updated_idx
  on public.fill_ups (user_id, updated_at desc);

create index if not exists fill_ups_vehicle_odometer_idx
  on public.fill_ups (vehicle_id, odometer asc);

alter table public.fill_ups enable row level security;

create policy "Authenticated users select own fill_ups"
  on public.fill_ups
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Authenticated users insert own fill_ups"
  on public.fill_ups
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Authenticated users update own fill_ups"
  on public.fill_ups
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Authenticated users delete own fill_ups"
  on public.fill_ups
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
