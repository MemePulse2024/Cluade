-- =========================================================================
-- Paper League Autopilot (pretend money only). A player can switch it on and leave it: every hour the server
-- follows the Trend Shield for the tokens they picked — hold a token only while it's in its daily uptrend
-- (closed above its average), otherwise sit in cash — and places the paper trades itself.
-- It never touches a real wallet. Its trades are marked 'autopilot', and the board shows 🤖 next to the player.
-- =========================================================================
alter table public.league_trades add column if not exists source text not null default 'you';
do $$ begin
  alter table public.league_trades add constraint league_trades_source check (source in ('you', 'autopilot'));
exception when duplicate_object then null; end $$;

alter table public.league_players add column if not exists autopilot boolean not null default false;
grant select (autopilot) on public.league_players to anon, authenticated;

create table if not exists public.league_autopilot (
  player     uuid primary key references public.league_players (id) on delete cascade,
  is_on      boolean not null default false,
  tokens     text[] not null default '{}',
  size_pct   numeric not null default 25 check (size_pct between 5 and 100),   -- share of the account per token
  started_at timestamptz,
  updated_at timestamptz not null default now(),
  last_run   timestamptz,
  last_note  text
);
alter table public.league_autopilot enable row level security;
revoke all on public.league_autopilot from anon, authenticated;
drop policy if exists "see your own autopilot" on public.league_autopilot;
create policy "see your own autopilot" on public.league_autopilot for select to authenticated using (player = (select auth.uid()));
grant select on public.league_autopilot to authenticated;

-- Switch Autopilot on/off and choose its tokens and size. Tokens must be league tokens with a Trend Shield record.
create or replace function public.league_autopilot_set(p_on boolean, p_tokens text[], p_size_pct numeric)
returns json language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); toks text[]; r public.league_autopilot%rowtype;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.league_players where id = uid) then raise exception 'Pick a name first'; end if;
  select coalesce(array_agg(distinct t.token), '{}') into toks
    from public.league_tokens t where t.token = any (select lower(x) from unnest(coalesce(p_tokens, '{}')) x)
      and exists (select 1 from public.shield_log s where s.sym = t.sym);
  if p_on and cardinality(toks) = 0 then raise exception 'Pick at least one token'; end if;
  insert into public.league_autopilot as a (player, is_on, tokens, size_pct, started_at, updated_at)
    values (uid, coalesce(p_on, false), toks, greatest(5, least(100, coalesce(p_size_pct, 25))), case when p_on then now() end, now())
    on conflict (player) do update set is_on = excluded.is_on, tokens = excluded.tokens, size_pct = excluded.size_pct, updated_at = now(),
      started_at = case when excluded.is_on and not a.is_on then now() when not excluded.is_on then null else a.started_at end
    returning * into r;
  update public.league_players set autopilot = r.is_on where id = uid;
  return row_to_json(r);
end $$;
revoke all on function public.league_autopilot_set(boolean, text[], numeric) from public, anon;
grant execute on function public.league_autopilot_set(boolean, text[], numeric) to authenticated;

-- Players may see the source of their own trades (already covered by "see your own trades").

-- Run Autopilot every hour (after the hourly League scoring at :41).
select cron.unschedule(jobid) from cron.job where jobname = 'league-autopilot';
select cron.schedule('league-autopilot', '50 * * * *', $job$
  select net.http_post(
    url := 'https://ovvexhtjxuyduuizdaic.supabase.co/functions/v1/shield-daily?autopilot=1',
    headers := jsonb_build_object('content-type', 'application/json',
                                  'x-league-cron', (select value from public.league_config where key = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000);
$job$);
