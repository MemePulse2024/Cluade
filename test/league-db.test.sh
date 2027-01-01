#!/usr/bin/env bash
# Runs the Paper League database setup on a throwaway local Postgres and checks the rules hold.
# Needs Postgres 15+ installed (initdb/pg_ctl). Usage: bash test/league-db.test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
export PATH="$BIN:$PATH"
DIR="$(mktemp -d)"; PORT=$((55000 + $$ % 900))   # its own port: two runs at once must not meet
chown postgres "$DIR" 2>/dev/null || true
as_pg() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
as_pg "$BIN/initdb -D $DIR/db -A trust -U postgres >/dev/null"
as_pg "$BIN/pg_ctl -D $DIR/db -o '-p $PORT -k $DIR' -l $DIR/log start >/dev/null"
trap 'as_pg "$BIN/pg_ctl -D $DIR/db stop -m fast >/dev/null"; rm -rf "$DIR"' EXIT
PSQL="env PGOPTIONS=-cclient_min_messages=warning psql -h $DIR -p $PORT -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X"

# Stand-ins for what Supabase provides: roles, auth.users and auth.uid() (reads the signed-in user id).
$PSQL <<'SQL'
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create table auth.users (id uuid primary key, is_anonymous boolean not null default true);
create table auth.identities (user_id uuid, provider text, provider_id text, identity_data jsonb);
create schema extensions; create extension pgcrypto schema extensions;
create schema cron; create table cron.job (jobid serial primary key, jobname text, schedule text, command text, active boolean not null default true);
create table cron.job_run_details (jobid int, status text, start_time timestamptz);
create schema storage; create table storage.buckets (id text primary key, name text, public boolean);
create schema net; create table net._http_response (id serial primary key, status_code int, content text, created timestamptz default now());
create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job (jobname, schedule, command) values (n, s, c) returning jobid::bigint $$;
create function cron.unschedule(id int) returns boolean language sql as $$ delete from cron.job where jobid = id returning true $$;
create function cron.alter_job(job_id bigint, schedule text default null, command text default null, database text default null, username text default null, active boolean default null) returns void language sql as $$ update cron.job set schedule = coalesce(alter_job.schedule, cron.job.schedule) where jobid = job_id $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
insert into auth.users values ('11111111-1111-1111-1111-111111111111'), ('22222222-2222-2222-2222-222222222222');
SQL
$PSQL -f "$ROOT/supabase/migrations/20261214000000_paper_league.sql"
$PSQL -f "$ROOT/supabase/migrations/20261214000000_paper_league.sql"   # running it twice must be safe
for m in $(ls "$ROOT"/supabase/migrations/*.sql | sort | tail -n +2); do   # every later migration, twice (must be re-runnable)
  for k in 1 2; do grep -v "create extension if not exists pg_\(cron\|net\)" "$m" | $PSQL -f -; done
done
echo "  ✔ setup runs (and re-runs) cleanly"

A=11111111-1111-1111-1111-111111111111; B=22222222-2222-2222-2222-222222222222
PLSX=0x95b303987a60c71504d99aa1b13b4da07b0790ab; HEX=0x2b591e99afe9f32eaa6214f7b7629768c40eeb39
as() { local who=$1; shift; $PSQL -tA -c "set role authenticated; set request.jwt.claim.sub = '$who'; $*" 2>&1; }
anon() { $PSQL -tA -c "set role anon; $*" 2>&1; }
ok() { echo "  ✔ $1"; }
fail() { echo "  ✘ $1: $2"; exit 1; }
expect_err() { local out; out=$(as "$@") && fail "should have been refused" "$out" || true; echo "$out"; }

out=$(expect_err $A "select public.place_trade('$PLSX','buy',100,0.00003)"); [[ $out == *"Pick a name first"* ]] && ok "must pick a name before trading" || fail "no-name" "$out"
# Keep the UID policy test independent of the narrower column grant. Changes
# inside this connection roll back automatically after the expected refusal.
out=$($PSQL -tA -c "begin; grant insert(id) on public.league_players to authenticated; set role authenticated; set request.jwt.claim.sub = '$A'; insert into public.league_players(id,name) values ('$B','Bob'); rollback" 2>&1 || true)
[[ $out == *"row-level security"* ]] && ok "can't join as someone else" || fail "join policy" "$out"
out=$($PSQL -tA -c "select string_agg(column_name, ',' order by column_name) from information_schema.columns where table_schema='public' and table_name='league_players' and has_column_privilege('authenticated','public.league_players',column_name,'INSERT')")
[[ $out == name ]] && ok "only a display name can be supplied on signup" || fail "signup fields" "$out"
out=$($PSQL -tA -c "select count(*) from information_schema.table_privileges where grantee in ('anon','authenticated') and table_schema='public' and table_name in ('league_players','league_standings','league_tokens','league_trades','shield_log','trend_score_log','whale_reports') and privilege_type in ('TRUNCATE','TRIGGER','REFERENCES')")
[[ $out == 0 ]] && ok "clients have no table administration grants" || fail "client grants" "$out"
out=$($PSQL -tA -c "select not has_table_privilege('anon','public.league_trades','SELECT') and not has_table_privilege('authenticated','public.league_players','DELETE') and has_table_privilege('service_role','public.league_trades','SELECT') and has_table_privilege('service_role','public.league_trades','INSERT') and has_table_privilege('anon','public.whale_reports','SELECT')")
[[ $out == t ]] && ok "private trades, server access and public reports" || fail "role access" "$out"
out=$(expect_err $A "insert into public.league_players(name) values ('PulseSignal_Team')"); [[ $out == *"check constraint"* ]] && ok "official-looking names refused" || fail "name" "$out"
as $A "insert into public.league_players(name) values ('Alice')" >/dev/null && ok "Alice joins"
out=$(expect_err $B "insert into public.league_players(name) values ('alice')"); [[ $out == *"duplicate"* ]] && ok "names are unique (any case)" || fail "dup" "$out"
as $B "insert into public.league_players(name) values ('Bob_9')" >/dev/null

# Fresh market guard, inclusive edges and old quotes. Accepted probes are rolled back.
$PSQL -c "insert into public.live_now (sym, close_usd) values ('PLSX', 0.00003)"
for price in 0.00001499 0.00006001; do
  out=$(expect_err $A "select public.place_trade('$PLSX','buy',10,$price)")
  [[ $out == *"Price too far"* ]] && ok "reject outside fresh range $price" || fail "price guard" "$out"
done
for price in 0.000015 0.00006; do
  as $A "begin; select public.place_trade('$PLSX','buy',10,$price); rollback" >/dev/null || fail "inclusive edge" "$price"
done
$PSQL -c "update public.live_now set updated_at=now()-interval '3 hours' where sym='PLSX'"
as $A "begin; select public.place_trade('$PLSX','buy',10,0.0001); rollback" >/dev/null || fail "stale close"
$PSQL -c "delete from public.live_now where sym='PLSX'"
ok "price boundaries and expired reference"

out=$(as $A "select public.place_trade('$PLSX','buy',5000,0.00003)->>'cash'"); [[ $out == "5000" ]] && ok "buy \$5,000: cash left \$5,000" || fail "buy" "$out"
q=$(as $A "select qty from public.league_trades order by id desc limit 1"); python3 -c "assert abs($q - 5000*(1-0.0059)/0.00003) < 1e-6" && ok "tokens received = \$5,000 minus 0.59% costs at the price"
out=$(expect_err $A "select public.place_trade('$PLSX','buy',10,0.00003)"); [[ $out == *"Slow down"* ]] && ok "trades too quickly are refused" || fail "rate" "$out"
$PSQL -c "update public.league_trades set ts = ts - interval '1 minute'"
out=$(expect_err $A "select public.place_trade('$PLSX','buy',6000,0.00003)"); [[ $out == *"Not enough pretend cash"* ]] && ok "can't spend more than you have" || fail "overspend" "$out"
out=$(expect_err $A "select public.place_trade('$HEX','sell',1,0.004)"); [[ $out == *"don't hold"* ]] && ok "can't sell what you don't hold" || fail "short" "$out"
out=$(expect_err $A "select public.place_trade('0x0000000000000000000000000000000000000001','buy',10,1)"); [[ $out == *"isn't in the league"* ]] && ok "only league tokens" || fail "token" "$out"
out=$(expect_err $A "select public.place_trade('$PLSX','sell',1.5,0.00003)"); [[ $out == *"between 0 and 100% of"* ]] && ok "can't sell more than 100%" || fail "oversell" "$out"
out=$(as $A "select round((public.place_trade('$PLSX','sell',1,0.00004)->>'cash')::numeric, 2)"); exp=$(python3 -c "print(round(5000 + 5000*(1-0.0059)/0.00003*0.00004*(1-0.0059), 2))"); [[ $out == "$exp" ]] && ok "sell all at a higher price: cash \$$out (costs taken both ways)" || fail "sell" "$out vs $exp"
held=$(as $A "select sum(case side when 'buy' then qty else -qty end) from public.league_trades where token='$PLSX'"); [[ $held =~ ^0(\.0+)?$ ]] && ok "selling 100% leaves exactly nothing" || fail "dust" "$held"

out=$(expect_err $A "insert into public.league_trades(player,season,token,side,amount,qty,price,cash_delta) values ('$A','2026-12','$PLSX','sell',1,1,1,1000000)"); [[ $out == *"denied"* ]] && ok "can't write trades directly" || fail "direct insert" "$out"
out=$(expect_err $A "update public.league_trades set cash_delta = 1e9"); [[ $out == *"denied"* ]] && ok "can't edit trades" || fail "edit" "$out"
out=$(expect_err $A "insert into public.league_standings(season,player,name,equity,return_pct,max_dd_pct,trades,score,ranked) values ('2026-12','$A','Alice',1e9,1,0,9,1,true)"); [[ $out == *"denied"* ]] && ok "can't write the leaderboard" || fail "board" "$out"
out=$($PSQL -tA -c "select count(*) from information_schema.columns where table_name='league_standings' and column_name='curve'"); [[ $out == "1" ]] && ok "leaderboard has the month chart column" || fail "curve column" "$out"
out=$(as $B "select count(*) from public.league_trades"); [[ $out == "0" ]] && ok "players can't see each other's trades" || fail "privacy" "$out"
out=$(anon "select count(*) from public.league_players"); [[ $out == "2" ]] && ok "names are public" || fail "names" "$out"
out=$(expect_err $A "update public.league_players set id = '$B'"); [[ $out == *"denied"* ]] && ok "can only change your name" || fail "id change" "$out"
out=$(as $A "update public.league_players set name = 'Alice_2' returning name"); [[ $out == "Alice_2" ]] && ok "can rename yourself" || fail "rename" "$out"
out=$(as $A "update public.league_players set name = 'Hacked' where id = '$B' returning name"); [[ -z $out ]] && ok "can't rename others" || fail "rename other" "$out"
out=$(anon "select public.place_trade('$PLSX','buy',10,0.00003)") && fail "anon trade" "$out" || ok "signed-out visitors can't trade"

# ---- moving an anonymous account onto a wallet sign-in ----
W=33333333-3333-3333-3333-333333333333; X=44444444-4444-4444-4444-444444444444
$PSQL -c "insert into auth.users values ('$W', false), ('$X', false)"
n_before=$(as $A "select count(*) from public.league_trades")
out=$(expect_err $A "select * from public.league_transfers"); [[ $out == *"denied"* ]] && ok "transfer codes can't be read by anyone" || fail "codes readable" "$out"
code=$(as $A "select public.league_transfer_code()")
[[ ${#code} -ge 32 ]] && ok "a long random one-time code" || fail "code" "$code"
out=$(as $W "select public.league_claim('$code')->>'name'"); [[ $out == "Alice_2" ]] && ok "the wallet takes over the account (name kept)" || fail "claim" "$out"
out=$(as $W "select count(*) from public.league_trades"); [[ $out == "$n_before" ]] && ok "all $out trades moved with it" || fail "trades" "$out vs $n_before"
out=$(as $A "select count(*) from public.league_trades"); [[ $out == "0" ]] && ok "the old anonymous sign-in no longer owns them" || fail "old" "$out"
out=$(expect_err $X "select public.league_claim('$code')"); [[ $out == *"expired"* ]] && ok "a code works only once" || fail "reuse" "$out"
out=$(expect_err $X "select public.league_claim('not-a-real-code')"); [[ $out == *"expired"* ]] && ok "made-up codes are refused" || fail "fake" "$out"
code=$(as $B "select public.league_transfer_code()")
out=$(as $W "select public.league_claim('$code')->>'moved'"); [[ $out == "false" ]] && ok "a wallet that already plays keeps its own account" || fail "double" "$out"
out=$(as $B "select name from public.league_players where id = '$B'"); [[ $out == "Bob_9" ]] && ok "…and the other account is left untouched" || fail "untouched" "$out"
$PSQL -c "update public.league_transfers set created_at = now() - interval '11 minutes' where code = '$code'"
out=$(expect_err $X "select public.league_claim('$code')"); [[ $out == *"expired"* ]] && ok "codes expire after 10 minutes" || fail "expiry" "$out"
$PSQL -c "insert into auth.identities values ('$W', 'web3', 'web3:ethereum:0xAbCdEf0123456789aBcDeF0123456789AbCdEf01', '{}')"
out=$(as $W "select public.league_sync_me()->>'verified'"); v=$(as $W "select verified from public.league_players where id = '$W'"); [[ $out == "true" && $v == "t" ]] && ok "wallet sign-in marks the player verified" || fail "verify" "$out $v"
out=$($PSQL -tA -c "select wallet from public.league_players where id = '$W'"); [[ $out == "0xabcdef0123456789abcdef0123456789abcdef01" ]] && ok "the wallet address is recorded from the sign-in (for the supporter badge)" || fail "wallet" "$out"
out=$(expect_err $W "update public.league_players set supporter_since = now() where id = '$W'"); [[ $out == *"denied"* ]] && ok "nobody can give themselves the supporter badge" || fail "self-supporter" "$out"
out=$(anon "select wallet from public.league_players limit 1" || true); [[ $out == *"denied"* ]] && ok "wallet addresses are never public (names are)" || fail "wallet public" "$out"
out=$(as $B "select public.league_sync_me()->>'verified'"); [[ $out == "false" ]] && ok "anonymous players aren't verified" || fail "anon verify" "$out"
out=$(expect_err $B "update public.league_players set verified = true where id = '$B'"); [[ $out == *"denied"* ]] && ok "nobody can mark themselves verified" || fail "self-verify" "$out"
out=$(anon "select public.league_transfer_code()") && fail "anon code" "$out" || ok "signed-out visitors can't make codes"

# ---- Paper League Autopilot ----
$PSQL -c "insert into public.shield_log (day, sym, on_trend, n_days, close_usd, line_usd) values ('2026-12-14', 'PLSX', true, 50, 1, 0.9) on conflict do nothing"
out=$(expect_err $W "select public.league_autopilot_set(true, array['0x0000000000000000000000000000000000000001'], 25)"); [[ $out == *"at least one token"* ]] && ok "autopilot only takes league tokens with a Trend Shield record" || fail "ap tokens" "$out"
out=$(as $W "select public.league_autopilot_set(true, array['$PLSX', 'junk'], 500)->>'size_pct'"); [[ $out == "100" ]] && ok "autopilot switches on; size kept between 5% and 100%" || fail "ap on" "$out"
out=$(as $W "select count(*) from public.league_autopilot where player='$W'"); [[ $out == 1 ]] && ok "owner can read Autopilot settings" || fail "autopilot owner" "$out"
out=$(anon "select autopilot from public.league_players where id = '$W'"); [[ $out == "t" ]] && ok "the board can see who uses autopilot (🤖)" || fail "ap public" "$out"
out=$(as $B "select count(*) from public.league_autopilot"); [[ $out == "0" ]] && ok "players can't see other players' autopilot settings" || fail "ap private" "$out"
out=$(anon "select public.league_autopilot_set(true, array['$PLSX'], 25)") && fail "ap anon" "$out" || ok "signed-out visitors can't switch autopilot on"
out=$(as $W "select (public.league_autopilot_set(false, array['$PLSX'], 25)->>'started_at') is null"); v=$(anon "select autopilot from public.league_players where id = '$W'"); [[ $out == "t" && $v == "f" ]] && ok "autopilot switches off" || fail "ap off" "$out $v"
out=$(expect_err $W "insert into public.league_trades (player, season, token, side, amount, qty, price, cash_delta, source) values ('$W', '2026-12', '$PLSX', 'buy', 1, 1, 1, -1, 'autopilot')"); [[ $out == *"denied"* ]] && ok "players can't write autopilot trades themselves" || fail "ap insert" "$out"

# ---- Trend Score: public live record, append-only; Autopilot strategy ----
out=$(as $W "select public.league_autopilot_set(true, array['$PLSX'], 25)->>'strategy'"); [[ $out == "score" ]] && ok "autopilot set-ups follow the Trend Score unless told otherwise" || fail "ap strat default" "$out"
out=$(as $W "select public.league_autopilot_set(true, array['$PLSX'], 25, 'shield')->>'strategy'"); [[ $out == "shield" ]] && ok "a player can choose the Trend Shield instead" || fail "ap shield" "$out"
out=$(as $W "select public.league_autopilot_set(true, array['$PLSX'], 30)->>'strategy'"); [[ $out == "shield" ]] && ok "changing other settings keeps the chosen strategy" || fail "ap keep" "$out"
out=$(expect_err $W "select public.league_autopilot_set(true, array['$PLSX'], 25, 'yolo')"); [[ $out == *"Unknown strategy"* ]] && ok "only real strategies are accepted" || fail "ap bad strat" "$out"
$PSQL -c "insert into public.trend_score_log (day, sym, score, trend, momentum, pls_up, close_usd, settings) values ('2026-12-15', 'PLSX', 0.03, 0.04, 0.01, false, 0.00002, 2640)"
out=$(anon "select score from public.trend_score_log where sym = 'PLSX'"); [[ $out == "0.03" ]] && ok "anyone can read the Trend Score record" || fail "ts public" "$out"
out=$(expect_err $W "insert into public.trend_score_log (day, sym, score, trend, momentum, pls_up, close_usd, settings) values ('2026-12-16', 'HEX', 1, 1, 1, true, 1, 1)"); [[ $out == *"denied"* ]] && ok "nobody else can add to the Trend Score record" || fail "ts insert" "$out"
out=$($PSQL -tA -c "update public.trend_score_log set score = 1" 2>&1) && fail "ts append" "$out" || true; [[ $out == *"append-only"* ]] && ok "past Trend Score days can't be changed, even by the server" || fail "ts append" "$out"
out=$(anon "select count(*) from public.trend_cache") && fail "cache anon" "$out" || ok "the server's price copy isn't public"

# ---- PulseSignal Pro (crypto payments) ----
$PSQL -c "insert into public.league_config (key, value) values ('tip_address', '0x50c7b09ef1a255bb0d286799f8212859bbbdef04') on conflict (key) do nothing"
out=$(anon "select public.pro_info()->>'price_usd'"); [[ $out == "10" ]] && ok "anyone can see the Pro offer (price, address)" || fail "pro info" "$out"
out=$(as $W "select public.pro_status()->>'pro'"); [[ $out == "false" ]] && ok "a player starts without Pro" || fail "pro start" "$out"
$PSQL -c "update public.league_players set wallet = '0xaaaa000000000000000000000000000000000001' where id = '$W'"
$PSQL -c "insert into public.pro_payments (id, tx, wallet, token, sym, amount, usd, paid_at) values ('t1', 't1', '0xaaaa000000000000000000000000000000000001', 'PLS', 'PLS', 250000, 5, now()), ('t2', 't2', '0xbbbb000000000000000000000000000000000002', 'DAI', 'DAI', 20, 20, now())"
out=$($PSQL -tA -c "select public.pro_apply('t1')->>'days'"); [[ $out == "15.0000" ]] && ok "\$5 at \$10 a month buys 15 days (in proportion)" || fail "pro days" "$out"
out=$($PSQL -tA -c "select public.pro_apply('t1') is null"); [[ $out == "t" ]] && ok "a payment can only be applied once" || fail "pro once" "$out"
out=$($PSQL -tA -c "select public.pro_apply('t2') is null"); v=$($PSQL -tA -c "select applied_at is null from public.pro_payments where id = 't2'"); [[ $out == "t" && $v == "t" ]] && ok "a payment from a wallet that hasn't signed in waits (not lost)" || fail "pro wait" "$out $v"
$PSQL -c "update public.league_players set wallet = '0xbbbb000000000000000000000000000000000002' where id = '$B'"
out=$($PSQL -tA -c "select public.pro_apply('t2')->>'days'"); [[ $out == "60.0000" ]] && ok "…and is applied once that wallet signs in (\$20 = 60 days)" || fail "pro later" "$out"
$PSQL -c "insert into public.pro_payments (id, tx, wallet, token, sym, amount, usd, paid_at) values ('t3', 't3', '0xaaaa000000000000000000000000000000000001', 'USDC', 'USDC', 10, 10, now())"
out=$($PSQL -tA -c "select round(extract(epoch from (public.pro_apply('t3')->>'pro_until')::timestamptz - now()) / 86400)"); [[ $out == "45" ]] && ok "more payments add on top of the time left (15 + 30 days)" || fail "pro stack" "$out"
out=$(as $W "select (public.pro_status()->>'pro')::boolean and json_array_length(public.pro_status()->'payments') = 2"); [[ $out == "t" ]] && ok "a player sees their own Pro status and payments" || fail "pro status" "$out"
out=$(as $W "select count(*) from public.pro_payments"); [[ $out == "2" ]] && ok "…but not anyone else's payments" || fail "pro private" "$out"
out=$(as $W "select public.pro_apply('t1')") && fail "pro apply user" "$out" || ok "players can't apply payments themselves"
out=$(anon "select pro_until from public.league_players limit 1") && fail "pro_until public" "$out" || ok "who has Pro (and until when) isn't public"
out=$(expect_err $W "update public.league_players set pro_until = now() + interval '9 years' where id = '$W'"); [[ $out == *"denied"* ]] && ok "nobody can give themselves Pro" || fail "pro self" "$out"
$PSQL -c "update public.league_config set value = '20' where key = 'pro_price_usd'"
$PSQL -c "insert into public.pro_payments (id, tx, wallet, token, sym, amount, usd, paid_at) values ('t4', 't4', '0xaaaa000000000000000000000000000000000001', 'DAI', 'DAI', 10, 10, now())"
out=$($PSQL -tA -c "select public.pro_apply('t4')->>'days'"); [[ $out == "15.0000" ]] && ok "the price is a setting (at \$20 a month, \$10 buys 15 days)" || fail "pro price" "$out"

# ---- alerts that reach people when the app is closed ----
K1=$(printf 'k%.0s' {1..40}); K2=$(printf 'z%.0s' {1..40})
out=$(anon "select public.alerts_register('short')") && fail "short key" "$out" || ok "device keys must be long and random"
out=$(anon "select public.alerts_register('$K1', 'https://push.example/abc', 'p256', 'auth')->>'push'"); [[ $out == "true" ]] && ok "a device registers for phone alerts without an account" || fail "register" "$out"
out=$(anon "select public.alerts_register('$K1', 'http://not-https', 'p', 'a')") && fail "http endpoint" "$out" || ok "only https push addresses are accepted"
out=$(anon "select public.alerts_sync('$K1', '[{\"id\":\"a1\",\"t\":\"$PLSX\",\"sym\":\"PLSX\",\"dir\":\"above\",\"usd\":0.00001}]')->>'waiting'"); [[ $out == "1" ]] && ok "alerts sync to the server" || fail "sync" "$out"
out=$(anon "select public.alerts_sync('$K2', '[]')") && fail "unknown device" "$out" || ok "another key can't touch this device's alerts"
out=$(anon "select count(*) from public.alert_rules" || true); [[ $out == *"denied"* ]] && ok "nobody can read the alert tables directly" || fail "read" "$out"
out=$(anon "select count(*) from public.alert_devices" || true); [[ $out == *"denied"* ]] && ok "…or the device list (push addresses stay private)" || fail "read2" "$out"
$PSQL -c "update public.alert_rules set fired_at = now(), fired_px = 0.000011"
out=$(anon "select public.alerts_status('$K1')->'fired'->0->>'id'"); [[ $out == "a1" ]] && ok "the app can see which of its alerts rang" || fail "status" "$out"
anon "select public.alerts_sync('$K1', '[{\"id\":\"a1\",\"t\":\"$PLSX\",\"sym\":\"PLSX\",\"dir\":\"above\",\"usd\":0.00001},{\"id\":\"a2\",\"t\":\"$PLSX\",\"sym\":\"PLSX\",\"dir\":\"above\",\"usd\":0.00002}]')" >/dev/null
out=$($PSQL -tA -c "select string_agg(client_id || (fired_at is null)::text, ' ' order by client_id) from public.alert_rules"); [[ $out == "a1false a2true" ]] && ok "adding an alert doesn't set one that already rang going again" || fail "re-armed" "$out"
code=$(anon "select public.alerts_tg_code('$K1')"); [[ ${#code} -eq 10 ]] && ok "one-time Telegram link code" || fail "tg code" "$code"
# trade + whale alerts, and the person's choices
T1='[{"id":"pos_1","kind":"open","t":"'$PLSX'","q":null,"sym":"PLSX/USD","entry":0.00003,"stop":0.000027,"tp1":0.000033,"tp2":0.000036,"tp1_done":false,"deadline":1900000000000,"fired":{"tp1":1}}]'
out=$(anon "select public.alerts_sync_trades('$K1', '$T1')->>'trades'"); [[ $out == "1" ]] && ok "tracked trades sync to the server" || fail "trades sync" "$out"
out=$(anon "select public.alerts_sync_trades('$K2', '[]')") && fail "trades other key" "$out" || ok "another key can't touch this device's trades"
out=$(anon "select count(*) from public.alert_trades" || true); [[ $out == *"denied"* ]] && ok "nobody can read the trades table directly" || fail "trades read" "$out"
$PSQL -c "update public.alert_trades set fired = fired || '{\"near\":\"x\",\"tp2\":\"x\"}'"
T2=${T1//0.000027/0.00003}; T2=${T2//\"fired\":\{\"tp1\":1\}/\"fired\":\{\}}
anon "select public.alerts_sync_trades('$K1', '$T2')" >/dev/null
out=$($PSQL -tA -c "select (fired ? 'tp1')::text || (fired ? 'tp2')::text || (fired ? 'near')::text from public.alert_trades"); [[ $out == "truetruefalse" ]] && ok "sent trade alerts stay sent; moving the stop re-arms the stop alerts" || fail "fired merge" "$out"
out=$(anon "select public.alerts_status('$K1')->'trades'->0->>'id'"); [[ $out == "pos_1" ]] && ok "the app can see which trade alerts were sent" || fail "trades status" "$out"
out=$(anon "select public.alerts_prefs('$K1', '{\"price\":false,\"trade\":{\"near\":true,\"near_pct\":99},\"whale\":{\"on\":true,\"min_usd\":5,\"tokens\":[{\"t\":\"$PLSX\",\"sym\":\"PLSX\"},{\"t\":\"nope\"}]},\"evil\":1}')::text")
[[ $out == *'"price": false'* && $out == *'"near_pct": 20'* && $out == *'"min_usd": 1000'* && $out == *'"tp1": true'* && $out != *nope* && $out != *evil* ]] && ok "alert choices are saved, cleaned and kept in sensible ranges" || fail "prefs" "$out"
out=$(anon "select (public.alerts_prefs('$K1', '{\"liq\":true,\"whale\":{\"on\":true}}')->>'liq') || (public.alerts_prefs('$K1', '{\"liq\":\"yes\",\"whale\":{\"on\":true}}')->>'liq')"); [[ $out == "truefalse" ]] && ok "'money leaving' is off unless switched on" || fail "liq pref" "$out"
out=$(anon "select public.alerts_status('$K1')->'prefs'->'whale'->>'on'"); [[ $out == "true" ]] && ok "the app reads the choices back" || fail "prefs status" "$out"
out=$(anon "select public.alerts_prefs('$K2', '{}')") && fail "prefs other key" "$out" || ok "another key can't change this device's choices"
out=$(as $W "select public.alerts_link_league('$K1')->>'league'"); [[ $out == "true" ]] && ok "a League player links their alerts device (for Autopilot trade alerts)" || fail "link" "$out"
out=$(anon "select public.alerts_status('$K1')->>'league'"); [[ $out == "true" ]] && ok "the app can see the device is linked" || fail "link status" "$out"
out=$(anon "select public.alerts_link_league('$K1')") && fail "link anon" "$out" || ok "linking needs the League sign-in as well as the device key"
out=$(expect_err $W "select public.alerts_link_league('$K2')"); [[ $out == *"Unknown device"* ]] && ok "…and the device key: nobody can link someone else's device" || fail "link other" "$out"
out=$(anon "select public.alerts_status('$K1')->'prefs'->>'autopilot'"); [[ $out == "true" ]] && ok "Autopilot trade alerts are on unless switched off" || fail "ap pref" "$out"
anon "select public.alerts_forget('$K1')" >/dev/null; out=$($PSQL -tA -c "select (select count(*) from public.alert_rules) + (select count(*) from public.alert_trades)"); [[ $out == "0" ]] && ok "'turn off' forgets the device, its alerts and its trades" || fail "forget" "$out"
out=$(anon "select public.alerts_vapid_public()"); [[ -z $out ]] && ok "push public key: none until the server makes one" || fail "vapid" "$out"
# ---- shared brain ----
PK="0x95b303987a60c71504d99aa1b13b4da07b0790ab_0xa1077a294dde1b09bb078844df40758a5d0f9a27_1h"
G='{"rule":"trend","fast":9,"slow":21}'
M='{"expR":0.2,"pf":1.4,"n":30,"pEdge":0.97,"engine":9}'
out=$(anon "select public.brain_submit('$(printf 'd%.0s' {1..20})', '$PK', 'trend|9|21', '$G', '$M')->>'ok'"); [[ $out == "true" ]] && ok "a device shares its best rule with the shared brain" || fail "brain submit" "$out"
out=$(anon "select public.brain_submit('$(printf 'd%.0s' {1..20})', '$PK', 'trend|9|21', '$G', '$M')->>'why'"); [[ $out == "too soon" ]] && ok "…at most once an hour per pair per device" || fail "brain rate" "$out"
out=$(anon "select public.brain_submit('$(printf 'e%.0s' {1..20})', '$PK', 'trend|9|21', '$G', '{\"expR\":0.4,\"pf\":1.6,\"n\":40,\"pEdge\":0.99,\"engine\":9}')->>'confirms'"); [[ $out == "2" ]] && ok "another device finding the same rule confirms it" || fail "brain confirm" "$out"
out=$(anon "select round(exp_r, 2)::text from public.brain_models where pk = '$PK'"); [[ $out == "0.30" ]] && ok "confirmed rules average the devices' results" || fail "brain avg" "$out"
out=$(anon "select count(*) from public.brain_models where devices is not null" || true); [[ $out == *"denied"* ]] && ok "which devices shared what stays private" || fail "brain devices col" "$out"
out=$(anon "select public.brain_submit('$(printf 'f%.0s' {1..20})', 'bad', 'x', '$G', '$M')") && fail "brain bad pk" "$out" || ok "only real pair/timeframe keys are accepted"
out=$(anon "select public.brain_submit('$(printf 'f%.0s' {1..20})', '$PK', 'trend|1', '$G', '{\"n\":2}')->>'ok'"); [[ $out == "false" ]] && ok "rules with too few unseen-data trades aren't shared" || fail "brain few" "$out"
out=$(anon "insert into public.brain_models (pk, gkey, genome, rule, engine, exp_r, pf, n, p_edge) values ('$PK', 'x|1', '{}', 'x', 9, 9, 9, 99, 1)" || true); [[ $out == *"denied"* ]] && ok "nobody can write to the shared brain directly" || fail "brain direct" "$out"
out=$(anon "select (public.brain_summary()->>'devices')::int"); [[ $out == "2" ]] && ok "shared brain summary (devices, models, since)" || fail "brain summary" "$out"
out=$(anon "select (public.ps_health()->>'players')::int"); [[ $out =~ ^[0-9]+$ ]] && ok "public health report works (no secrets in it)" || fail "health" "$out"
out=$(anon "select coalesce(public.ps_health()->'last_function_error'->>'status', 'none') || (case when public.ps_health()::text like '%content%' then ' leak' else '' end)"); [[ $out != *leak* ]] && ok "health report shows no server error text" || fail "health report leaks error text: $out"
# ---- live readings ----
$PSQL -tA -c "insert into public.live_now (sym, shield_live, shield_official, score_live, warned_day, warned_dir) values ('HEX', false, true, 0.12, current_date, 'down')" >/dev/null
out=$(anon "select shield_live::text || '/' || shield_official::text || '/' || score_live from public.live_now where sym = 'HEX'"); [[ $out == "false/true/0.12" ]] && ok "live readings are public" || fail "live read" "$out"
out=$(anon "select warned_dir from public.live_now" || true); [[ $out == *"denied"* ]] && ok "…but not the heads-up bookkeeping" || fail "live warned col" "$out"
out=$(anon "insert into public.live_now (sym) values ('X')" || true); [[ $out == *"denied"* ]] && ok "nobody but the server can write live readings" || fail "live write" "$out"
out=$($PSQL -tA -c "select string_agg(jobname || ' ' || schedule, ', ' order by jobname) from cron.job where jobname in ('live-now', 'shield-daily', 'trend-score')"); [[ $out == *"live-now 2,17,32,47 * * * *"* ]] && ok "live readings every 15 minutes" || fail "live cron" "$out"
out=$($PSQL -tA -c "select public.alerts_prefs_clean('{}'::jsonb)->>'headsup'"); [[ $out == "true" ]] && ok "heads-ups are on unless switched off" || fail "headsup default" "$out"
out=$($PSQL -tA -c "select public.alerts_prefs_clean('{\"headsup\":false}'::jsonb)->>'headsup'"); [[ $out == "false" ]] && ok "…and can be switched off" || fail "headsup off" "$out"
out=$($PSQL -tA -c "select public.alerts_prefs_clean('{}'::jsonb)->'quiet'"); [[ $out == '{"on": false, "to": 7, "tz": 0, "from": 22, "urgent": true}' ]] && ok "quiet hours: off by default, 22:00-07:00 when on, stops come through" || fail "quiet default" "$out"
out=$($PSQL -tA -c "select public.alerts_prefs_clean('{\"quiet\":{\"on\":true,\"from\":99,\"to\":-3,\"tz\":5000,\"urgent\":false}}'::jsonb)->'quiet'"); [[ $out == '{"on": true, "to": 0, "tz": 840, "from": 23, "urgent": false}' ]] && ok "quiet hours: silly values kept in range" || fail "quiet clamp" "$out"
out=$($PSQL -tA -c "select count(*) from information_schema.columns where table_name='alert_devices' and column_name='test_at'"); [[ $out == "1" ]] && ok "test alerts: once-a-minute limit has its column" || fail "test_at" "$out"
out=$($PSQL -tA -c "select has_table_privilege('anon', 'public.alert_held', 'select')"); [[ $out == "f" ]] && ok "held-back alerts: the public can't read them" || fail "alert_held privacy" "$out"
out=$($PSQL -tA -c "select (public.alerts_prefs_clean('{}'::jsonb)->>'morning') || '/' || (public.alerts_prefs_clean('{\"morning\":true}'::jsonb)->>'morning')"); [[ $out == "false/true" ]] && ok "morning summary: off unless switched on, and kept when on" || fail "morning pref" "$out"
out=$($PSQL -tA -c "select schedule from cron.job where jobname = 'morning-brief'"); [[ $out == "13 7 * * *" ]] && ok "morning summary runs once a day at 07:13 UTC" || fail "morning cron" "$out"
# ---- duels ----
D1=aaaaaaaa-0000-4000-8000-000000000001; D2=aaaaaaaa-0000-4000-8000-000000000002; D3=aaaaaaaa-0000-4000-8000-000000000003
$PSQL -c "insert into auth.users values ('$D1'), ('$D2'), ('$D3'); insert into public.league_players (id, name) values ('$D1', 'Duel_One'), ('$D2', 'Duel_Two'), ('$D3', 'Duel_Three')"
out=$(as $D2 "select public.accept_duel('$D1')->>'a'"); [[ $out == "$D1" ]] && ok "accepting a challenge starts a duel" || fail "duel accept" "$out"
out=$(as $D2 "select public.accept_duel('$D1')"; as $D1 "select public.accept_duel('$D2')"; $PSQL -tA -c "select count(*) from public.league_duels"); [[ $out == *$'\n1' ]] && ok "…once: accepting again, from either side, returns the same duel" || fail "duel twice" "$out"
out=$(as $D1 "select x->>'an', x->>'bn' from json_array_elements(public.my_duels()) x"); [[ $out == "Duel_One|Duel_Two" ]] && ok "the challenger sees who accepted" || fail "duel seen" "$out"
out=$(as $D3 "select public.my_duels()"); [[ $out == "[]" ]] && ok "…and nobody else does" || fail "duel private" "$out"
out=$($PSQL -tA -c "select bool_and(ends_at > start_at and ends_at <= start_at + interval '7 days' and extract(epoch from ends_at)::bigint % 21600 = 0 and to_char(start_at at time zone 'utc', 'YYYY-MM') = to_char((ends_at - interval '1 second') at time zone 'utc', 'YYYY-MM')) from public.league_duels"); [[ $out == "t" ]] && ok "a duel lasts at most a week and stays inside one month" || fail "duel dates" "$out"
for q in "select * from public.league_duels" "insert into public.league_duels values ('$D3', '$D1', now(), now())" "delete from public.league_duels"; do out=$(as $D1 "$q" || true); [[ $out == *denied* ]] || fail "duel table" "$out"; done; ok "nobody can read or write duels directly"
out=$(anon "select public.my_duels()" || true; anon "select public.accept_duel('$D1')" || true); [[ $(grep -c denied <<<"$out") == 2 ]] && ok "duels need the League sign-in" || fail "duel anon" "$out"
out=$(as $D1 "select public.accept_duel('$D1')" || true); [[ $out == *"duel yourself"* ]] && ok "you can't duel yourself" || fail "duel self" "$out"
out=$(as $D1 "select public.accept_duel('aaaaaaaa-0000-4000-8000-00000000dead')" || true); [[ $out == *"left the League"* ]] && ok "…or someone who isn't there" || fail "duel gone" "$out"
$PSQL -c "insert into auth.users select ('bbbbbbbb-0000-4000-8000-0000000000' || lpad(g::text, 2, '0'))::uuid from generate_series(1, 11) g; insert into public.league_players (id, name) select ('bbbbbbbb-0000-4000-8000-0000000000' || lpad(g::text, 2, '0'))::uuid, 'Many_' || g from generate_series(1, 11) g"
for g in 01 02 03 04 05 06 07 08 09 10; do as $D3 "select public.accept_duel('bbbbbbbb-0000-4000-8000-0000000000$g')" >/dev/null; done
out=$(as $D3 "select public.accept_duel('bbbbbbbb-0000-4000-8000-000000000011')" || true); [[ $out == *"lot of duels"* ]] && ok "ten new duels a day at most" || fail "duel cap" "$out"
$PSQL -c "update public.league_duels set start_at = start_at - interval '30 days', ends_at = ends_at - interval '30 days' where a = '$D1'"; out=$(as $D1 "select public.my_duels()"); [[ $out == "[]" ]] && ok "old duels drop off after two weeks" || fail "duel old" "$out"

# ---- moving an account that has used everything ----
M1=cccccccc-0000-4000-8000-000000000001; M2=cccccccc-0000-4000-8000-000000000002; MW=cccccccc-0000-4000-8000-000000000003; KM=$(printf 'm%.0s' {1..40})
$PSQL -c "insert into auth.users values ('$M1', true), ('$M2', true), ('$MW', false); insert into public.league_players (id, name) values ('$M1', 'Mover_1'), ('$M2', 'Mover_2')"
as $M1 "select public.place_trade('$PLSX','buy',100,0.00003)" >/dev/null; as $M1 "select public.league_autopilot_set(true, array['$PLSX'], 25)" >/dev/null
as $M1 "select public.accept_duel('$M2')" >/dev/null; as $M1 "select public.accept_duel('$D3')" >/dev/null
anon "select public.alerts_register('$KM', 'https://push.example/move', 'p256', 'auth')" >/dev/null; as $M1 "select public.alerts_link_league('$KM')" >/dev/null
$PSQL -c "insert into public.pro_payments (id, tx, wallet, token, sym, amount, usd, paid_at, player) values ('tm', 'tm', '0xcccc000000000000000000000000000000000001', 'PLS', 'PLS', 1, 1, now(), '$M1')"
$PSQL -c "insert into public.league_standings (season, player, name, equity, return_pct, max_dd_pct, trades, score, ranked, rank) values ('2026-12', '$M1', 'Mover_1', 10100, 1, 1, 5, 0.5, true, 1)"
code=$(as $M1 "select public.league_transfer_code()")
out=$(as $MW "select public.league_claim('$code')->>'moved'" || true); [[ $out == "true" ]] && ok "a player with Autopilot, duels, alerts and payments can move to a wallet" || fail "full move" "$out"
out=$($PSQL -tA -c "select (select count(*) from public.league_trades where player = '$MW') || ' ' || (select count(*) from public.league_autopilot where player = '$MW' and is_on) || ' ' || (select count(*) from public.league_duels where a = '$MW' or b = '$MW') || ' ' || (select count(*) from public.alert_devices where league_player = '$MW') || ' ' || (select count(*) from public.pro_payments where player = '$MW') || ' ' || (select count(*) from public.league_standings where player = '$MW')")
[[ $out == "1 1 2 1 1 1" ]] && ok "…and all of it goes along: trades, Autopilot, duels, alerts, payments, results" || fail "moved with it" "$out"
echo "league-db: all checks passed"
