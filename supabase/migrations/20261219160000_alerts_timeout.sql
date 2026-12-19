-- Alerts every 5 minutes: allow the call up to 120 seconds (was 60). A run that takes a little over a minute (slow
-- price or swap data) used to show as a timeout in net._http_response even though it finished. Same job otherwise.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('alerts-check', '*/5 * * * *', $job$
  select net.http_post(
    url := 'https://ovvexhtjxuyduuizdaic.supabase.co/functions/v1/alerts-check',
    headers := jsonb_build_object('content-type', 'application/json',
                                  'x-league-cron', (select value from public.league_config where key = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000);
$job$);
  end if;
end $$;
