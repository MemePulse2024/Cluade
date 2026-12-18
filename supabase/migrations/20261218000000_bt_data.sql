-- =========================================================================
-- Backtest Machine data, newer part. History up to a cut-off day is in static files on the website (data/bt/, built
-- by tools/bt-build-history.js from the Strategy Lab's verified swap data). After it, the bt-data Edge Function keeps
-- each core token's 5-minute candles and pool reserves up to date every hour, in public Storage: bt/recent/<SYM>.json.
-- Every finished day must add up exactly to the subgraph's own daily total before it's kept.
-- When the history files are rebuilt with a later cut-off, update bt_cutoff and bt_pls_usd_at_cutoff to match
-- data/bt/index.json (the job then starts the newer part again from there).
-- =========================================================================
insert into storage.buckets (id, name, public) values ('bt', 'bt', true) on conflict (id) do update set public = true;

insert into public.league_config (key, value) values
  ('bt_cutoff', '1797552000'),                    -- 2026-12-18 00:00 UTC
  ('bt_pls_usd_at_cutoff', '0.000004723339')      -- PLS's dollar price then (data/bt/index.json)
on conflict (key) do update set value = excluded.value;

select cron.unschedule(jobid) from cron.job where jobname = 'bt-data';
select cron.schedule('bt-data', '7 * * * *', $job$
  select net.http_post(
    url := 'https://ovvexhtjxuyduuizdaic.supabase.co/functions/v1/bt-data',
    headers := jsonb_build_object('content-type', 'application/json',
                                  'x-league-cron', (select value from public.league_config where key = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000);
$job$);
