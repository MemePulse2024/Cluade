-- =========================================================================
-- Paper League, part 2: sign in with a wallet (keep one account on every device) and season badges.
-- =========================================================================

-- A player's id can move to a new sign-in (anonymous → wallet). Their trades follow automatically.
alter table public.league_trades drop constraint if exists league_trades_player_fkey;
alter table public.league_trades add constraint league_trades_player_fkey
  foreign key (player) references public.league_players (id) on delete cascade on update cascade;

-- true once the player has signed in with a wallet (shown as ✓ on the leaderboard). Only the database sets it.
alter table public.league_players add column if not exists verified boolean not null default false;

-- Badges written by the hourly scorer, e.g. {gold, beat_yardstick, risk, steady}
alter table public.league_standings add column if not exists badges text[] not null default '{}';

-- One-time codes that hand an anonymous account to a wallet sign-in. Nobody can read this table directly.
create table if not exists public.league_transfers (
  code       text primary key,
  from_uid   uuid not null,
  created_at timestamptz not null default now(),
  used_at    timestamptz
);
alter table public.league_transfers enable row level security;
revoke all on public.league_transfers from anon, authenticated;

-- Step 1 (still signed in anonymously): get a code for your current account. Valid for 10 minutes.
create or replace function public.league_transfer_code()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid  uuid := auth.uid();
  code text;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.league_players where id = uid) then return null; end if;   -- nothing to move
  delete from public.league_transfers where created_at < now() - interval '1 day';
  code := encode(extensions.gen_random_bytes(18), 'hex');
  insert into public.league_transfers (code, from_uid) values (code, uid);
  return code;
end;
$$;

-- Step 2 (now signed in with the wallet): claim it. Moves the player (name, trades, standings) to the wallet.
create or replace function public.league_claim(p_code text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid  uuid := auth.uid();
  t    public.league_transfers%rowtype;
  nm   text;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select * into t from public.league_transfers where code = p_code for update;
  if not found or t.used_at is not null or t.created_at < now() - interval '10 minutes' then raise exception 'That code has expired'; end if;
  update public.league_transfers set used_at = now() where code = p_code;
  if t.from_uid = uid then return json_build_object('moved', false); end if;
  select name into nm from public.league_players where id = uid;
  if nm is not null then return json_build_object('moved', false, 'name', nm); end if;   -- this wallet already plays: keep it
  update public.league_players set id = uid where id = t.from_uid returning name into nm;   -- trades follow (on update cascade)
  update public.league_standings set player = uid where player = t.from_uid;
  return json_build_object('moved', nm is not null, 'name', nm);
end;
$$;

-- After any sign-in: mark the player as wallet-verified if this sign-in is a wallet (not anonymous).
create or replace function public.league_sync_me()
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid  uuid := auth.uid();
  anon boolean;
begin
  if uid is null then return null; end if;
  select coalesce(u.is_anonymous, false) into anon from auth.users u where u.id = uid;
  update public.league_players set verified = not coalesce(anon, true) where id = uid;
  return json_build_object('verified', not coalesce(anon, true));
end;
$$;

revoke all on function public.league_transfer_code() from public, anon;
revoke all on function public.league_claim(text) from public, anon;
revoke all on function public.league_sync_me() from public, anon;
grant execute on function public.league_transfer_code() to authenticated;
grant execute on function public.league_claim(text) to authenticated;
grant execute on function public.league_sync_me() to authenticated;
