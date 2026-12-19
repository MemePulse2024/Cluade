-- Pro (paid tier) is paused for now (owner, 19 Dec): stop the 5-minute payment scan. Nothing is deleted: the pro-check
-- function, pro_payments and league_players.pro_until stay as they are (0 payments, 0 Pro players when paused), so
-- Pro can come back later by scheduling the job again (see 20261216200000_pro.sql).
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'pro-check';
  end if;
end $$;
