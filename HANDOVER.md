# PulseSignal PRO handover

## Current state

Codex published work branch `claude/tender-ritchie-vnz6xs` at `b2e82ca` to [GitHub Pages](https://memepulse2024.github.io/Cluade/) as `8c3a3fe`. Check the current remote before editing. The handover commit after this release is documentation only.

- **PUL-42 and PUL-43** · The Trade tab and copied plan warn when the stop costs more than both targets earn after fees or both targets leave no profit. The chart and gate identify the second target before fees. No strategy or gate thresholds changed. See js/05-chart.js, js/07-watchlist.js, js/19-bootstrap.js, index.html and research/scalp-results.md. Both sampled exit settings lost on average.
- **PUL-14** · Auto charts switch to PulseX after GeckoTerminal refusal. Missing prices can use the chain-specific DexScreener endpoint. See js/03-market-data.js, js/04-history.js, js/06-orderflow.js, js/17-whales.js and test/gecko-fallback.test.js. Manual source selection remains available.
- **PUL-18** · .github/workflows/test.yml checks pushes to source branches. GitHub caches the verified six-token history. A cold run can take an hour. Check all three jobs before publishing. Browser failures now exit nonzero. CHROMIUM_PATH can select a system Chromium.
- **PUL-19** · .github/workflows/health.yml runs tools/check-health.js at 07:23 UTC. It checks public job timestamps, leaderboard, signals, live readings, backtest files and website. The first manual run passed. The owner has a daily ChatGPT alert for failed or missing scheduled runs.

## Verification

[CI](https://github.com/MemePulse2024/Cluade/actions/runs/50408926760) passed including all 32 browser checks and disposable PostgreSQL. Locally all 28 app test files and both research checks passed. The verified snapshot includes 17,397,231 swaps over 6,833 token-days through 17 December 2026 UTC. Independent recounts matched 72 sample days. The raw history stays outside Git. To reproduce the fixed CI snapshot, use a clean checkout, export RESEARCH_CUTOFF=1797552000, follow research/README.md and use data/bt from gh-pages commit ab02c56. For current data use the normal importer without that override.

[Deployment](https://github.com/MemePulse2024/Cluade/actions/runs/50414393176) passed. All eight changed public files matched the release, data/ and track/ were unchanged, and live prices loaded at 375 and 1366 pixels without page errors or horizontal overflow.

## Next session

Fetch the latest work branch and check Linear for current priorities. No further work was assigned in this batch. Update this file with changes, tests, blockers and publication status before switching agents. Never include credentials.
