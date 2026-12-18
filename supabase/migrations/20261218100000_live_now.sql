-- Live readings, every 15 minutes: each core token's Trend Shield and Trend Score "if today closed now", next to the
-- official reading at the last daily close (the official record, track record and Autopilot keep using the close).
-- Written only by the shield-daily Edge Function (service role); readable by everyone.
create table if not exists public.live_now (
  sym text primary key,
  updated_at timestamptz not null default now(),
  shield_live boolean, shield_official boolean, shield_n int, line_usd double precision, close_usd double precision,
  score_live double precision, score_official double precision, pls_up boolean,
  warned_day date, warned_dir text
);
alter table public.live_now enable row level security;
drop policy if exists "live readings are public" on public.live_now;
create policy "live readings are public" on public.live_now for select to anon, authenticated using (true);
revoke all on public.live_now from anon, authenticated;
grant select (sym, updated_at, shield_live, shield_official, shield_n, line_usd, close_usd, score_live, score_official, pls_up) on public.live_now to anon, authenticated;

-- alert choices: "headsup" (a token's live reading crossed its line before the daily close), on unless turned off
create or replace function public.alerts_prefs_clean(p jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare t jsonb := coalesce(p->'trade', '{}'::jsonb); w jsonb := coalesce(p->'whale', '{}'::jsonb); toks jsonb;
  b text; out_t jsonb := '{}'::jsonb; num numeric;
begin
  foreach b in array array['entry', 'tp1', 'tp2', 'stop', 'be', 'time', 'near'] loop
    out_t := out_t || jsonb_build_object(b, case when jsonb_typeof(t->b) = 'boolean' then (t->>b)::boolean else b <> 'near' end);
  end loop;
  num := case when jsonb_typeof(t->'near_pct') = 'number' then (t->>'near_pct')::numeric else 3 end;
  out_t := out_t || jsonb_build_object('near_pct', greatest(0.5, least(20, num)));
  select coalesce(jsonb_agg(jsonb_build_object('t', lower(x->>'t'), 'sym', left(coalesce(x->>'sym', '?'), 20))), '[]'::jsonb) into toks
    from (select x from jsonb_array_elements(case when jsonb_typeof(w->'tokens') = 'array' then w->'tokens' else '[]'::jsonb end) x
          where lower(x->>'t') ~ '^0x[0-9a-f]{40}$' limit 12) s;
  num := case when jsonb_typeof(w->'min_usd') = 'number' then (w->>'min_usd')::numeric else 25000 end;
  return jsonb_build_object(
    'price', case when jsonb_typeof(p->'price') = 'boolean' then (p->>'price')::boolean else true end,
    'autopilot', case when jsonb_typeof(p->'autopilot') = 'boolean' then (p->>'autopilot')::boolean else true end,
    'headsup', case when jsonb_typeof(p->'headsup') = 'boolean' then (p->>'headsup')::boolean else true end,
    'trade', out_t,
    'whale', jsonb_build_object('on', coalesce(jsonb_typeof(w->'on') = 'boolean' and (w->>'on')::boolean, false),
                                'min_usd', greatest(1000, least(10000000, round(num))), 'tokens', toks));
end $$;
revoke all on function public.alerts_prefs_clean(jsonb) from public, anon, authenticated;

-- every 15 minutes
select cron.unschedule(jobid) from cron.job where jobname = 'live-now';
select cron.schedule('live-now', '2,17,32,47 * * * *', $job$
  select net.http_post(
    url := 'https://ovvexhtjxuyduuizdaic.supabase.co/functions/v1/shield-daily?live=1',
    headers := jsonb_build_object('content-type', 'application/json',
                                  'x-league-cron', (select value from public.league_config where key = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000);
$job$);
-- the official daily records: try every hour all day (they stop straight away once the day is saved), so late PulseX
-- data never holds them up until the next day
select cron.alter_job(jobid, schedule := '20 * * * *') from cron.job where jobname = 'shield-daily';
select cron.alter_job(jobid, schedule := '35 * * * *') from cron.job where jobname = 'trend-score';
