-- Hanzi Road initial schema, RLS policies, Realtime publication, and Storage bucket.
-- Idempotent: safe to run multiple times.

-- 1. Tables

create table if not exists public.players (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 24 and char_length(btrim(name)) >= 1),
  current_node_id text,
  created_at timestamptz not null default now()
);

create table if not exists public.level_progress (
  player_id uuid not null references public.players(id) on delete cascade,
  level_id text not null,
  stars smallint not null check (stars between 1 and 3),
  completed_at timestamptz not null default now(),
  primary key (player_id, level_id)
);

create table if not exists public.boss_results (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.players(id) on delete cascade,
  boss_id text not null,
  score integer not null check (score between 0 and 1000000),
  won boolean not null,
  created_at timestamptz not null default now()
);

-- Preserve higher star count and original completed_at on level replays.
create or replace function public.preserve_best_level_progress()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.stars < old.stars then
    new.stars := old.stars;
  end if;
  new.completed_at := old.completed_at;
  return new;
end;
$$;

drop trigger if exists trg_preserve_best_level_progress on public.level_progress;
create trigger trg_preserve_best_level_progress
  before update on public.level_progress
  for each row
  execute function public.preserve_best_level_progress();

-- 2. Indexes

create index if not exists boss_results_leaderboard_idx
  on public.boss_results (boss_id, score desc, created_at asc);

create index if not exists boss_results_boss_player_score_idx
  on public.boss_results (boss_id, player_id, score desc, created_at asc);

create index if not exists boss_results_player_won_idx
  on public.boss_results (player_id, boss_id)
  where won;

-- 3. Leaderboard view (best score per player per boss, readable by authenticated users)

create or replace view public.boss_leaderboard
with (security_invoker = true) as
select distinct on (br.boss_id, br.player_id)
  br.boss_id,
  br.player_id,
  p.name,
  br.score,
  br.won,
  br.created_at
from public.boss_results br
join public.players p on p.id = br.player_id
order by br.boss_id, br.player_id, br.score desc, br.created_at asc;

revoke all on public.boss_leaderboard from public, anon;
grant select on public.boss_leaderboard to authenticated;

-- 4. Row-Level Security

alter table public.players enable row level security;
alter table public.level_progress enable row level security;
alter table public.boss_results enable row level security;

-- players: authenticated users can read names for leaderboards; only own row can be inserted/updated.
drop policy if exists "players_select_authenticated" on public.players;
create policy "players_select_authenticated"
  on public.players
  for select
  to authenticated
  using (true);

drop policy if exists "players_insert_own" on public.players;
create policy "players_insert_own"
  on public.players
  for insert
  to authenticated
  with check (id = (select auth.uid()));

drop policy if exists "players_update_own" on public.players;
create policy "players_update_own"
  on public.players
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- level_progress: strictly own rows only.
drop policy if exists "level_progress_select_own" on public.level_progress;
create policy "level_progress_select_own"
  on public.level_progress
  for select
  to authenticated
  using (player_id = (select auth.uid()));

drop policy if exists "level_progress_insert_own" on public.level_progress;
create policy "level_progress_insert_own"
  on public.level_progress
  for insert
  to authenticated
  with check (player_id = (select auth.uid()));

drop policy if exists "level_progress_update_own" on public.level_progress;
create policy "level_progress_update_own"
  on public.level_progress
  for update
  to authenticated
  using (player_id = (select auth.uid()))
  with check (player_id = (select auth.uid()));

-- boss_results: readable by any authenticated user (leaderboards + Realtime); append-only for own rows.
drop policy if exists "boss_results_select_authenticated" on public.boss_results;
create policy "boss_results_select_authenticated"
  on public.boss_results
  for select
  to authenticated
  using (true);

drop policy if exists "boss_results_insert_own" on public.boss_results;
create policy "boss_results_insert_own"
  on public.boss_results
  for insert
  to authenticated
  with check (player_id = (select auth.uid()));

-- 5. Realtime publication (guarded for idempotency)

do $$
begin
  if exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) and not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'boss_results'
  ) then
    alter publication supabase_realtime add table public.boss_results;
  end if;
end
$$;

-- 6. Public Storage bucket for pronunciation clips

insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
values ('audio', 'audio', true, array['audio/mpeg', 'audio/mp3'], 5242880)
on conflict (id) do update
  set public = excluded.public,
      allowed_mime_types = excluded.allowed_mime_types,
      file_size_limit = excluded.file_size_limit;

drop policy if exists "audio_public_read" on storage.objects;
create policy "audio_public_read"
  on storage.objects
  for select
  to public
  using (bucket_id = 'audio');

-- Refresh PostgREST schema cache so newly created tables/views are immediately queryable.
notify pgrst, 'reload schema';
