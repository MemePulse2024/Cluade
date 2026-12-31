#!/usr/bin/env bash
# How often is there a price gap worth more than its costs, how big, how long, and who takes it? Also makes the pool list in js/lazy-price-gaps.js.
# Run:  mkdir -p /tmp/gaps && cd /tmp/gaps && bash REPO/research/price-gaps/run.sh     (about 10 minutes, 600 MB of swap records; reads only)
# The figures shown on the page (PG_SEEN) come from replay.js and arbs.js; the lists PG_TOKS and PG_POOLS are what mklist.js writes to list.json.
set -e; D="$(cd "$(dirname "$0")" && pwd)"; run() { echo "== $1"; node --max-old-space-size=6000 "$D/$@"; }
run collect.js                                                   # every V2 and V3 swap record of the last 8,640 blocks
awk '{print $5,$4}' logs.txt | sort | uniq -c | sort -rn > pools.txt
run meta.js; run prep.js; run select.js; run fees.js             # the pools and their coins; the V2 fees measured from swaps; the coins worth looking at; the network cost of each block
ALL=1 run replay.js > first.out; run tax.js; run replay.js       # all coins, then what each keeps of a transfer, then only those that keep nothing
run arbs.js; run who.js                                          # round trips made in one transaction, how soon after the trade before them, and by whom
run mklist.js 3000; run verify.js; run past.js                   # the pool list; the app's sums against the exchanges' own contracts; past round trips against what they really made
