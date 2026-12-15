-- =========================================================================
-- Autopilot trades on Telegram / phone: an alerts device can be linked to the person's Paper League account
-- (the app does it when both are on the same device). Each Autopilot trade is then sent to that device, unless
-- they switch "autopilot" off in their alert choices. The bot's /autopilot shows its holdings and recent trades.
-- =========================================================================
alter table public.alert_devices add column if not exists league_player uuid references public.league_players (id) on delete set null;
create index if not exists alert_devices_league on public.alert_devices (league_player) where league_player is not null;

-- Link this alerts device to the signed-in League player (needs both: the device key, and the League sign-in).
create or replace function public.alerts_link_league(p_secret text)
returns json language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); dev uuid;
begin
  if uid is null then raise exception 'Sign in to the League first'; end if;
  if not exists (select 1 from public.league_players where id = uid) then raise exception 'Pick a League name first'; end if;
  update public.alert_devices set league_player = uid, last_seen = now() where secret_hash = public.alerts_hash(p_secret) returning id into dev;
  if dev is null then raise exception 'Unknown device'; end if;
  return json_build_object('league', true);
end $$;
revoke all on function public.alerts_link_league(text) from public, anon;
grant execute on function public.alerts_link_league(text) to authenticated;

-- Choices: add "autopilot" (on unless switched off).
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
    'autopilot', case when jsonb_typeof(p->'autopilot') = 'boolean' then (p->>'autopilot')::boolean else true end,
    'trade', out_t,
    'whale', jsonb_build_object('on', coalesce(jsonb_typeof(w->'on') = 'boolean' and (w->>'on')::boolean, false),
                                'min_usd', greatest(1000, least(10000000, round(num))), 'tokens', toks));
end $$;
revoke all on function public.alerts_prefs_clean(jsonb) from public, anon, authenticated;

-- Status also says whether this device is linked to a League account.
create or replace function public.alerts_status(p_secret text)
returns json language plpgsql security definer set search_path = '' as $$
declare d public.alert_devices%rowtype;
begin
  select * into d from public.alert_devices where secret_hash = public.alerts_hash(p_secret);
  if d.id is null then return json_build_object('known', false); end if;
  return json_build_object('known', true, 'push', d.push_endpoint is not null, 'telegram', d.tg_chat_id is not null, 'shield', d.shield_alerts,
    'league', d.league_player is not null,
    'prefs', public.alerts_prefs_clean(d.prefs),
    'fired', coalesce((select json_agg(json_build_object('id', client_id, 'at', fired_at, 'px', fired_px)) from public.alert_rules where device = d.id and fired_at is not null and fired_at > now() - interval '30 days'), '[]'::json),
    'trades', coalesce((select json_agg(json_build_object('id', client_id, 'fired', fired)) from public.alert_trades where device = d.id and fired <> '{}'::jsonb), '[]'::json));
end $$;
