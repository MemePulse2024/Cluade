# PulseSignal PRO handover

## Current state
Codex reviewed PUL-42 and PUL-43 on claude/tender-ritchie-vnz6xs after 4986f64. Work saved to the work branch only. No Pages release. Check remote history before editing.

The Trade tab now warns when the stop costs more than both targets earn after fees, or both targets leave no profit. Removed the misleading full-exit reward claim from the card and copied plan. Chart and gate label the gross second target. No strategy or gate thresholds changed. See index.html, js/05-chart.js, js/07-watchlist.js, js/19-bootstrap.js, generated PulseSignal.html and test/plan-outcome.test.js.

Read research/scalp-plan.md and research/scalp-results.md for PUL-43. Both original and widened exits lost on average in the sampled windows. Reproduce with research/scalp-review.js.

## Checks and next step
All 26 app test files passed, plus the isolated PostgreSQL League checks and 32/32 browser checks with system Chromium. Checked warning states at 320, 375 and 1366 pixels using controlled prices. Two separate research checks need the original research/data/swaps5m history. Restore verified data per research/README.md, then run node research/test-lab.js and node research/tune/score-check.js. Confirm release scope with the owner before publishing. Keep Linear current after testing and release.

## At each handover
Record branch, changes, tests, outstanding issues, publication status and next action. Never include secrets.
