-- =========================================================================
-- Trend Shield live record, kept in the database. One row per token per completed day (UTC): the reading
-- (on = uptrend, hold the token; off = downtrend, stablecoins), the setting used and the US-dollar close.
-- Written once a day by the shield-daily Edge Function (pg_cron at 00:20 UTC). Past rows can't be changed or
-- deleted by anyone: the database refuses it.
-- =========================================================================
create table if not exists public.shield_log (
  day         date not null,
  sym         text not null,
  on_trend    boolean not null,
  n_days      int not null,
  close_usd   numeric not null check (close_usd > 0),
  line_usd    numeric not null check (line_usd > 0),
  recorded_at timestamptz not null default now(),
  primary key (day, sym)
);
alter table public.shield_log enable row level security;
drop policy if exists "the record is public" on public.shield_log;
create policy "the record is public" on public.shield_log for select to anon, authenticated using (true);
revoke insert, update, delete on public.shield_log from anon, authenticated;

create or replace function public.shield_log_append_only() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'The Trend Shield record is append-only: past days can''t be changed or deleted';
end $$;
drop trigger if exists shield_log_no_edits on public.shield_log;
create trigger shield_log_no_edits before update or delete on public.shield_log
  for each row execute function public.shield_log_append_only();

-- Run at 00:20 UTC, and again at 01:20, 02:20 and 03:20 in case the day's price data arrives late
-- (a day that's already recorded is skipped, so the extra runs change nothing).
select cron.unschedule(jobid) from cron.job where jobname = 'shield-daily';
select cron.schedule('shield-daily', '20 0-3 * * *', $job$
  select net.http_post(
    url := 'https://ovvexhtjxuyduuizdaic.supabase.co/functions/v1/shield-daily',
    headers := jsonb_build_object('content-type', 'application/json',
                                  'x-league-cron', (select value from public.league_config where key = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000);
$job$);
