# Strategy Lab 2: new kinds of strategy, tested walk-forward (plan written BEFORE any result was seen)

Committed before running the evaluation. Anything changed after seeing results is marked "added after results"
and counts as exploration only, not as evidence.

## Data
Verified daily candles from every PulseX swap (`research/lib/candles.js`), six core tokens, in dollars and in PLS,
from each pool's start to 17 Dec 2026. Buy and sell volume per candle from the same swaps.

## How a result is produced (no peeking)
- Every strategy outputs target weights at each candle's CLOSE using only that candle and earlier ones; the portfolio
  moves to them at the NEXT open. Out of the market = stablecoins (dollar charts) or PLS (PLS charts).
- Costs: 0.59% of every amount bought or sold (0.29% PulseX fee + 0.3% slippage). Also re-run at 1.29% (harsh).
- **Walk-forward:** trading starts once a chart has 180 days of history. Every 91 days, each family picks the setting
  with the best return on ALL earlier data only (never the stretch it is about to trade), and trades the next 91 days
  with it. The stitched result is the out-of-sample result. Switching setting pays the costs.
- **Split (no picking at all):** money spread evenly over every setting of the family, like the Trend Score.
- **Luck check:** the result is compared with 200 versions of the same strategy slid in time (same holdings, same
  number of trades, random start), as the Strategy Lab did.

## Families and settings (fixed now)
1. TREND (the existing Trend Score family, as a baseline): 2,640 settings of `js/13c-trend-score.js`.
2. ROT, rotation: every R days (R = 1, 7) rank PLSX, HEX, INC, eHEX (and PLS on dollar charts) by their L-day return
   (L = 7, 14, 30, 60, 90); hold the top k (k = 1, 2) equally if their return is above 0 and (filter F) the close is
   above its M-day average (M = 0 off, 20, 50); else stay out.
3. PAIR, HEX ⇄ eHEX: z = (log(HEX/eHEX price) − its N-day average) ÷ its N-day standard deviation (N = 20, 40, 80).
   Holding "HEX" in one of its two forms: switch to eHEX when z > Z, to HEX when z < −Z (Z = 1, 1.5, 2); otherwise keep
   the current one. Judged against holding HEX, holding eHEX and 50/50.
4. FLOW, buy pressure: share of buy volume over the last N days (N = 3, 7, 14); hold the token while it is above T
   (T = 0.50, 0.52, 0.55) and the close is above its M-day average (M = 0 off, 20, 50), optionally only while PLS is
   above its 30-day average (P = off/on).
5. REGIME, trend-or-range: Kaufman efficiency ratio over 30 days. If above E (E = 0.2, 0.3, 0.4): hold while the
   close is above its 20-day EMA. Otherwise: buy when RSI(14) < B (B = 25, 30, 35), sell when RSI(14) > 55.
   Optionally only while PLS is above its 30-day average (P = off/on).

## What counts as "works" (fixed now)
On the walk-forward result, across the charts it applies to:
- makes money on most charts (in the chart's own unit), AND
- beats just holding on most charts, AND
- beats the luck check (better than 97.5% of slid versions) on most charts, AND
- still makes money at the harsh 1.29% cost on most charts.
PAIR is judged in "HEX held": it works if it ends with more HEX-equivalent than holding either form, beats the luck
check, and survives harsh costs. ROT is judged on 2 charts (dollars, PLS) so it needs both.
Anything short of this is reported honestly as "didn't hold up".
