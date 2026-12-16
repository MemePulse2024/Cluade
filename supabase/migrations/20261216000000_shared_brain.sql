-- =========================================================================
-- Shared brain: every PulseSignal device shares the best rules it found, and every device starts its next round
-- of learning from the community's best. One AI that learns from everyone.
-- Safety: a shared rule never skips the test. Each device re-checks it on its own candles (it only seeds the final
-- search; the unseen-data scores are always the device's own), so a fake or lucky upload simply loses.
-- Nothing personal is stored: a device is a random id, kept only as a SHA-256 fingerprint.
-- =========================================================================
create table if not exists public.brain_models (
  pk         text not null check (pk ~ '^0x[0-9a-f]{40}_0x[0-9a-f]{40}_(15m|1h|4h|1D)$'),
  gkey       text not null check (length(gkey) between 3 and 400),
  genome     jsonb not null check (jsonb_typeof(genome) = 'object' and pg_column_size(genome) < 4000),
  rule       text not null check (length(rule) between 1 and 40),
  engine     int not null,
  exp_r      numeric not null,        -- reported unseen-data expectancy (R per trade), averaged over the devices that found it
  pf         numeric not null,
  n          int not null,            -- unseen-data trades behind it
  p_edge     numeric not null,
  confirms   int not null default 1,  -- how many different devices found this same rule
  devices    text[] not null default '{}',
  first_at   timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  primary key (pk, gkey)
);
create index if not exists brain_models_pk on public.brain_models (pk);
create table if not exists public.brain_devices (
  device   text primary key,          -- SHA-256 of the device's random id
  first_at timestamptz not null default now(),
  last_at  timestamptz not null default now(),
  submits  int not null default 0
);
create table if not exists public.brain_submits (
  device text not null, pk text not null, at timestamptz not null default now(),
  primary key (device, pk)
);
alter table public.brain_models enable row level security;
alter table public.brain_devices enable row level security;
alter table public.brain_submits enable row level security;
revoke all on public.brain_models, public.brain_devices, public.brain_submits from anon, authenticated;
drop policy if exists "shared brain is public" on public.brain_models;
create policy "shared brain is public" on public.brain_models for select to anon, authenticated using (true);
grant select (pk, gkey, genome, rule, engine, exp_r, pf, n, p_edge, confirms, first_at, last_at) on public.brain_models to anon, authenticated;

-- A device shares its champion for one pair/timeframe (at most once an hour per pair). Keeps the best 8 per pair.
create or replace function public.brain_submit(p_device text, p_pk text, p_gkey text, p_genome jsonb, p_m jsonb)
returns json language plpgsql security definer set search_path = '' as $$
declare dev text; ok_pk boolean; e numeric; pf numeric; n int; pe numeric; eng int; r public.brain_models%rowtype;
begin
  if length(coalesce(p_device, '')) < 16 then raise exception 'Bad device id'; end if;
  dev := encode(extensions.digest(convert_to(p_device, 'utf8'), 'sha256'), 'hex');
  ok_pk := p_pk ~ '^0x[0-9a-f]{40}_0x[0-9a-f]{40}_(15m|1h|4h|1D)$';
  if not ok_pk then raise exception 'Bad pair'; end if;
  if jsonb_typeof(p_genome) <> 'object' or pg_column_size(p_genome) >= 4000 or length(coalesce(p_genome->>'rule', '')) not between 1 and 40 then raise exception 'Bad rule'; end if;
  if exists (select 1 from public.brain_submits where device = dev and pk = p_pk and at > now() - interval '1 hour') then
    return json_build_object('ok', false, 'why', 'too soon');
  end if;
  e  := greatest(-5, least(5, coalesce((p_m->>'expR')::numeric, 0)));
  pf := greatest(0, least(50, coalesce((p_m->>'pf')::numeric, 0)));
  n  := greatest(0, least(100000, coalesce((p_m->>'n')::int, 0)));
  pe := greatest(0, least(1, coalesce((p_m->>'pEdge')::numeric, 0)));
  eng := coalesce((p_m->>'engine')::int, 0);
  if n < 6 then return json_build_object('ok', false, 'why', 'too few unseen-data trades'); end if;
  insert into public.brain_submits (device, pk, at) values (dev, p_pk, now()) on conflict (device, pk) do update set at = now();
  insert into public.brain_devices (device) values (dev) on conflict (device) do update set last_at = now(), submits = public.brain_devices.submits + 1;
  insert into public.brain_models as m (pk, gkey, genome, rule, engine, exp_r, pf, n, p_edge, devices)
    values (p_pk, left(p_gkey, 400), p_genome, p_genome->>'rule', eng, e, pf, n, pe, array[dev])
    on conflict (pk, gkey) do update set
      -- a different device finding the same rule confirms it (its numbers are averaged in); the same device just refreshes it
      exp_r = case when dev = any (m.devices) then m.exp_r else (m.exp_r * m.confirms + excluded.exp_r) / (m.confirms + 1) end,
      pf    = case when dev = any (m.devices) then m.pf    else (m.pf * m.confirms + excluded.pf) / (m.confirms + 1) end,
      n     = greatest(m.n, excluded.n), p_edge = greatest(m.p_edge, excluded.p_edge), engine = greatest(m.engine, excluded.engine),
      confirms = case when dev = any (m.devices) then m.confirms else m.confirms + 1 end,
      devices = case when dev = any (m.devices) then m.devices else (m.devices || dev)[greatest(1, cardinality(m.devices) - 18):] end,
      last_at = now()
    returning * into r;
  -- keep the 8 strongest rules per pair (unseen-data expectancy, weighted by trades and by independent confirmations)
  delete from public.brain_models x where x.pk = p_pk and x.gkey not in (
    select y.gkey from public.brain_models y where y.pk = p_pk
    order by y.exp_r * sqrt(least(y.n, 60)) * (1 + 0.25 * least(y.confirms, 8)) desc, y.last_at desc limit 8);
  return json_build_object('ok', true, 'confirms', r.confirms);
end $$;
revoke all on function public.brain_submit(text, text, text, jsonb, jsonb) from public;
grant execute on function public.brain_submit(text, text, text, jsonb, jsonb) to anon, authenticated;

-- The shared brain at a glance (same for everyone).
create or replace function public.brain_summary()
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'devices', (select count(*) from public.brain_devices),
    'active_7d', (select count(*) from public.brain_devices where last_at > now() - interval '7 days'),
    'models', (select count(*) from public.brain_models),
    'pairs', (select count(distinct pk) from public.brain_models),
    'confirmed', (select count(*) from public.brain_models where confirms >= 2),
    'since', (select min(first_at) from public.brain_devices),
    'updated', (select max(last_at) from public.brain_models))
$$;
revoke all on function public.brain_summary() from public;
grant execute on function public.brain_summary() to anon, authenticated;
