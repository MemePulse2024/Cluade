-- =========================================================================
-- 1. An alert that rang could ring a second time. The app sends its whole list whenever it changes; if one had rung on the server and the app
--    hadn't heard yet (it asks once a minute), adding another alert set the old one going again. Now a rung one stays rung.
-- 2. A new choice, off unless the person turns it on: 'liq', "money leaving a token" (alerts-check: moneyLeft).
-- Same functions as before otherwise (alerts_sync from 20261214230000, alerts_prefs_clean from 20261220180000). No table changes.
-- =========================================================================
create or replace function public.alerts_sync(p_secret text, p_alerts jsonb)
returns json language plpgsql security definer set search_path = '' as $$
declare dev uuid; n int;
begin
  select id into dev from public.alert_devices where secret_hash = public.alerts_hash(p_secret);
  if dev is null then raise exception 'Unknown device'; end if;
  if jsonb_typeof(p_alerts) <> 'array' or jsonb_array_length(p_alerts) > 30 then raise exception 'Up to 30 alerts'; end if;
  delete from public.alert_rules r where r.device = dev and r.fired_at is null
    and not exists (select 1 from jsonb_array_elements(p_alerts) a where a->>'id' = r.client_id);
  insert into public.alert_rules as r (device, client_id, token, sym, dir, usd)
    select dev, a->>'id', lower(a->>'t'), left(a->>'sym', 20), a->>'dir', (a->>'usd')::numeric from jsonb_array_elements(p_alerts) a
    on conflict (device, client_id) do update set token = excluded.token, sym = excluded.sym, dir = excluded.dir, usd = excluded.usd, fired_at = null, fired_px = null
      where r.fired_at is null;   -- one that has rung stays rung ("Set again" in the app makes a new id)
  update public.alert_devices set last_seen = now() where id = dev;
  select count(*) into n from public.alert_rules where device = dev and fired_at is null;
  return json_build_object('waiting', n);
end $$;

create or replace function public.alerts_prefs_clean(p jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare t jsonb := coalesce(p->'trade', '{}'::jsonb); w jsonb := coalesce(p->'whale', '{}'::jsonb); q jsonb := coalesce(p->'quiet', '{}'::jsonb); toks jsonb;
  b text; out_t jsonb := '{}'::jsonb; num numeric;
  hr_from int; hr_to int; tz int;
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
  hr_from := case when jsonb_typeof(q->'from') = 'number' then greatest(0, least(23, floor((q->>'from')::numeric)::int)) else 22 end;
  hr_to   := case when jsonb_typeof(q->'to') = 'number' then greatest(0, least(23, floor((q->>'to')::numeric)::int)) else 7 end;
  tz      := case when jsonb_typeof(q->'tz') = 'number' then greatest(-840, least(840, round((q->>'tz')::numeric)::int)) else 0 end;
  return jsonb_build_object(
    'price', case when jsonb_typeof(p->'price') = 'boolean' then (p->>'price')::boolean else true end,
    'autopilot', case when jsonb_typeof(p->'autopilot') = 'boolean' then (p->>'autopilot')::boolean else true end,
    'headsup', case when jsonb_typeof(p->'headsup') = 'boolean' then (p->>'headsup')::boolean else true end,
    'morning', coalesce(jsonb_typeof(p->'morning') = 'boolean' and (p->>'morning')::boolean, false),
    'liq', coalesce(jsonb_typeof(p->'liq') = 'boolean' and (p->>'liq')::boolean, false),
    'trade', out_t,
    'whale', jsonb_build_object('on', coalesce(jsonb_typeof(w->'on') = 'boolean' and (w->>'on')::boolean, false),
                                'min_usd', greatest(1000, least(10000000, round(num))), 'tokens', toks,
                                'daily', coalesce(jsonb_typeof(w->'daily') = 'boolean' and (w->>'daily')::boolean, false)),
    'quiet', jsonb_build_object('on', coalesce(jsonb_typeof(q->'on') = 'boolean' and (q->>'on')::boolean, false),
                                'from', hr_from, 'to', hr_to, 'tz', tz,
                                'urgent', case when jsonb_typeof(q->'urgent') = 'boolean' then (q->>'urgent')::boolean else true end));
end $$;
revoke all on function public.alerts_prefs_clean(jsonb) from public, anon, authenticated;
