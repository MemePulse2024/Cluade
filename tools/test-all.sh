#!/usr/bin/env bash
# Every test, on the source and on the website build, side by side (about 4 minutes, 4 cores):  bash tools/test-all.sh
# Publishes nothing. Ends "ALL PASS" (exit 0) or "NOT ALL PASS" (exit 1). Don't edit files while it runs.
# Needs: node, python3, PostgreSQL (the two database tests), Playwright with Chromium (CHROMIUM_PATH if it isn't Playwright's own).
cd "$(dirname "$0")/.." || exit 1
if [ ! -f data/bt/index.json ]; then   # the price history is on the published branch only (82 MB, git-ignored)
  echo "getting data/bt from the published site's branch"
  git fetch -q --depth 1 origin gh-pages && git archive FETCH_HEAD data/bt | tar x || { echo "NOT ALL PASS: no price history"; exit 1; }
fi
python3 tools/build.py || { echo "NOT ALL PASS: the build failed"; exit 1; }
L="$(mktemp -d)"; echo "logs: $L"; export L
bash tools/stage-site.sh "$L/site" > "$L/stage.log" 2>&1 || { cat "$L/stage.log"; echo "NOT ALL PASS: staging failed"; exit 1; }
one() { timeout 150 node "$1" > "$L/$(basename "$1").log" 2>&1 || echo "FAIL $1"; }
export -f one
ls test/*.test.js test/*.test.mjs | xargs -P 3 -I{} bash -c 'one "$1"' _ {} > "$L/unit" & U=$!
names=(league-db visitor-db full-source full-website); pids=(); left=""
bash test/league-db.test.sh > "$L/league-db" 2>&1 & pids+=($!)
bash test/visitor-db.test.sh > "$L/visitor-db" 2>&1 & pids+=($!)
FC_PORT=8790 timeout 480 node test/full-check.js > "$L/full-source" 2>&1 & pids+=($!)
FC_PORT=8791 FC_DIR="$L/site" FC_PAGE=index.html timeout 480 node test/full-check.js > "$L/full-website" 2>&1 & pids+=($!)
if ls research/data/swaps5m/* > /dev/null 2>&1; then
  node research/test-lab.js > "$L/test-lab" 2>&1 & names+=(test-lab); pids+=($!)
  node research/tune/score-check.js > "$L/score-check" 2>&1 & names+=(score-check); pids+=($!)
else left=" of what ran. NOT RUN: research/test-lab.js and research/tune/score-check.js (they need research/data, about 600 MB, made by research/fetch-swaps.js)"; fi
bad=0
wait $U || bad=1; if [ -s "$L/unit" ]; then bad=1; cat "$L/unit"; fi
for i in "${!pids[@]}"; do if wait "${pids[$i]}"; then echo "ok   ${names[$i]}"; else bad=1; echo "FAIL ${names[$i]}"; tail -5 "$L/${names[$i]}" | cut -c1-300; fi; done
grep -hE '✘|/[0-9]+ passed' "$L/full-source" "$L/full-website" | cut -c1-400
rm -rf "$L/site"
if [ $bad = 0 ]; then echo "ALL PASS$left"; else echo "NOT ALL PASS"; fi
exit $bad
