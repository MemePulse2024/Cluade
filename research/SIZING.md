# Does position sizing help? (Backtest Machine, 2026-12-18)

Every strategy (Trend Shield 50, EMA 9/21, RSI 30/70, Supertrend 10×3) × every sizing rule, on PLS, PLSX, HEX, INC, eHEX and PRVX, in dollars and in PLS, daily and 4h candles, real PulseX fees and slippage (trade size $1,000 / 100M PLS). The rules were fixed before this was run. Compared with going all in on the same trades.

"Better return" / "smaller drop" = in how many of the runs the sized version did better than all-in. Points = percentage points.

## Full history

| Sizing | Runs | vs all in: median return change | better return | median worst-drop change | smaller drop | Avg. size while in | vs the same average size, fixed: median return change | better return | smaller drop |
|---|---|---|---|---|---|---|---|---|---|
| fixed | 88 | +25.5 pts | 68/88 | +22.1 pts | 84/88 | 52% | – | – | – |
| trend | 88 | +11.8 pts | 66/88 | +10.8 pts | 84/88 | 68% | +0.0 pts | 41/88 | 31/88 |
| trend+adj | 88 | +4.2 pts | 61/88 | +5.5 pts | 73/88 | 75% | -0.3 pts | 36/88 | 22/88 |
| vol | 88 | +1.7 pts | 58/88 | +1.5 pts | 68/88 | 91% | +0.0 pts | 39/88 | 38/88 |
| vol+adj | 88 | -0.3 pts | 31/88 | +1.4 pts | 66/88 | 87% | -4.8 pts | 13/88 | 25/88 |
| pls | 88 | +12.6 pts | 66/88 | +6.8 pts | 76/88 | 70% | +1.3 pts | 49/88 | 32/88 |
| pls+adj | 88 | +15.1 pts | 74/88 | +6.4 pts | 79/88 | 70% | +2.1 pts | 54/88 | 37/88 |

## Last 25% of each chart (the Strategy Lab's unseen part)

| Sizing | Runs | vs all in: median return change | better return | median worst-drop change | smaller drop | Avg. size while in | vs the same average size, fixed: median return change | better return | smaller drop |
|---|---|---|---|---|---|---|---|---|---|
| fixed | 88 | +10.9 pts | 64/88 | +18.4 pts | 83/88 | 51% | – | – | – |
| trend | 88 | +7.2 pts | 57/88 | +11.9 pts | 79/88 | 66% | -0.0 pts | 36/88 | 38/88 |
| trend+adj | 88 | +5.1 pts | 52/88 | +5.6 pts | 65/88 | 73% | -1.1 pts | 35/88 | 23/88 |
| vol | 88 | +0.5 pts | 49/88 | +1.1 pts | 63/88 | 91% | +0.0 pts | 31/88 | 30/88 |
| vol+adj | 88 | +0.0 pts | 41/88 | +2.8 pts | 68/88 | 88% | -0.2 pts | 32/88 | 31/88 |
| pls | 88 | +11.6 pts | 63/88 | +10.9 pts | 67/88 | 66% | +0.0 pts | 41/88 | 31/88 |
| pls+adj | 88 | +8.6 pts | 64/88 | +8.7 pts | 77/88 | 67% | +0.3 pts | 47/88 | 33/88 |

**How to read it.** These strategies lost money over most of this history (a falling market), so putting LESS in "improves" them just by losing less: that is not skill. The fair test is the last three columns: does the rule beat simply putting the same average amount in every trade? A rule that can't beat that is only a slower way of trading smaller.
