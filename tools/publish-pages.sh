#!/usr/bin/env bash
# Publishes the app to the gh-pages branch, which GitHub Pages serves as a website.
# Run from anywhere:  bash tools/publish-pages.sh
# Only the app's own files go on that branch (no research data or tests).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT"
python3 "$APP/tools/build.py"
node "$APP/test/clean-candles.test.js"
node "$APP/test/trend-shield.test.js"
WT="$(mktemp -d)"
cd "$ROOT"
git fetch origin gh-pages 2>/dev/null || true
if git rev-parse --verify -q origin/gh-pages >/dev/null; then
  git worktree add -f -B gh-pages "$WT" origin/gh-pages
else
  git worktree add -f --detach "$WT"
  (cd "$WT" && git checkout --orphan gh-pages && git rm -rfq . && git clean -fdq)
fi
find "$WT" -mindepth 1 -maxdepth 1 ! -name .git ! -name track ! -name data -exec rm -rf {} +   # keep track/ (the live record) and data/
# data/bt: the Backtest Machine's verified history files (tools/bt-build-history.js). They're too big for the main
# branch, so they live only here. Copied when this machine has them; otherwise the copy already published is kept.
if [ -f "$APP/data/bt/index.json" ]; then rm -rf "$WT/data/bt"; mkdir -p "$WT/data"; cp -r "$APP/data/bt" "$WT/data/bt"; fi
# data/bt-away: the small ready-made history of the best-known tokens on other exchanges (tools/bt-build-away.js)
if [ -f "$APP/data/bt-away/index.json" ]; then rm -rf "$WT/data/bt-away"; mkdir -p "$WT/data"; cp -r "$APP/data/bt-away" "$WT/data/bt-away"; fi
# data/hex-chain.json: HEX share rates and big stake end days (tools/hex-chain-data.js)
if [ -f "$APP/data/hex-chain.json" ]; then mkdir -p "$WT/data"; cp "$APP/data/hex-chain.json" "$WT/data/"; fi
if [ ! -f "$WT/data/bt/index.json" ]; then echo "warning: no Backtest Machine data (data/bt) on the website: run tools/bt-build-history.js first"; fi
cp -r "$APP/index.html" "$APP/about.html" "$APP/404.html" "$APP/robots.txt" "$APP/sitemap.xml" "$APP/duel" "$APP/stake" "$APP/weekly" "$APP/backtest" "$APP/token" "$APP/whales" "$APP/copy" "$APP/landing" "$APP/PulseSignal.html" "$APP/manifest.webmanifest" "$APP/sw.js" "$APP/css" "$APP/js" "$APP/icons" "$APP/vendor" "$WT/"
python3 "$APP/tools/stage-social.py" "$WT"
# Own domain on GitHub Pages (PUL-25): a CNAME file in the repo root holding just the domain, e.g. "pulsesignal.app".
if [ -f "$APP/CNAME" ]; then cp "$APP/CNAME" "$WT/CNAME"; fi
# version tag on every script and stylesheet, so a new publish is never mixed with old copies a browser kept
V=$(cd "$ROOT" && git rev-parse --short HEAD)
sed -i -E "s#(src=\"js/[^\"?]+\.js)\"#\1?v=$V\"#g; s#(href=\"css/[^\"?]+\.css)\"#\1?v=$V\"#g" "$WT/index.html"
# three small script files instead of 95: js/app.js opens the page, js/app2.js and js/app3.js follow (tools/site-split.js). Falls back to one, or to the separate files
node "$APP/tools/site-bundle.js" "$WT" "$V"
touch "$WT/.nojekyll"   # serve files as they are (no Jekyll processing)
cat > "$WT/README.md" <<'MD'
# Garage369 (website build)

This branch is the published website (GitHub Pages). It is generated: don't edit it here.
The source is on the main working branch; publish with `bash tools/publish-pages.sh`.
MD
cd "$WT"
git add -A
if git diff --cached --quiet; then echo "Nothing changed."; else git commit -qm "Publish Garage369 $(date -u +%Y-%m-%d\ %H:%M) UTC from $(cd "$ROOT" && git rev-parse --short HEAD)"; fi
OK=0; for i in 1 2 3 4; do if git push -u origin gh-pages; then OK=1; break; fi; sleep $((i * 2)); done
cd "$ROOT" && git worktree remove --force "$WT"
if [ "$OK" != 1 ]; then echo "NOT published: error, GitHub refused the push. The live site is unchanged."; exit 1; fi
echo "Published. Site: https://garage369.win/"
