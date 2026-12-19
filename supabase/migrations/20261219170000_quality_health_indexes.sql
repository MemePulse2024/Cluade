-- Final quality (PUL-51), 19 Dec 2026.
-- 1. The public health report no longer shows the text of the last server error (it could carry internal details);
--    it shows its status code and time instead. Nothing read that text. Everything else is unchanged.
-- 2. Indexes for two foreign keys the database advisor flagged (joins and deletes on league_tokens / league_players).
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
    'last_function_error', (select json_build_object('status', r.status_code, 'at', r.created) from net._http_response r where r.status_code >= 400 and r.created > now() - interval '24 hours' order by r.id desc limit 1),
    'leaderboard_updated', (select max(updated_at) from public.league_standings),
    'shield_last_day', (select max(day) from public.shield_log),
    'shield_tokens_last_day', (select count(*) from public.shield_log where day = (select max(day) from public.shield_log)),
    'alerts_waiting', (select count(*) from public.alert_rules where fired_at is null),
    'players', (select count(*) from public.league_players)
  )
$$;
revoke all on function public.ps_health() from public;
grant execute on function public.ps_health() to anon, authenticated;

create index if not exists league_trades_token_idx on public.league_trades (token);
create index if not exists pro_payments_player_idx on public.pro_payments (player);
