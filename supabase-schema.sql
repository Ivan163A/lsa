-- Supabase schema for Ivan163A/lsa (idempotent)
-- Aligned with live DB schema: lsa_months, lsa_settings (with per-field timestamps), and lsa_days.
-- Allows month = '_prefs' in lsa_months for syncing VL and childcare preferences.

create table if not exists public.lsa_months (
  user_id uuid not null references auth.users(id) on delete cascade,
  month text not null,
  rows jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, month)
);

-- Allow YYYY-MM months and the special '_prefs' row for VL / childcare preference sync
alter table public.lsa_months drop constraint if exists lsa_months_month_check;
alter table public.lsa_months
  add constraint lsa_months_month_check
  check (month ~ '^\d{4}-\d{2}$' or month = '_prefs');

alter table public.lsa_months enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lsa_months' and policyname = 'lsa_months_select_own') then
    create policy "lsa_months_select_own" on public.lsa_months for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lsa_months' and policyname = 'lsa_months_insert_own') then
    create policy "lsa_months_insert_own" on public.lsa_months for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lsa_months' and policyname = 'lsa_months_update_own') then
    create policy "lsa_months_update_own" on public.lsa_months for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lsa_months' and policyname = 'lsa_months_delete_own') then
    create policy "lsa_months_delete_own" on public.lsa_months for delete using (auth.uid() = user_id);
  end if;
end $$;

create table if not exists public.lsa_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  dead_hours numeric not null default 0 check (dead_hours >= 0),
  total_salary numeric not null default 0 check (total_salary >= 0),
  dead_u bigint not null default 0,
  salary_u bigint not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.lsa_settings add column if not exists dead_u bigint not null default 0;
alter table public.lsa_settings add column if not exists salary_u bigint not null default 0;

alter table public.lsa_settings enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lsa_settings' and policyname = 'lsa_settings_select_own') then
    create policy "lsa_settings_select_own" on public.lsa_settings for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lsa_settings' and policyname = 'lsa_settings_insert_own') then
    create policy "lsa_settings_insert_own" on public.lsa_settings for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lsa_settings' and policyname = 'lsa_settings_update_own') then
    create policy "lsa_settings_update_own" on public.lsa_settings for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lsa_settings' and policyname = 'lsa_settings_delete_own') then
    create policy "lsa_settings_delete_own" on public.lsa_settings for delete using (auth.uid() = user_id);
  end if;
end $$;

create table if not exists public.lsa_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  date text not null,
  row jsonb not null,
  u bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

alter table public.lsa_days enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lsa_days' and policyname = 'own days select') then
    create policy "own days select" on public.lsa_days for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lsa_days' and policyname = 'own days insert') then
    create policy "own days insert" on public.lsa_days for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lsa_days' and policyname = 'own days update') then
    create policy "own days update" on public.lsa_days for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lsa_days' and policyname = 'own days delete') then
    create policy "own days delete" on public.lsa_days for delete using (auth.uid() = user_id);
  end if;
end $$;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'lsa_months') then
    alter publication supabase_realtime add table public.lsa_months;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'lsa_settings') then
    alter publication supabase_realtime add table public.lsa_settings;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'lsa_days') then
    alter publication supabase_realtime add table public.lsa_days;
  end if;
end $$;
