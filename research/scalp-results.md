# PUL-43 · Scalp exit review

Keep the settings unchanged and flag plans where the stop costs more than both targets earn after fees. Widening targets alone did not produce a positive mean in either period. Scalp sets exit levels, so these samples do not test an entry signal or predict an individual trade.

Test plan committed in ee6a7ac. Source was [PLSX in PLS, 15 minutes](https://memepulse2024.github.io/Cluade/data/bt/PLSX/pls-15m.json), 126,234 bars from May 2023 to December 2026, split on 5 October 2025. File SHA-256 was `22b9fb7ef903526d452a19790d48feee0a52a437953801c322800eec9de68ab3`. The published file may later change. Run `node research/scalp-review.js /path/to/pls-15m.json`.

One R is the distance to the stop before costs. Half exits at each target. Results below are per-trade averages in PLS terms with 0.29% fees and assumed 0.1% slippage each side. Mismatch means hitting both targets earns less than a full stop costs. Staying out returns zero.

| Period | Entry UTC | Targets | Trades | Mean net | Profitable | Mismatch |
|---|---|---|---:|---:|---:|---:|
| Earlier | Midnight | 1R/2R | 875 | −0.750% | 15.77% | 100% |
| Earlier | Midnight | 2R/3R | 875 | −0.703% | 17.83% | 97.83% |
| Earlier | Random | 1R/2R | 875 | −0.797% | 14.29% | 100% |
| Earlier | Random | 2R/3R | 875 | −0.773% | 16.23% | 98.63% |
| Later | Midnight | 1R/2R | 437 | −0.784% | 14.87% | 100% |
| Later | Midnight | 2R/3R | 437 | −0.777% | 14.65% | 99.09% |
| Later | Random | 1R/2R | 437 | −0.792% | 12.36% | 100% |
| Later | Random | 2R/3R | 437 | −0.788% | 13.04% | 98.86% |

The four-hour time limit, synthetic gap fills and assumed execution costs affect results. Each timing uses the same days, so the samples overlap. No gas costs or trade-size-specific price impact are modeled. Additional checks after the primary run found negative later means even with zero slippage (`--fees-only`, −0.578% to −0.594%) or omitting days with gap fills in the entire sampling window (`--skip-filled`, 107 days, −0.677% to −0.828%). The app warning uses fees only, since slippage varies.
