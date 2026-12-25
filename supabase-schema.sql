-- Supabase schema for Ivan163A/lsa (idempotent, hardened)
-- Aligned with live DB schema: lsa_months, lsa_settings (with per-field timestamps), and lsa_days.
-- Allows month = '_prefs' in lsa_months for syncing VL and childcare preferences.
-- Uses (select auth.uid()) = user_id in RLS policies to avoid per-row re-evaluation (auth_rls_initplan).
-- Restricts table grants to authenticated (SELECT/INSERT/UPDATE/DELETE only) and revokes anon/public access.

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

drop policy if exists "lsa_months_select_own" on public.lsa_months;
drop policy if exists "lsa_months_insert_own" on public.lsa_months;
drop policy if exists "lsa_months_update_own" on public.lsa_months;
drop policy if exists "lsa_months_delete_own" on public.lsa_months;

create policy "lsa_months_select_own" on public.lsa_months for select using ((select auth.uid()) = user_id);
create policy "lsa_months_insert_own" on public.lsa_months for insert with check ((select auth.uid()) = user_id);
create policy "lsa_months_update_own" on public.lsa_months for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "lsa_months_delete_own" on public.lsa_months for delete using ((select auth.uid()) = user_id);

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

drop policy if exists "lsa_settings_select_own" on public.lsa_settings;
drop policy if exists "lsa_settings_insert_own" on public.lsa_settings;
drop policy if exists "lsa_settings_update_own" on public.lsa_settings;
drop policy if exists "lsa_settings_delete_own" on public.lsa_settings;

create policy "lsa_settings_select_own" on public.lsa_settings for select using ((select auth.uid()) = user_id);
create policy "lsa_settings_insert_own" on public.lsa_settings for insert with check ((select auth.uid()) = user_id);
create policy "lsa_settings_update_own" on public.lsa_settings for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "lsa_settings_delete_own" on public.lsa_settings for delete using ((select auth.uid()) = user_id);

create table if not exists public.lsa_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  date text not null,
  row jsonb not null,
  u bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

alter table public.lsa_days enable row level security;

drop policy if exists "own days select" on public.lsa_days;
drop policy if exists "own days insert" on public.lsa_days;
drop policy if exists "own days update" on public.lsa_days;
drop policy if exists "own days delete" on public.lsa_days;

create policy "own days select" on public.lsa_days for select using ((select auth.uid()) = user_id);
create policy "own days insert" on public.lsa_days for insert with check ((select auth.uid()) = user_id);
create policy "own days update" on public.lsa_days for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own days delete" on public.lsa_days for delete using ((select auth.uid()) = user_id);

-- Least-privilege grants: revoke public/anon completely, prevent TRUNCATE/TRIGGER/REFERENCES
revoke all on public.lsa_months, public.lsa_settings, public.lsa_days from public, anon, authenticated;
grant select, insert, update, delete on public.lsa_months, public.lsa_settings, public.lsa_days to authenticated;

-- Prevent API execution of internal event-trigger helper function if present
do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke all on function public.rls_auto_enable() from public, anon, authenticated;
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
