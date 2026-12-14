-- =========================================================================
-- Alerts that reach people when PulseSignal is closed: phone notifications (web push) and Telegram.
-- No accounts: each device holds a random secret (kept only on the device; the database stores its SHA-256)
-- and every change goes through these functions, which check that secret. Nobody can read these tables directly.
-- =========================================================================
create table if not exists public.alert_devices (
  id            uuid primary key default gen_random_uuid(),
  secret_hash   text not null unique,
  push_endpoint text,
  push_p256dh   text,
  push_auth     text,
  tg_chat_id    bigint,
  tg_code       text unique,
  tg_code_at    timestamptz,
  shield_alerts boolean not null default true,
  failures      int not null default 0,
  created_at    timestamptz not null default now(),
  last_seen     timestamptz not null default now()
);
create table if not exists public.alert_rules (
  device     uuid not null references public.alert_devices (id) on delete cascade,
  client_id  text not null check (length(client_id) between 1 and 40),
  token      text not null check (token ~ '^0x[0-9a-f]{40}$'),
  sym        text not null check (length(sym) between 1 and 20),
  dir        text not null check (dir in ('above', 'below')),
  usd        numeric not null check (usd > 0),
  created_at timestamptz not null default now(),
  fired_at   timestamptz,
  fired_px   numeric,
  primary key (device, client_id)
);
create index if not exists alert_rules_active on public.alert_rules (token) where fired_at is null;
alter table public.alert_devices enable row level security;
alter table public.alert_rules enable row level security;
revoke all on public.alert_devices, public.alert_rules from anon, authenticated;

create or replace function public.alerts_hash(p_secret text) returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(convert_to(coalesce(p_secret, ''), 'utf8'), 'sha256'), 'hex')
$$;
revoke all on function public.alerts_hash(text) from public, anon, authenticated;

-- Register (or update) this device. p_secret: at least 32 random characters, made on the device.
create or replace function public.alerts_register(p_secret text, p_endpoint text default null, p_p256dh text default null, p_auth text default null, p_shield boolean default null)
returns json language plpgsql security definer set search_path = '' as $$
declare d public.alert_devices%rowtype;
begin
  if length(coalesce(p_secret, '')) < 32 then raise exception 'Bad device key'; end if;
  if p_endpoint is not null and (p_endpoint !~ '^https://' or length(p_endpoint) > 1000) then raise exception 'Bad push address'; end if;
  insert into public.alert_devices (secret_hash) values (public.alerts_hash(p_secret))
    on conflict (secret_hash) do update set last_seen = now()
    returning * into d;
  update public.alert_devices set
      push_endpoint = coalesce(p_endpoint, push_endpoint), push_p256dh = coalesce(p_p256dh, push_p256dh),
      push_auth = coalesce(p_auth, push_auth), shield_alerts = coalesce(p_shield, shield_alerts),
      failures = case when p_endpoint is not null then 0 else failures end
    where id = d.id returning * into d;
  return json_build_object('push', d.push_endpoint is not null, 'telegram', d.tg_chat_id is not null, 'shield', d.shield_alerts);
end $$;

-- Replace this device's waiting alerts with the given list (max 30). Alerts that already rang are kept for status.
create or replace function public.alerts_sync(p_secret text, p_alerts jsonb)
returns json language plpgsql security definer set search_path = '' as $$
declare dev uuid; n int;
begin
  select id into dev from public.alert_devices where secret_hash = public.alerts_hash(p_secret);
  if dev is null then raise exception 'Unknown device'; end if;
  if jsonb_typeof(p_alerts) <> 'array' or jsonb_array_length(p_alerts) > 30 then raise exception 'Up to 30 alerts'; end if;
  delete from public.alert_rules r where r.device = dev and r.fired_at is null
    and not exists (select 1 from jsonb_array_elements(p_alerts) a where a->>'id' = r.client_id);
  insert into public.alert_rules (device, client_id, token, sym, dir, usd)
    select dev, a->>'id', lower(a->>'t'), left(a->>'sym', 20), a->>'dir', (a->>'usd')::numeric from jsonb_array_elements(p_alerts) a
    on conflict (device, client_id) do update set token = excluded.token, sym = excluded.sym, dir = excluded.dir, usd = excluded.usd, fired_at = null, fired_px = null;
  update public.alert_devices set last_seen = now() where id = dev;
  select count(*) into n from public.alert_rules where device = dev and fired_at is null;
  return json_build_object('waiting', n);
end $$;

-- Which of this device's alerts have rung on the server (so the app can show them as "rang").
create or replace function public.alerts_status(p_secret text)
returns json language plpgsql security definer set search_path = '' as $$
declare dev uuid; d public.alert_devices%rowtype;
begin
  select * into d from public.alert_devices where secret_hash = public.alerts_hash(p_secret);
  if d.id is null then return json_build_object('known', false); end if;
  return json_build_object('known', true, 'push', d.push_endpoint is not null, 'telegram', d.tg_chat_id is not null, 'shield', d.shield_alerts,
    'fired', coalesce((select json_agg(json_build_object('id', client_id, 'at', fired_at, 'px', fired_px)) from public.alert_rules where device = d.id and fired_at is not null and fired_at > now() - interval '30 days'), '[]'::json));
end $$;

-- Turn this device's server alerts off completely (forgets the device, its alerts and its Telegram link).
create or replace function public.alerts_forget(p_secret text)
returns void language sql security definer set search_path = '' as $$
  delete from public.alert_devices where secret_hash = public.alerts_hash(p_secret)
$$;

-- A short one-time code to link Telegram (valid 30 minutes): the bot receives "/start <code>".
create or replace function public.alerts_tg_code(p_secret text)
returns text language plpgsql security definer set search_path = '' as $$
declare dev uuid; c text;
begin
  select id into dev from public.alert_devices where secret_hash = public.alerts_hash(p_secret);
  if dev is null then raise exception 'Unknown device'; end if;
  c := upper(substr(encode(extensions.gen_random_bytes(8), 'hex'), 1, 10));
  update public.alert_devices set tg_code = c, tg_code_at = now() where id = dev;
  return c;
end $$;

-- The public half of the push key pair (the private half never leaves the database / Edge Functions).
create or replace function public.alerts_vapid_public()
returns text language sql stable security definer set search_path = '' as $$
  select value from public.league_config where key = 'vapid_public'
$$;

revoke all on function public.alerts_register(text, text, text, text, boolean), public.alerts_sync(text, jsonb), public.alerts_status(text),
  public.alerts_forget(text), public.alerts_tg_code(text), public.alerts_vapid_public() from public;
grant execute on function public.alerts_register(text, text, text, text, boolean), public.alerts_sync(text, jsonb), public.alerts_status(text),
  public.alerts_forget(text), public.alerts_tg_code(text), public.alerts_vapid_public() to anon, authenticated;

-- Check price alerts every 5 minutes.
select cron.unschedule(jobid) from cron.job where jobname = 'alerts-check';
select cron.schedule('alerts-check', '*/5 * * * *', $job$
  select net.http_post(
    url := 'https://ovvexhtjxuyduuizdaic.supabase.co/functions/v1/alerts-check',
    headers := jsonb_build_object('content-type', 'application/json',
                                  'x-league-cron', (select value from public.league_config where key = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000);
$job$);

-- The Telegram bot's username (set once the bot is connected), so the app can link to it. Null until then.
create or replace function public.alerts_tg_bot()
returns text language sql stable security definer set search_path = '' as $$
  select value from public.league_config where key = 'tg_bot'
$$;
revoke all on function public.alerts_tg_bot() from public;
grant execute on function public.alerts_tg_bot() to anon, authenticated;
