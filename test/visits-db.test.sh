#!/usr/bin/env bash
# Visitor numbers: runs the database setup on a throwaway local Postgres and checks nobody can read, change or flood the totals.
# Needs Postgres 15+ installed (initdb/pg_ctl). Usage: bash test/visits-db.test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
export PATH="$BIN:$PATH"
DIR="$(mktemp -d)"; PORT=$((54000 + $$ % 900))
chown postgres "$DIR" 2>/dev/null || true
as_pg() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
as_pg "$BIN/initdb -D $DIR/db -A trust -U postgres >/dev/null"
as_pg "$BIN/pg_ctl -D $DIR/db -o '-p $PORT -k $DIR' -l $DIR/log start >/dev/null"
trap 'as_pg "$BIN/pg_ctl -D $DIR/db stop -m fast >/dev/null"; rm -rf "$DIR"' EXIT
PSQL="env PGOPTIONS=-cclient_min_messages=warning psql -h $DIR -p $PORT -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X"
$PSQL <<'SQL'
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema extensions; create extension pgcrypto schema extensions; grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
create table public.league_config (key text primary key, value text not null); alter table public.league_config enable row level security; revoke all on public.league_config from anon, authenticated;
create table public.league_players (id int); create table public.league_trades (player int, ts timestamptz); create table public.alert_devices (push_endpoint text, tg_chat_id bigint);
insert into public.league_players values (1), (2), (3); insert into public.league_trades values (1, now()), (1, now()), (2, now() - interval '40 days');
insert into public.alert_devices values ('x', null), (null, 5), (null, null);
SQL
M="$ROOT/supabase/migrations/20261231200000_visit_counts.sql"
$PSQL -f "$M"; CODE=$($PSQL -tA -c "select value from public.league_config where key='visits_setup'"); $PSQL -f "$M"
q() { $PSQL -tA -c "$*"; }; anon() { $PSQL -tA -c "set role anon; $*" 2>&1; }
ok() { echo "  ✔ $1"; }; fail() { echo "  ✘ $1: $2"; exit 1; }; is() { [[ "$2" == "$3" ]] && ok "$1" || fail "$1" "got '$2', wanted '$3'"; }
is "runs twice, and the setup code stays the same" "$(q "select value from public.league_config where key='visits_setup'")" "$CODE"
[[ $CODE =~ ^[0-9A-F]{12}$ ]] && ok "the setup code is 12 random characters" || fail code "$CODE"

# ---- counting ----
rows() { q "select string_agg(what||'='||n, ' ' order by what) from public.visit_days where what not like '~%'"; }
is "visit() returns nothing" "$(anon "select public.visit(array['visit','new','phone'])")" ""
anon "select public.visit('{visit,gap3,phone}')" >/dev/null; is "each allowed word adds 1" "$(rows)" "gap3=1 new=1 phone=2 visit=2"
anon "select public.visit(array['stay','stay','stay'])" >/dev/null; is "a word sent three times in one call counts once" "$(q "select n from public.visit_days where what='stay'")" 1
before=$(rows)
for bad in "array['0x2b591e99afe9f32eaa6214f7b7629768c40eeb39']" "array['gap0','gap32','gap01','VISIT','~over','~minute','visit ']" "array[]::text[]" "null" "array[null]::text[]" "array[['visit','new'],['phone','stay']]" "array(select 'visit' from generate_series(1, 15))"; do anon "select public.visit($bad)" >/dev/null || fail "bad call" "$bad"; done
is "anything not on the list, and calls that are too long, change nothing" "$(rows)" "$before"
anon "select public.visit(array['visit','x''; drop table visit_days; --'])" >/dev/null; is "a good word beside a bad one: only the good one counts" "$(q "select n from public.visit_days where what='visit'"), $(q "select count(*) from public.visit_days where length(what) > 8 and what not like '~%'")" "3, 0"
anon "begin; select public.visit(array['gap1','gap31','wk1','wk2','wk4','from_x','new_shared','use_trade','known','computer']); rollback" >/dev/null && ok "a full call works"

# ---- the ceiling ---- (one statement per loop stays inside a minute; retried if the minute turned)
for try in 1 2 3; do
  q "delete from public.visit_days"; m0=$(q "select date_trunc('minute', now())")
  q "do \$\$ begin set local role anon; for i in 1..400 loop perform public.visit(array['visit']); end loop; end \$\$"
  [[ $(q "select date_trunc('minute', now())") == "$m0" ]] && break
done
is "400 calls in one minute: 240 count" "$(q "select n from public.visit_days where what='visit'")" 240
is "…and the day is marked" "$(q "select n from public.visit_days where what='~over'")" 1
q "update public.visit_days set n = case when n/1000 = 0 then 5240 else (n/1000 - 1)*1000 + 240 end where what='~minute'"; anon "select public.visit(array['visit'])" >/dev/null
is "the next minute counts again" "$(q "select n from public.visit_days where what='visit'")" 241
q "delete from public.visit_days"; for i in 1 2 3 4 5 6; do (for j in 1 2 3 4 5; do anon "select public.visit(array['phone','visit','gap2'])" >/dev/null; done) & done; wait
is "30 calls from 6 connections at once: none lost, no deadlock" "$(rows)" "gap2=30 phone=30 visit=30"

# ---- nobody can get at the table ----
for r in anon authenticated; do for s in "select * from public.visit_days" "insert into public.visit_days values (current_date,'visit',9)" "update public.visit_days set n=9" "delete from public.visit_days" "truncate public.visit_days" "select * from public.league_config" "update public.league_config set value='x'"; do
  out=$($PSQL -tA -c "set role $r; $s" 2>&1 || true); [[ $out == *"permission denied"* ]] || fail "$r could: $s" "$out"; done; done; ok "anon and signed-in people can't read, add, change or delete a row, or see the hash"
is "both functions run as their owner with a fixed search path" "$(q "select string_agg(proname||prosecdef||array_to_string(proconfig,','), ' ' order by proname) from pg_proc where proname in ('visit','visit_report')")" 'visittruesearch_path="" visit_reporttruesearch_path=""'

# ---- the passcode ----
rep() { anon "select public.visit_report($*)"; }; tries0() { q "delete from public.league_config where key='visits_tries'"; }; P="three blue horses"
is "before a passcode is chosen there is nothing to see" "$(rep "'anything'")" '{"ok" : false, "why" : "unset"}'
[[ $(rep "'WRONGCODE000','$P'") == *'"wrong"'* ]] && ok "a wrong setup code sets nothing" || fail setup ""
is "too short a passcode is refused" "$(rep "'$CODE','short'")" '{"ok" : false, "why" : "short"}'
low=$(tr A-F a-f <<<"$CODE"); is "the code (typed in small letters, with a space) sets the passcode" "$(rep "'${low:0:6} ${low:6}','$P'")" '{"ok" : true, "set" : true}'
[[ $(rep "'$CODE','another long one'") == *'"wrong"'* ]] && ok "the code works once" || fail once ""
$PSQL -f "$M"; is "running the file again doesn't hand out a new code" "$(q "select count(*) from public.league_config where key='visits_setup'")" 0
H=$(q "select value from public.league_config where key='visits_key'"); [[ $H == '$2a$10$'* && $H != *horses* ]] && ok "only a slow salted hash is kept" || fail hash "$H"
tries0; q "delete from public.visit_days; insert into public.visit_days values ((now() at time zone 'utc')::date,'visit',7), ((now() at time zone 'utc')::date - 70,'new',2), ((now() at time zone 'utc')::date - 71,'new',5), ((now() at time zone 'utc')::date - 1,'~over',1), ((now() at time zone 'utc')::date,'~minute',5)"
is "the right passcode shows the totals of 71 days, without the workings" "$(rep "'$P'" | python3 -c "
import json,sys; j=json.load(sys.stdin); print(j['ok'], sorted(len(v) for v in j['days'].values()), sorted(sum(v.values()) for v in j['days'].values()), len(j['full']), j['players'], j['players30'], j['alerts'], '~' in json.dumps(j))")" "True [1, 1] [2, 7] 1 3 1 2 False"
is "a right passcode isn't a try" "$(for i in 1 2 3 4 5 6 7 8 9 10; do rep "'$P'" | grep -c '"ok" : true'; done | paste -sd+ | bc)" 10
is "wrong tries count down" "$(rep "'nope'")" '{"ok" : false, "why" : "wrong", "left" : 7}'
for i in 2 3 4 5 6 7 8; do rep "'nope$i'" >/dev/null; done
is "after 8 wrong ones even the right passcode waits" "$(rep "'$P'")" '{"ok" : false, "why" : "wait"}'
q "update public.league_config set value = (floor(extract(epoch from now())/900)::bigint - 1) || ':8' where key='visits_tries'"; [[ $(rep "'$P'") == *'"ok" : true'* ]] && ok "15 minutes later it opens again" || fail later ""
tries0; for i in $(seq 1 24); do rep "'guess$i'" > "$DIR/g$i" & done; wait; is "24 guesses at the same moment: 8 looked at" "$(cat "$DIR"/g* | grep -c wrong)" 8
tries0; [[ $(rep "'$P','four green old boats'") == *'"set"'* && $(rep "'four green old boats'") == *'"days"'* && $(rep "'$P'") == *wrong* ]] && ok "the passcode can be changed by someone who knows it" || fail change ""
tries0; for bad in null "''" "repeat('x',5000)"; do [[ $(rep "$bad") == *wrong* ]] || fail "odd key" "$bad"; done; ok "blank and huge passcodes are just wrong"
[[ $(q "select count(*) from public.visit_days") == 5 ]] && ok "reading changed no totals" || fail totals ""
echo "visits-db: all checks passed"
