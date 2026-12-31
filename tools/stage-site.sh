#!/usr/bin/env bash
# The same website files publish-pages.sh puts online, in a new folder, WITHOUT publishing:  bash tools/stage-site.sh NEW_FOLDER
set -euo pipefail
D="$(mkdir "$1" && cd "$1" && pwd)"; cd "$(dirname "$0")/.."
cp -r index.html about.html 404.html robots.txt sitemap.xml stake weekly backtest token whales copy duel landing PulseSignal.html manifest.webmanifest sw.js css js icons vendor "$D/"
mkdir "$D/data"
for x in data/bt data/bt-away data/hex-chain.json; do if [ -e "$x" ]; then cp -r "$x" "$D/data/"; fi; done
if [ -d track ]; then cp -r track "$D/track"; fi
python3 tools/stage-social.py "$D"
V=$(git rev-parse --short HEAD)
sed -i -E "s#(src=\"js/[^\"?]+\.js)\"#\1?v=$V\"#g; s#(href=\"css/[^\"?]+\.css)\"#\1?v=$V\"#g" "$D/index.html"
node tools/site-bundle.js "$D" "$V"
