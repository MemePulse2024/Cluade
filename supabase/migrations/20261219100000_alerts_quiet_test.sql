-- Alerts (PUL-45): quiet hours and a "send me a test alert" button.
--   • quiet hours live in each device's alert choices (prefs.quiet): no alerts between `from` and `to` o'clock on the
--     device's own clock (tz = its offset from UTC in minutes). Stops can still come through (urgent). Anything held
--     back waits in public.alert_held and arrives as one summary when the quiet hours end.
--   • test_at: when this device last asked for a test alert (at most one a minute).
-- Same rules as before: no accounts; only the server's functions touch these tables.

alter table public.alert_devices add column if not exists test_at timestamptz;

create table if not exists public.alert_held (
  id      bigint generated always as identity primary key,
  device  uuid not null references public.alert_devices(id) on delete cascade,
  title   text not null,
  body    text not null default '',
  url     text,
  at      timestamptz not null default now()
);
create index if not exists alert_held_device on public.alert_held (device);
alter table public.alert_held enable row level security;   -- no policies: only the server (service role) reads or writes
revoke all on public.alert_held from anon, authenticated;

-- The device's choices, cleaned and filled in (same as before, plus quiet hours).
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
    'trade', out_t,
    'whale', jsonb_build_object('on', coalesce(jsonb_typeof(w->'on') = 'boolean' and (w->>'on')::boolean, false),
                                'min_usd', greatest(1000, least(10000000, round(num))), 'tokens', toks),
    'quiet', jsonb_build_object('on', coalesce(jsonb_typeof(q->'on') = 'boolean' and (q->>'on')::boolean, false),
                                'from', hr_from, 'to', hr_to, 'tz', tz,
                                'urgent', case when jsonb_typeof(q->'urgent') = 'boolean' then (q->>'urgent')::boolean else true end));
end $$;
revoke all on function public.alerts_prefs_clean(jsonb) from public, anon, authenticated;
