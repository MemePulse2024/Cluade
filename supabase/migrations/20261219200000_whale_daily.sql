-- =========================================================================
-- Daily whale report (19 Dec). The whale-daily Edge Function runs once each evening: the last 24 hours' biggest buys
-- and sells by real wallets, where the money went, and new money over the Ethereum bridge. It keeps each day's report
-- here (public: it is built only from public on-chain data) and sends it to devices that turned it on in the app
-- (prefs.whale.daily). The Telegram bot's /whales shows the latest one.
-- =========================================================================
create table if not exists public.whale_reports (
  day date primary key,
  report jsonb not null,
  text text not null,
  created_at timestamptz not null default now()
);
alter table public.whale_reports enable row level security;
drop policy if exists whale_reports_read on public.whale_reports;
create policy whale_reports_read on public.whale_reports for select to anon, authenticated using (true);
revoke insert, update, delete on public.whale_reports from anon, authenticated;
grant select on public.whale_reports to anon, authenticated;

-- the app's "Daily whale report" switch (prefs.whale.daily) survives the server's clean-up of saved settings
create or replace function public.alerts_prefs_clean(p jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare t jsonb := coalesce(p->'trade', '{}'::jsonb); w jsonb := coalesce(p->'whale', '{}'::jsonb); q jsonb := coalesce(p->'quiet', '{}'::jsonb); toks jsonb;
  b text; out_t jsonb := '{}'::jsonb; num numeric;
  hr_from int; hr_to int; tz int;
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
  hr_from := case when jsonb_typeof(q->'from') = 'number' then greatest(0, least(23, floor((q->>'from')::numeric)::int)) else 22 end;
  hr_to   := case when jsonb_typeof(q->'to') = 'number' then greatest(0, least(23, floor((q->>'to')::numeric)::int)) else 7 end;
  tz      := case when jsonb_typeof(q->'tz') = 'number' then greatest(-840, least(840, round((q->>'tz')::numeric)::int)) else 0 end;
  return jsonb_build_object(
    'price', case when jsonb_typeof(p->'price') = 'boolean' then (p->>'price')::boolean else true end,
    'autopilot', case when jsonb_typeof(p->'autopilot') = 'boolean' then (p->>'autopilot')::boolean else true end,
    'headsup', case when jsonb_typeof(p->'headsup') = 'boolean' then (p->>'headsup')::boolean else true end,
    'trade', out_t,
    'whale', jsonb_build_object('on', coalesce(jsonb_typeof(w->'on') = 'boolean' and (w->>'on')::boolean, false),
                                'min_usd', greatest(1000, least(10000000, round(num))), 'tokens', toks,
                                'daily', coalesce(jsonb_typeof(w->'daily') = 'boolean' and (w->>'daily')::boolean, false)),
    'quiet', jsonb_build_object('on', coalesce(jsonb_typeof(q->'on') = 'boolean' and (q->>'on')::boolean, false),
                                'from', hr_from, 'to', hr_to, 'tz', tz,
                                'urgent', case when jsonb_typeof(q->'urgent') = 'boolean' then (q->>'urgent')::boolean else true end));
end $$;

revoke all on function public.alerts_prefs_clean(jsonb) from public, anon, authenticated;

-- every evening at 19:07 UTC (7 pm in the UK in winter, 8 pm in summer)
select cron.unschedule(jobid) from cron.job where jobname = 'whale-daily';
select cron.schedule('whale-daily', '7 19 * * *', $job$
  select net.http_post(
    url := 'https://ovvexhtjxuyduuizdaic.supabase.co/functions/v1/whale-daily',
    headers := jsonb_build_object('content-type', 'application/json',
                                  'x-league-cron', (select value from public.league_config where key = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000);
$job$);
