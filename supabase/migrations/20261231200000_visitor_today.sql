-- "You're the 26th visitor today" (js/28-visitor-today.js). One row a day: the day, how many came, and a guard against floods. Nothing about anybody.
create table if not exists public.visitors_daily (
  day    date   primary key,
  n      bigint not null default 0,
  minute int    not null default -1,   -- the last minute somebody was counted in (0 to 1439), and how many in that minute
  calls  int    not null default 0
);
alter table public.visitors_daily enable row level security;          -- no policies: only the function below reaches it
revoke all on public.visitors_daily from anon, authenticated;

-- Counts one visitor and says which number they are today (days run midnight to midnight UTC). Past 240 in one minute nobody is counted
-- and there is no answer: a flood can't run the number up for ever, nor use up the free allowance.
create or replace function public.visitor_today() returns json
language plpgsql security definer set search_path = '' as $$
declare
  t timestamp := now() at time zone 'utc'; today date := t::date; mins int := extract(hour from t)::int * 60 + extract(minute from t)::int; mine bigint;
begin
  if exists (select 1 from public.visitors_daily where day = today and minute = mins and calls >= 240) then return null; end if;
  insert into public.visitors_daily as v (day, n, minute, calls) values (today, 1, mins, 1)
    on conflict (day) do update set n = v.n + 1, minute = mins, calls = case when v.minute = mins then v.calls + 1 else 1 end
      where v.minute <> mins or v.calls < 240
    returning v.n into mine;
  if mine is null then return null; end if;
  return json_build_object('day', today, 'n', mine);
end $$;
revoke all on function public.visitor_today() from public, anon, authenticated;
grant execute on function public.visitor_today() to anon, authenticated;
