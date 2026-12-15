-- =========================================================================
-- A public health report (no secrets): when each scheduled job last ran and how it went, and how fresh the data is.
-- Used by the hourly health check, and readable by anyone: select public.ps_health();
-- =========================================================================
create or replace function public.ps_health()
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'now', now(),
    'jobs', (select json_agg(json_build_object('job', j.jobname, 'schedule', j.schedule, 'active', j.active,
              'last_run', (select d.start_time from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1),
              'last_status', (select d.status from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1),
              'failed_last_24h', (select count(*) from cron.job_run_details d where d.jobid = j.jobid and d.status <> 'succeeded' and d.start_time > now() - interval '24 hours')))
             from cron.job j),
    'function_errors_last_24h', (select count(*) from net._http_response r where r.status_code >= 400 and r.created > now() - interval '24 hours'),
    'last_function_error', (select left(r.content, 200) from net._http_response r where r.status_code >= 400 and r.created > now() - interval '24 hours' order by r.id desc limit 1),
    'leaderboard_updated', (select max(updated_at) from public.league_standings),
    'shield_last_day', (select max(day) from public.shield_log),
    'shield_tokens_last_day', (select count(*) from public.shield_log where day = (select max(day) from public.shield_log)),
    'alerts_waiting', (select count(*) from public.alert_rules where fired_at is null),
    'players', (select count(*) from public.league_players)
  )
$$;
revoke all on function public.ps_health() from public;
grant execute on function public.ps_health() to anon, authenticated;
