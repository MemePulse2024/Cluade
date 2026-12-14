-- =========================================================================
-- PulseSignal Paper League (pretend money, real live prices).
-- Everyone starts each calendar month (UTC) with $10,000 of pretend money and trades the app's core tokens.
-- Trades go through place_trade() only, so nobody can write their own balance.
-- Official prices and scores come from alerts/league-score.js (GitHub Actions, hourly): it checks every
-- trade's price against what really traded on PulseX in that minute, so a faked or stale price gains nothing.
-- =========================================================================

-- Tokens that can be traded in the league, and the PulseX pool used to check their prices.
create table if not exists public.league_tokens (
  token text primary key check (token ~ '^0x[0-9a-f]{40}$'),
  sym   text not null,
  pool  text not null check (pool ~ '^0x[0-9a-f]{40}$')
);
insert into public.league_tokens (token, sym, pool) values
  ('0xa1077a294dde1b09bb078844df40758a5d0f9a27', 'PLS',  '0xe56043671df55de5cdf8459710433c10324de0ae'),
  ('0x95b303987a60c71504d99aa1b13b4da07b0790ab', 'PLSX', '0x1b45b9148791d3a104184cd5dfe5ce57193a3ee9'),
  ('0x2b591e99afe9f32eaa6214f7b7629768c40eeb39', 'HEX',  '0xf1f4ee610b2babb05c635f726ef8b0c568c8dc65'),
  ('0x2fa878ab3f87cc1c9737fc071108f904c0b0c95d', 'INC',  '0xf808bb6265e9ca27002c0a04562bf50d4fe37eaa'),
  ('0x57fde0a71132198bbec939b98976993d8d89d225', 'eHEX', '0xf0ea3efe42c11c8819948ec2d3179f4084863d3f'),
  ('0xf6f8db0aba00007681f8faf16a0fda1c9b030b11', 'PRVX', '0x7f681a5ad615238357ba148c281e2eaefd2de55a')
on conflict (token) do nothing;

-- One row per player. id = their sign-in id. Only the name is public.
create table if not exists public.league_players (
  id         uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (name ~ '^[A-Za-z0-9_]{3,20}$' and lower(name) !~ '(pulsesignal|admin|official|support|moderator)'),
  created_at timestamptz not null default now()
);
create unique index if not exists league_players_name_ci on public.league_players (lower(name));

-- Every paper trade. amount = dollars spent (buy) or share of the holding sold, 0-1 (sell).
-- qty / price / cash_delta are what the player saw; checked_price is the official price, set by the scorer.
create table if not exists public.league_trades (
  id            bigint generated always as identity primary key,
  player        uuid not null references public.league_players (id) on delete cascade,
  season        text not null check (season ~ '^\d{4}-\d{2}$'),
  token         text not null references public.league_tokens (token),
  side          text not null check (side in ('buy', 'sell')),
  amount        numeric not null check (amount > 0),
  qty           numeric not null check (qty > 0),
  price         numeric not null check (price > 0),
  cash_delta    numeric not null,
  ts            timestamptz not null default now(),
  checked_price numeric,
  checked_at    timestamptz
);
create index if not exists league_trades_player on public.league_trades (player, season, ts);
create index if not exists league_trades_season on public.league_trades (season, ts);
create index if not exists league_trades_unchecked on public.league_trades (ts) where checked_at is null;

-- The leaderboard, written hourly by the scorer. Public.
create table if not exists public.league_standings (
  season     text not null,
  player     uuid not null,
  name       text not null,
  equity     numeric not null,
  return_pct numeric not null,
  max_dd_pct numeric not null,
  trades     int not null,
  score      numeric not null,
  ranked     boolean not null,
  rank       int,
  is_bot     boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (season, player)
);

-- ---------- who can see and change what ----------
alter table public.league_tokens    enable row level security;
alter table public.league_players   enable row level security;
alter table public.league_trades    enable row level security;
alter table public.league_standings enable row level security;

drop policy if exists "tokens are public" on public.league_tokens;
create policy "tokens are public" on public.league_tokens for select to anon, authenticated using (true);

drop policy if exists "names are public" on public.league_players;
create policy "names are public" on public.league_players for select to anon, authenticated using (true);
drop policy if exists "join as yourself" on public.league_players;
create policy "join as yourself" on public.league_players for insert to authenticated with check (id = (select auth.uid()));
drop policy if exists "rename yourself" on public.league_players;
create policy "rename yourself" on public.league_players for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "see your own trades" on public.league_trades;
create policy "see your own trades" on public.league_trades for select to authenticated using (player = (select auth.uid()));
-- (no insert/update/delete policy: trades are only written by place_trade() and the scorer)

drop policy if exists "leaderboard is public" on public.league_standings;
create policy "leaderboard is public" on public.league_standings for select to anon, authenticated using (true);

revoke insert, update, delete on public.league_tokens, public.league_trades, public.league_standings from anon, authenticated;
revoke insert, update, delete on public.league_players from anon;
revoke update on public.league_players from authenticated;
grant update (name) on public.league_players to authenticated;

-- ---------- placing a trade ----------
create or replace function public.place_trade(p_token text, p_side text, p_amount numeric, p_price numeric)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid    uuid := auth.uid();
  s      text := to_char(now() at time zone 'utc', 'YYYY-MM');
  c      constant numeric := 0.0059;   -- PulseX fee 0.29% + slippage 0.3%, each way (same as the backtest)
  tok    text := lower(coalesce(p_token, ''));
  cash   numeric;
  held   numeric;
  q      numeric;
  d      numeric;
  n24    int;
  last_t timestamptz;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.league_players where id = uid) then raise exception 'Pick a name first'; end if;
  if not exists (select 1 from public.league_tokens where token = tok) then raise exception 'That token isn''t in the league'; end if;
  if p_price is null or p_price <= 0 or p_price > 1e9 then raise exception 'No live price for that token right now'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Enter an amount'; end if;

  perform pg_advisory_xact_lock(hashtext(uid::text));        -- one trade at a time per player

  select count(*), max(ts) into n24, last_t from public.league_trades where player = uid and ts > now() - interval '24 hours';
  if n24 >= 100 then raise exception 'That''s the limit of 100 trades a day'; end if;
  if last_t > now() - interval '3 seconds' then raise exception 'Slow down a little: one trade every few seconds'; end if;

  select 10000 + coalesce(sum(cash_delta), 0) into cash from public.league_trades where player = uid and season = s;
  select coalesce(sum(case side when 'buy' then qty else -qty end), 0) into held
    from public.league_trades where player = uid and season = s and token = tok;

  if p_side = 'buy' then
    if p_amount < 1 then raise exception 'The smallest buy is $1'; end if;
    if p_amount > cash + 0.000001 then raise exception 'Not enough pretend cash'; end if;
    p_amount := least(p_amount, cash);
    q := p_amount * (1 - c) / p_price;
    d := -p_amount;
  elsif p_side = 'sell' then
    if p_amount > 1 then raise exception 'Sell between 0 and 100%% of what you hold'; end if;
    if held <= 0 then raise exception 'You don''t hold any of that token'; end if;
    q := held * p_amount;
    d := q * p_price * (1 - c);
  else
    raise exception 'Buy or sell?';
  end if;

  insert into public.league_trades (player, season, token, side, amount, qty, price, cash_delta)
    values (uid, s, tok, p_side, p_amount, q, p_price, d);
  return json_build_object('season', s, 'cash', cash + d, 'qty', q);
end;
$$;

revoke all on function public.place_trade(text, text, numeric, numeric) from public, anon;
grant execute on function public.place_trade(text, text, numeric, numeric) to authenticated;
