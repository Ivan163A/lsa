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

revoke all on public.lsa_days from public, anon, authenticated;
grant select, insert, update, delete on public.lsa_days to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='lsa_days') then
    alter publication supabase_realtime add table public.lsa_days;
  end if;
end $$;
