-- PUL-87. Preserve the original grants, lock, costs and pretend balances.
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
  -- A recent independent close bounds the pretend fill. Scoring still checks every trade.
  if exists (
    select 1 from public.league_tokens lt join public.live_now ln on ln.sym = lt.sym
    where lt.token = tok and ln.updated_at > now() - interval '3 hours'
      and ln.updated_at <= now() and ln.close_usd > 0 and ln.close_usd < 'Infinity'::double precision
      and (p_price < ln.close_usd::numeric / 2 or p_price > ln.close_usd::numeric * 2)
  ) then raise exception 'Price too far from the latest market price. Refresh and try again.'; end if;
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
