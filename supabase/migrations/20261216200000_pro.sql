-- =========================================================================
-- PulseSignal Pro, paid in crypto on PulseChain, straight to PulseSignal's own address (league_config.tip_address).
-- How it works: sign in with a wallet (a free text signature, no transaction), then send bridged DAI, USDC, USDT or
-- PLS from that wallet to the address, like sending to anyone. The pro-check job (every 5 minutes) reads the payment
-- from the PulseChain explorer and adds Pro time in proportion to its value: pro_price_usd buys pro_days days.
-- Only payments made after pro_since count (earlier tips don't). A payment from a wallet that hasn't signed in yet
-- is kept and applied as soon as it does. PulseSignal never holds anyone's keys or asks a wallet to sign a transaction.
-- =========================================================================
alter table public.league_players add column if not exists pro_until timestamptz;
revoke update (pro_until) on public.league_players from authenticated;

create table if not exists public.pro_payments (
  id          text primary key,                      -- transaction hash (+ log index for token transfers)
  tx          text not null,
  wallet      text not null,                         -- the sending wallet (lower case)
  player      uuid references public.league_players (id) on delete set null,   -- set once that wallet has signed in
  token       text not null,                         -- 'PLS' or the token contract
  sym         text not null,
  amount      numeric not null check (amount > 0),
  usd         numeric not null check (usd >= 0),
  days        numeric not null default 0,
  paid_at     timestamptz not null,
  applied_at  timestamptz,                           -- when its Pro time was added
  recorded_at timestamptz not null default now()
);
create index if not exists pro_payments_wallet on public.pro_payments (wallet);
alter table public.pro_payments enable row level security;
revoke all on public.pro_payments from anon, authenticated;
drop policy if exists "see your own payments" on public.pro_payments;
create policy "see your own payments" on public.pro_payments for select to authenticated using (player = (select auth.uid()));
grant select on public.pro_payments to authenticated;

-- settings (change any time: update public.league_config set value = '...' where key = '...')
insert into public.league_config (key, value) values
  ('pro_price_usd', '10'),                 -- dollars for pro_days days of Pro
  ('pro_days', '30'),
  ('pro_since', now()::text),              -- only payments after this count
  ('pro_features', '')                     -- comma-separated features that need Pro ('' = nothing locked yet)
on conflict (key) do nothing;

-- Adds a payment's Pro time to the player whose signed-in wallet sent it, once. Server only (the pro-check job).
-- Locks the payment row, so two overlapping runs can't both apply it.
create or replace function public.pro_apply(p_id text)
returns json language plpgsql security definer set search_path = '' as $$
declare pay public.pro_payments%rowtype; pid uuid; price numeric; per numeric; d numeric; until timestamptz;
begin
  select * into pay from public.pro_payments where id = p_id and applied_at is null for update;
  if not found then return null; end if;
  select id into pid from public.league_players where lower(wallet) = pay.wallet order by created_at limit 1;
  if pid is null then return null; end if;                  -- that wallet hasn't signed in yet: try again next run
  price := (select value::numeric from public.league_config where key = 'pro_price_usd');
  per := (select value::numeric from public.league_config where key = 'pro_days');
  if not (price > 0 and per > 0) then return null; end if;
  d := round(pay.usd / price * per, 4);
  update public.league_players set pro_until = greatest(coalesce(pro_until, now()), now()) + make_interval(secs => (d * 86400)::double precision)
    where id = pid returning pro_until into until;
  update public.pro_payments set player = pid, days = d, applied_at = now() where id = p_id;
  return json_build_object('player', pid, 'days', d, 'pro_until', until);
end $$;
revoke all on function public.pro_apply(text) from public, anon, authenticated;

-- The offer (public): price, address and which features need Pro.
create or replace function public.pro_info()
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'address', (select value from public.league_config where key = 'tip_address'),
    'price_usd', (select value::numeric from public.league_config where key = 'pro_price_usd'),
    'days', (select value::numeric from public.league_config where key = 'pro_days'),
    'since', (select value from public.league_config where key = 'pro_since'),
    'features', coalesce((select string_to_array(nullif(value, ''), ',') from public.league_config where key = 'pro_features'), '{}'::text[]));
$$;
revoke all on function public.pro_info() from public;
grant execute on function public.pro_info() to anon, authenticated;

-- Your own status: Pro until when, the wallet your payments must come from, and your payments.
create or replace function public.pro_status()
returns json language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); p public.league_players%rowtype;
begin
  if uid is null then return json_build_object('signed_in', false); end if;
  select * into p from public.league_players where id = uid;
  return json_build_object('signed_in', true, 'player', p.id is not null, 'verified', coalesce(p.verified, false), 'wallet', p.wallet,
    'pro_until', p.pro_until, 'pro', p.pro_until is not null and p.pro_until > now(),
    'payments', coalesce((select json_agg(x order by x.paid_at desc) from (select tx, sym, amount, usd, days, paid_at from public.pro_payments where player = uid order by paid_at desc limit 20) x), '[]'::json));
end $$;
revoke all on function public.pro_status() from public, anon;
grant execute on function public.pro_status() to authenticated;

-- Check for payments every 5 minutes.
select cron.unschedule(jobid) from cron.job where jobname = 'pro-check';
select cron.schedule('pro-check', '*/5 * * * *', $job$
  select net.http_post(
    url := 'https://ovvexhtjxuyduuizdaic.supabase.co/functions/v1/pro-check',
    headers := jsonb_build_object('content-type', 'application/json',
                                  'x-league-cron', (select value from public.league_config where key = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000);
$job$);
