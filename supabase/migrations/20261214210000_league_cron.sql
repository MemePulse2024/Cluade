-- =========================================================================
-- Paper League: score every hour inside Supabase (no GitHub needed).
-- pg_cron calls the league-score Edge Function at :41 with a password that only the database and the function can
-- read. The password is generated here, inside the database, and never leaves it.
-- =========================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists public.league_config (key text primary key, value text not null);
alter table public.league_config enable row level security;          -- no policies: only the service role can read it
revoke all on public.league_config from anon, authenticated;
insert into public.league_config (key, value) values ('cron_secret', encode(extensions.gen_random_bytes(24), 'hex'))
  on conflict (key) do nothing;

select cron.unschedule(jobid) from cron.job where jobname = 'league-score-hourly';
select cron.schedule('league-score-hourly', '41 * * * *', $job$
  select net.http_post(
    url := 'https://ovvexhtjxuyduuizdaic.supabase.co/functions/v1/league-score',
    headers := jsonb_build_object('content-type', 'application/json',
                                  'x-league-cron', (select value from public.league_config where key = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000);
$job$);
