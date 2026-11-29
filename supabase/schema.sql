create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  display_name text, city text, lat double precision, lon double precision,
  commute_mode text, lifestyle text[] default '{}', sensitivities text[] default '{}',
  updated_at timestamptz default now()
);
create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  label text not null,
  age_group text not null check (age_group in ('infant','child','adult','senior')),
  sensitivities text[] default '{}'
);
create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  aqi_us int, pm25 real, payload jsonb not null, created_at timestamptz default now()
);
create table public.tracker_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  log_date date not null default current_date,
  action_key text not null, action_label text not null, category text,
  est_pm25_avoided real default 0, est_co2_kg_saved real default 0,
  rec_id uuid references public.recommendations on delete set null,
  unique (user_id, log_date, action_key)
);
do $$ declare t text; begin
  foreach t in array array['profiles','household_members','recommendations','tracker_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;