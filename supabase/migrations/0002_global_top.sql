-- Hall of Warriors: global ranking across the whole game.
-- Idempotent: safe to run multiple times.
-- Total = sum over bosses of the player's best score + 50 per star in level_progress.
-- Exposes only the name and aggregates; security definer so it can read every
-- player's level_progress (RLS otherwise limits that to the owner).

create or replace function public.global_ranking()
returns table (
  player_id uuid,
  name text,
  total_score bigint,
  characters integer,
  stars integer,
  bosses_defeated integer,
  rank bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with best as (
    select br.player_id, br.boss_id, max(br.score) as best_score, bool_or(br.won) as won, min(br.created_at) as first_at
    from public.boss_results br
    group by br.player_id, br.boss_id
  ),
  boss_totals as (
    select b.player_id,
           sum(b.best_score)::bigint as boss_score,
           count(*) filter (where b.won)::integer as bosses_defeated,
           max(b.first_at) as last_at
    from best b
    group by b.player_id
  ),
  level_totals as (
    select lp.player_id,
           count(*)::integer as characters,
           sum(lp.stars)::integer as stars,
           max(lp.completed_at) as last_at
    from public.level_progress lp
    group by lp.player_id
  ),
  totals as (
    select p.id as player_id,
           p.name,
           coalesce(bt.boss_score, 0) + 50 * coalesce(lt.stars, 0)::bigint as total_score,
           coalesce(lt.characters, 0) as characters,
           coalesce(lt.stars, 0) as stars,
           coalesce(bt.bosses_defeated, 0) as bosses_defeated,
           greatest(bt.last_at, lt.last_at) as achieved_at
    from public.players p
    left join boss_totals bt on bt.player_id = p.id
    left join level_totals lt on lt.player_id = p.id
  )
  select t.player_id, t.name, t.total_score, t.characters, t.stars, t.bosses_defeated,
         row_number() over (order by t.total_score desc, t.achieved_at asc, t.player_id) as rank
  from totals t
  where t.total_score > 0
$$;

-- Internal helper: not callable by clients.
revoke all on function public.global_ranking() from public, anon, authenticated;

create or replace function public.global_top(limit_count integer default 10)
returns table (
  player_id uuid,
  name text,
  total_score bigint,
  characters integer,
  stars integer,
  bosses_defeated integer,
  rank bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.player_id, g.name, g.total_score, g.characters, g.stars, g.bosses_defeated, g.rank
  from public.global_ranking() g
  where (select auth.uid()) is not null
  order by g.rank
  limit greatest(1, least(coalesce(limit_count, 10), 50))
$$;

create or replace function public.global_me()
returns table (
  player_id uuid,
  name text,
  total_score bigint,
  characters integer,
  stars integer,
  bosses_defeated integer,
  rank bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.player_id, g.name, g.total_score, g.characters, g.stars, g.bosses_defeated, g.rank
  from public.global_ranking() g
  where g.player_id = (select auth.uid())
$$;

revoke all on function public.global_top(integer) from public, anon;
revoke all on function public.global_me() from public, anon;
grant execute on function public.global_top(integer) to authenticated;
grant execute on function public.global_me() to authenticated;

notify pgrst, 'reload schema';
