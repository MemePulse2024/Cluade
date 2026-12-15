-- =========================================================================
-- More alerts when PulseSignal is closed, each one switchable by the person:
--   • trade alerts: the trades you track in "My Trades" (entry, TP1, TP2, stop, back to entry, nearing the stop,
--     max hold time), and buy-order plans waiting for their entry price;
--   • whale alerts: big swaps on the tokens you pick, above the size you pick;
--   • a switch for price alerts (Trend Shield already has one: alert_devices.shield_alerts).
-- Same rules as before: no accounts, everything goes through functions that check the device's secret.
-- =========================================================================
alter table public.alert_devices add column if not exists prefs jsonb not null default '{}'::jsonb;

create table if not exists public.alert_trades (
  device     uuid not null references public.alert_devices (id) on delete cascade,
  client_id  text not null check (length(client_id) between 1 and 60),
  kind       text not null check (kind in ('open', 'plan')),
  token      text not null check (token ~ '^0x[0-9a-f]{40}$'),
  quote      text check (quote ~ '^0x[0-9a-f]{40}$'),          -- null = priced in US dollars
  sym        text not null check (length(sym) between 1 and 30),
  entry      numeric not null check (entry > 0),
  stop       numeric check (stop >= 0),
  tp1        numeric check (tp1 > 0),
  tp2        numeric check (tp2 > 0),
  tp1_done   boolean not null default false,
  deadline   timestamptz,
  fired      jsonb not null default '{}'::jsonb,                -- which alerts have been sent: {"tp1": "<time>", ...}
  last_px    numeric,
  last_px_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (device, client_id)
);
alter table public.alert_trades enable row level security;
revoke all on public.alert_trades from anon, authenticated;

-- Big swaps already announced (so each one is sent once). Kept for two days.
create table if not exists public.whale_seen (
  id text primary key,
  at timestamptz not null default now()
);
alter table public.whale_seen enable row level security;
revoke all on public.whale_seen from anon, authenticated;

-- The person's choices, cleaned up: unknown keys dropped, numbers kept in sensible ranges, defaults filled in.
create or replace function public.alerts_prefs_clean(p jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare t jsonb := coalesce(p->'trade', '{}'::jsonb); w jsonb := coalesce(p->'whale', '{}'::jsonb); toks jsonb;
  b text; out_t jsonb := '{}'::jsonb; num numeric;
begin
  foreach b in array array['entry', 'tp1', 'tp2', 'stop', 'be', 'time', 'near'] loop
    out_t := out_t || jsonb_build_object(b, case when jsonb_typeof(t->b) = 'boolean' then (t->>b)::boolean else b <> 'near' end);
  end loop;
  num := case when jsonb_typeof(t->'near_pct') = 'number' then (t->>'near_pct')::numeric else 3 end;
  out_t := out_t || jsonb_build_object('near_pct', greatest(0.5, least(20, num)));
  select coalesce(jsonb_agg(jsonb_build_object('t', lower(x->>'t'), 'sym', left(coalesce(x->>'sym', '?'), 20))), '[]'::jsonb) into toks
    from (select x from jsonb_array_elements(case when jsonb_typeof(w->'tokens') = 'array' then w->'tokens' else '[]'::jsonb end) x
          where lower(x->>'t') ~ '^0x[0-9a-f]{40}$' limit 12) s;
  num := case when jsonb_typeof(w->'min_usd') = 'number' then (w->>'min_usd')::numeric else 25000 end;
  return jsonb_build_object(
    'price', case when jsonb_typeof(p->'price') = 'boolean' then (p->>'price')::boolean else true end,
    'trade', out_t,
    'whale', jsonb_build_object('on', coalesce(jsonb_typeof(w->'on') = 'boolean' and (w->>'on')::boolean, false),
                                'min_usd', greatest(1000, least(10000000, round(num))), 'tokens', toks));
end $$;
revoke all on function public.alerts_prefs_clean(jsonb) from public, anon, authenticated;

-- Save this device's choices. Returns them as stored.
create or replace function public.alerts_prefs(p_secret text, p_prefs jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare dev uuid; c jsonb := public.alerts_prefs_clean(p_prefs);
begin
  select id into dev from public.alert_devices where secret_hash = public.alerts_hash(p_secret);
  if dev is null then raise exception 'Unknown device'; end if;
  update public.alert_devices set prefs = c, last_seen = now() where id = dev;
  return c;
end $$;

-- Replace this device's tracked trades with the given list (max 20).
-- Items: {id, kind: open|plan, t, q (quote token, or null for US dollars), sym, entry, stop, tp1, tp2, tp1_done, deadline (ms), fired: {key: true}}
-- Alerts already sent stay sent; if the stop is moved, the stop-related alerts can ring again for the new level.
create or replace function public.alerts_sync_trades(p_secret text, p_trades jsonb)
returns json language plpgsql security definer set search_path = '' as $$
declare dev uuid; n int;
begin
  select id into dev from public.alert_devices where secret_hash = public.alerts_hash(p_secret);
  if dev is null then raise exception 'Unknown device'; end if;
  if jsonb_typeof(p_trades) <> 'array' or jsonb_array_length(p_trades) > 20 then raise exception 'Up to 20 trades'; end if;
  delete from public.alert_trades r where r.device = dev
    and not exists (select 1 from jsonb_array_elements(p_trades) a where a->>'id' = r.client_id);
  insert into public.alert_trades as r (device, client_id, kind, token, quote, sym, entry, stop, tp1, tp2, tp1_done, deadline, fired)
    select dev, a->>'id', a->>'kind', lower(a->>'t'), nullif(lower(coalesce(a->>'q', '')), ''), left(a->>'sym', 30),
           (a->>'entry')::numeric, nullif((a->>'stop')::numeric, 0), nullif((a->>'tp1')::numeric, 0), nullif((a->>'tp2')::numeric, 0),
           coalesce((a->>'tp1_done')::boolean, false),
           case when jsonb_typeof(a->'deadline') = 'number' then to_timestamp((a->>'deadline')::numeric / 1000) end,
           coalesce((select jsonb_object_agg(k, to_jsonb(now())) from jsonb_object_keys(case when jsonb_typeof(a->'fired') = 'object' then a->'fired' else '{}'::jsonb end) k), '{}'::jsonb)
      from jsonb_array_elements(p_trades) a
    on conflict (device, client_id) do update set kind = excluded.kind, token = excluded.token, quote = excluded.quote, sym = excluded.sym,
      entry = excluded.entry, stop = excluded.stop, tp1 = excluded.tp1, tp2 = excluded.tp2, tp1_done = excluded.tp1_done, deadline = excluded.deadline,
      fired = (case when r.stop is distinct from excluded.stop then r.fired - 'stop' - 'be' - 'near' else r.fired end) || excluded.fired;
  update public.alert_devices set last_seen = now() where id = dev;
  select count(*) into n from public.alert_trades where device = dev;
  return json_build_object('trades', n);
end $$;

-- Status now also returns the choices and which trade alerts the server has sent.
create or replace function public.alerts_status(p_secret text)
returns json language plpgsql security definer set search_path = '' as $$
declare d public.alert_devices%rowtype;
begin
  select * into d from public.alert_devices where secret_hash = public.alerts_hash(p_secret);
  if d.id is null then return json_build_object('known', false); end if;
  return json_build_object('known', true, 'push', d.push_endpoint is not null, 'telegram', d.tg_chat_id is not null, 'shield', d.shield_alerts,
    'prefs', public.alerts_prefs_clean(d.prefs),
    'fired', coalesce((select json_agg(json_build_object('id', client_id, 'at', fired_at, 'px', fired_px)) from public.alert_rules where device = d.id and fired_at is not null and fired_at > now() - interval '30 days'), '[]'::json),
    'trades', coalesce((select json_agg(json_build_object('id', client_id, 'fired', fired)) from public.alert_trades where device = d.id and fired <> '{}'::jsonb), '[]'::json));
end $$;

revoke all on function public.alerts_prefs(text, jsonb), public.alerts_sync_trades(text, jsonb) from public;
grant execute on function public.alerts_prefs(text, jsonb), public.alerts_sync_trades(text, jsonb) to anon, authenticated;
