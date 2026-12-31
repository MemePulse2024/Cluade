-- =========================================================================
-- Visitor numbers for the owner: daily totals and nothing else (js/28-visits.js counts, js/lazy-numbers.js shows them).
-- One table: a day, what was counted, and how many. No row is about a person: there is no IP, device ID, wallet, page address
-- or time of day in it. Nobody can read or write it directly. Two functions:
--   visit(p_what)         the site adds 1 to each thing on the list below. Returns nothing.
--   visit_report(p_key)   the totals, for the owner's passcode only.
--
-- FIRST TIME: running this file makes a one-time setup code (never shown here, and kept in the private table league_config,
-- which only the project's owner can open). Read it with
--   select value from public.league_config where key = 'visits_setup';
-- Then open garage369.win/#numbers on the owner's phone, tap "First time here", type the code and choose a passcode. The code
-- stops working once used. Only a slow, salted hash of the passcode is kept (bcrypt), so nobody can read it back, us included.
-- FORGOTTEN PASSCODE: delete from public.league_config where key = 'visits_key';  then run this file again for a new code.
-- =========================================================================
create table if not exists public.visit_days (
  day  date   not null,
  what text   not null check (length(what) between 1 and 16),
  n    bigint not null check (n >= 0),
  primary key (day, what)
);
alter table public.visit_days enable row level security;             -- no policies: only the two functions below reach it
revoke all on public.visit_days from anon, authenticated;

insert into public.league_config (key, value)
  select 'visits_setup', upper(encode(extensions.gen_random_bytes(6), 'hex'))
  where not exists (select 1 from public.league_config where key = 'visits_key')
  on conflict (key) do nothing;

-- Adds 1 to each allowed thing. Anything else is ignored without a word. '~minute' holds this minute's number and how many calls
-- it has had (minute * 1000 + calls): past 240 calls in a minute nothing is counted, so a flood can't fill the table or run up
-- the free allowance. '~over' counts the minutes that hit that ceiling, so the numbers page can say the day is unreliable.
create or replace function public.visit(p_what text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  allowed constant text[] := array['visit', 'new', 'known', 'wk1', 'wk2', 'wk4', 'phone', 'computer', 'stay',
    'from_x', 'from_telegram', 'from_search', 'from_shared', 'from_alert', 'from_guide', 'from_other', 'from_direct',
    'new_x', 'new_telegram', 'new_search', 'new_shared', 'new_alert', 'new_guide', 'new_other', 'new_direct',
    'use_backtest', 'use_trade', 'use_wallet', 'use_alert', 'use_share', 'use_league', 'use_token']
    || (select array_agg('gap' || g) from generate_series(1, 31) g);
  ceiling constant int := 240;
  today date := (now() at time zone 'utc')::date;
  mins bigint := extract(hour from now() at time zone 'utc')::int * 60 + extract(minute from now() at time zone 'utc')::int;
  c bigint;
begin
  if p_what is null or array_ndims(p_what) is distinct from 1 or cardinality(p_what) > 14 or not (p_what && allowed) then return; end if;
  select t.n into c from public.visit_days t where t.day = today and t.what = '~minute';
  if c / 1000 = mins and c % 1000 >= ceiling then return; end if;     -- full: turned away before anything is written
  insert into public.visit_days as t (day, what, n) values (today, '~minute', mins * 1000 + 1)
    on conflict (day, what) do update set n = case when t.n / 1000 = mins and t.n % 1000 < 999 then t.n + 1 when t.n / 1000 = mins then t.n else mins * 1000 + 1 end
    returning t.n into c;
  if c % 1000 > ceiling then return; end if;
  insert into public.visit_days as t (day, what, n)
    select today, x, 1 from (select distinct w as x from unnest(p_what) w where w = any (allowed)
                             union select '~over' where c % 1000 = ceiling) q order by x
    on conflict (day, what) do update set n = t.n + 1;
end $$;
revoke all on function public.visit(text[]) from public, anon, authenticated;
grant execute on function public.visit(text[]) to anon, authenticated;

-- The totals of the last 71 days, for the right passcode only. With p_new it sets the passcode instead: p_key is then the setup
-- code (once) or the passcode in use. Wrong tries: 8 in each quarter of an hour for everybody together, counted before the
-- passcode is looked at, so many guesses at once can't slip past. Answers are values, not errors: an error would undo the count.
create or replace function public.visit_report(p_key text, p_new text default null) returns json
language plpgsql security definer set search_path = '' as $$
declare
  max_tries constant int := 8;
  slot text := floor(extract(epoch from now()) / 900)::bigint::text;
  hash text; setup text; tries text; used int; good boolean;
  today date := (now() at time zone 'utc')::date;
begin
  select value into tries from public.league_config where key = 'visits_tries';
  if split_part(tries, ':', 1) = slot and split_part(tries, ':', 2)::int >= max_tries then return json_build_object('ok', false, 'why', 'wait'); end if;
  insert into public.league_config as c (key, value) values ('visits_tries', slot || ':1')
    on conflict (key) do update set value = slot || ':' || case when split_part(c.value, ':', 1) = slot then split_part(c.value, ':', 2)::int + 1 else 1 end
    returning split_part(c.value, ':', 2)::int into used;
  if used > max_tries then return json_build_object('ok', false, 'why', 'wait'); end if;

  select value into hash  from public.league_config where key = 'visits_key';
  select value into setup from public.league_config where key = 'visits_setup';
  good := octet_length(coalesce(p_key, '')) between 1 and 72 and case
    when p_new is not null and hash is null then upper(regexp_replace(p_key, '[^0-9A-Za-z]', '', 'g')) = setup
    when hash is not null then extensions.crypt(p_key, hash) = hash
    else false end;
  if good is not true then
    if hash is null and p_new is null then return json_build_object('ok', false, 'why', 'unset'); end if;
    return json_build_object('ok', false, 'why', 'wrong', 'left', max_tries - used);
  end if;
  update public.league_config set value = slot || ':' || (used - 1) where key = 'visits_tries';     -- a right one isn't a try

  if p_new is not null then
    if length(p_new) < 10 or octet_length(p_new) > 72 then return json_build_object('ok', false, 'why', 'short'); end if;
    insert into public.league_config as c (key, value) values ('visits_key', extensions.crypt(p_new, extensions.gen_salt('bf', 10)))
      on conflict (key) do update set value = excluded.value;
    delete from public.league_config where key = 'visits_setup';
    return json_build_object('ok', true, 'set', true);
  end if;

  return json_build_object(
    'ok', true, 'today', today,
    'since', (select min(day) from public.visit_days where left(what, 1) <> '~'),
    'days', (select coalesce(json_object_agg(day, w), '{}'::json) from
              (select day, json_object_agg(what, n) w from public.visit_days where day > today - 71 and left(what, 1) <> '~' group by day) d),
    'full', (select coalesce(json_agg(day order by day), '[]'::json) from public.visit_days where day > today - 71 and what = '~over'),
    'players', (select count(*) from public.league_players),
    'players30', (select count(distinct player) from public.league_trades where ts > now() - interval '30 days'),
    'alerts', (select count(*) from public.alert_devices where push_endpoint is not null or tg_chat_id is not null));
end $$;
revoke all on function public.visit_report(text, text) from public, anon, authenticated;
grant execute on function public.visit_report(text, text) to anon, authenticated;
