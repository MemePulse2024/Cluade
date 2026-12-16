-- =========================================================================
-- Trend Score (research/TUNING.md): the share of ~2,600 slow trend settings that say "hold", each holding only while
-- PLS itself is above its average. Worked out once a day by the shield-daily Edge Function (?score=1) from PulseX's
-- hourly pool snapshots, and kept here as a public live record that starts on the day it went live: one row per
-- token per completed UTC day. Past rows can't be changed or deleted.
-- Paper League Autopilot can follow it: hold that share of each token's slice, the rest in cash.
-- =========================================================================
create table if not exists public.trend_score_log (
  day         date not null,
  sym         text not null,
  score       numeric not null check (score between 0 and 1),   -- share of settings holding (0-1)
  trend       numeric not null check (trend between 0 and 1),   -- share among the trend settings
  momentum    numeric not null check (momentum between 0 and 1),-- share among the momentum settings
  pls_up      boolean not null,                                 -- PLS above its 30-day average
  close_usd   numeric not null check (close_usd > 0),
  settings    int not null,
  recorded_at timestamptz not null default now(),
  primary key (day, sym)
);
alter table public.trend_score_log enable row level security;
drop policy if exists "the record is public" on public.trend_score_log;
create policy "the record is public" on public.trend_score_log for select to anon, authenticated using (true);
revoke insert, update, delete on public.trend_score_log from anon, authenticated;
grant select on public.trend_score_log to anon, authenticated;

create or replace function public.trend_score_append_only() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'The Trend Score record is append-only: past days can''t be changed or deleted';
end $$;
drop trigger if exists trend_score_no_edits on public.trend_score_log;
create trigger trend_score_no_edits before update or delete on public.trend_score_log
  for each row execute function public.trend_score_append_only();

-- The server's own copy of PulseX's hourly pool prices, so each day it only fetches the new hours. Not public.
create table if not exists public.trend_cache (
  key        text primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.trend_cache enable row level security;
revoke all on public.trend_cache from anon, authenticated;

-- Autopilot: which strategy to follow. Players who already have it keep the Trend Shield; new set-ups get the Score.
alter table public.league_autopilot add column if not exists strategy text not null default 'shield';
alter table public.league_autopilot alter column strategy set default 'score';
do $$ begin
  alter table public.league_autopilot add constraint league_autopilot_strategy check (strategy in ('score', 'shield'));
exception when duplicate_object then null; end $$;

drop function if exists public.league_autopilot_set(boolean, text[], numeric);
create or replace function public.league_autopilot_set(p_on boolean, p_tokens text[], p_size_pct numeric, p_strategy text default null)
returns json language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); toks text[]; r public.league_autopilot%rowtype; strat text;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.league_players where id = uid) then raise exception 'Pick a name first'; end if;
  if p_strategy is not null and p_strategy not in ('score', 'shield') then raise exception 'Unknown strategy'; end if;
  select coalesce(array_agg(distinct t.token), '{}') into toks
    from public.league_tokens t where t.token = any (select lower(x) from unnest(coalesce(p_tokens, '{}')) x)
      and exists (select 1 from public.shield_log s where s.sym = t.sym);
  if p_on and cardinality(toks) = 0 then raise exception 'Pick at least one token'; end if;
  insert into public.league_autopilot as a (player, is_on, tokens, size_pct, strategy, started_at, updated_at)
    values (uid, coalesce(p_on, false), toks, greatest(5, least(100, coalesce(p_size_pct, 25))), coalesce(p_strategy, 'score'), case when p_on then now() end, now())
    on conflict (player) do update set is_on = excluded.is_on, tokens = excluded.tokens, size_pct = excluded.size_pct, updated_at = now(),
      strategy = coalesce(p_strategy, a.strategy),
      started_at = case when excluded.is_on and not a.is_on then now() when not excluded.is_on then null else a.started_at end
    returning * into r;
  update public.league_players set autopilot = r.is_on where id = uid;
  return row_to_json(r);
end $$;
revoke all on function public.league_autopilot_set(boolean, text[], numeric, text) from public, anon;
grant execute on function public.league_autopilot_set(boolean, text[], numeric, text) to authenticated;

-- Work out the day's Trend Score at 00:35 UTC (and 01:35-03:35 in case PulseX's data is late; a day already recorded
-- is skipped), then let Autopilot act on it straight away.
select cron.unschedule(jobid) from cron.job where jobname = 'trend-score';
select cron.schedule('trend-score', '35 0-3 * * *', $job$
  select net.http_post(
    url := 'https://ovvexhtjxuyduuizdaic.supabase.co/functions/v1/shield-daily?score=1',
    headers := jsonb_build_object('content-type', 'application/json',
                                  'x-league-cron', (select value from public.league_config where key = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000);
$job$);
