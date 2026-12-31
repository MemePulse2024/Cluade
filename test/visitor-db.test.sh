#!/usr/bin/env bash
# "You're the 26th visitor today": the database side on a throwaway local Postgres. Numbers go up by one, nobody can read, change or flood them.
# Needs Postgres 15+ installed (initdb/pg_ctl). Usage: bash test/visitor-db.test.sh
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
create role anon nologin; create role authenticated nologin; grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated; alter default privileges in schema public grant all on functions to anon, authenticated;
SQL
M="$ROOT/supabase/migrations/20261231200000_visitor_today.sql"; $PSQL -f "$M"; $PSQL -f "$M"
q() { $PSQL -tA -c "$*"; }; anon() { $PSQL -tA -c "set role anon; $*" 2>&1; }
ok() { echo "  ✔ $1"; }; is() { [[ "$2" == "$3" ]] && ok "$1" || { echo "  ✘ $1: got '$2', wanted '$3'"; exit 1; }; }
no() { if out=$(anon "$2"); then echo "  ✘ $1: $out"; exit 1; else [[ $out == *"permission denied"* ]] && ok "$1" || { echo "  ✘ $1: $out"; exit 1; }; fi; }
one="select public.visitor_today()->>'n'"
is "the first is 1" "$(anon "$one")" 1; is "then 2" "$(anon "$one")" 2
for i in $(seq 1 20); do anon "$one" > "$DIR/n$i" & done; wait $(jobs -p); is "20 at the same moment get 20 different numbers" "$(cat "$DIR"/n* | sort -n | tr '\n' ' ')" "$(seq 3 22 | tr '\n' ' ')"
no "nobody can read the totals" "select * from public.visitors_daily"; no "nor change them" "update public.visitors_daily set n = 9"; no "nor add" "insert into public.visitors_daily values (current_date, 9)"; no "nor delete" "delete from public.visitors_daily"
q "update public.visitors_daily set day = day - 1" ; is "a new day starts at 1" "$(anon "$one")" 1
q "do \$\$ begin for i in 1..700 loop perform public.visitor_today(); end loop; end \$\$" > /dev/null
[[ $(q "select n from public.visitors_daily order by day desc limit 1") -le 480 ]] && ok "a flood stops at 240 a minute" || { echo "  ✘ flood"; exit 1; }
q "update public.visitors_daily set minute = -1, calls = 240 where day = (now() at time zone 'utc')::date" ; [[ $(anon "$one") =~ ^[0-9]+$ ]] && ok "the next minute it counts again" || { echo "  ✘ next minute"; exit 1; }
echo "visitor-db: all checks passed"
