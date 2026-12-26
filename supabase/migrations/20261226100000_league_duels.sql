-- PUL-127. When a friend accepts a duel challenge, the challenger's app finds out by itself.
-- One small row per accepted duel. Nobody can read or write the table directly: accept_duel() and my_duels() only.
-- Scores still come from the public leaderboard. Pretend money only.
create table if not exists public.league_duels (
  a        uuid not null references public.league_players (id) on delete cascade,   -- sent the challenge
  b        uuid not null references public.league_players (id) on delete cascade,   -- accepted it
  start_at timestamptz not null,
  ends_at  timestamptz not null,
  made_at  timestamptz not null default now(),
  primary key (a, b, start_at),
  check (a <> b)
);
create index if not exists league_duels_b on public.league_duels (b, made_at);
alter table public.league_duels enable row level security;
revoke all on table public.league_duels from public, anon, authenticated;

-- The signed-in player accepts a challenge from p_from. The server picks the start: now, or the 1st when under 3 days of
-- the month are left (same rule as duelStart in the app). A duel already running between the two is returned, not doubled.
create or replace function public.accept_duel(p_from uuid)
returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); s timestamptz; e timestamptz; nxt timestamptz; d public.league_duels;
begin
  if uid is null then raise exception 'Sign in to the League first.'; end if;
  if p_from is null or p_from = uid then raise exception 'You can''t duel yourself.'; end if;
  if not exists (select 1 from public.league_players where id = uid) then raise exception 'Join the League first.'; end if;
  if not exists (select 1 from public.league_players where id = p_from) then raise exception 'That player has left the League.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(uid, p_from)::text || greatest(uid, p_from)::text, 0));
  select * into d from public.league_duels x
    where ((x.a = p_from and x.b = uid) or (x.a = uid and x.b = p_from)) and x.ends_at > now() order by x.start_at desc limit 1;
  if not found then
    if (select count(*) from public.league_duels x where x.b = uid and x.made_at > now() - interval '1 day') >= 10 then
      raise exception 'That''s a lot of duels for one day. Try again tomorrow.';
    end if;
    nxt := (date_trunc('month', now() at time zone 'utc') + interval '1 month') at time zone 'utc';
    s := case when nxt - now() < interval '3 days' then nxt else date_trunc('second', now()) end;
    e := least(to_timestamp(floor(extract(epoch from s) / 21600) * 21600) + interval '7 days',
               (date_trunc('month', s at time zone 'utc') + interval '1 month') at time zone 'utc');
    insert into public.league_duels (a, b, start_at, ends_at) values (p_from, uid, s, e) returning * into d;
    delete from public.league_duels where ends_at < now() - interval '60 days';
  end if;
  return json_build_object('a', d.a, 'b', d.b, 'start', extract(epoch from d.start_at)::bigint);
end $$;

-- The signed-in player's own duels: running, about to start, or finished in the last two weeks.
create or replace function public.my_duels()
returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('a', x.a, 'b', x.b, 'an', x.an, 'bn', x.bn, 'start', extract(epoch from x.start_at)::bigint) order by x.start_at), '[]'::json)
  from (select d.a, d.b, d.start_at, pa.name an, pb.name bn from public.league_duels d
          join public.league_players pa on pa.id = d.a join public.league_players pb on pb.id = d.b
         where auth.uid() in (d.a, d.b) and d.ends_at > now() - interval '14 days'
         order by d.start_at desc limit 40) x
$$;
revoke all on function public.accept_duel(uuid), public.my_duels() from public, anon;
grant execute on function public.accept_duel(uuid), public.my_duels() to authenticated;
