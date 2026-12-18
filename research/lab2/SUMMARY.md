# Strategy Lab 2: what held up (18 Dec 2026)

Plan committed before any result: [PLAN.md](PLAN.md) (commit 03bf888). Full tables: [RESULTS.md](RESULTS.md).
Daily candles from every PulseX swap; walk-forward (settings re-picked every 91 days on earlier data only); costs
0.59% per side, harsh 1.29%; luck check against 200 time-slid copies.

## Verdict per family (against the bar written in the plan)
- **PAIR, HEX ⇄ eHEX switching: met the bar.** Hold HEX in whichever form (PulseChain HEX or bridged eHEX) is cheap
  against the other compared with its own recent range; switch when the gap is unusually wide. Walk-forward from
  Nov 2023: +496% in PLS vs +33% holding HEX (×4.4 the HEX), beat 98% of time-slid copies, +335% at harsh costs.
  It beat holding HEX in every calendar year, and still works filled at the day's average price (+307%) or a whole
  day late (+195%).
- **With real pool slippage (both pools' reserves, x·y=k) it depends on size:** the eHEX pool is thin.
  ×4.9 the HEX at 1M PLS, ×4.2 at 10M, ×1.7 at 100M, and it LOSES at 1,000M PLS (−67%). Every swap 12 hours late:
  similar. So it is a small-size strategy; it can't take big money.
- **TREND (Trend Score family, baseline):** big protection in dollars (e.g. PLSX +168% vs −86% holding) but beat luck on
  0 of 11 charts at 97.5% and lost to holding on most PLS charts: as found before, it protects dollars, it doesn't
  stack PLS.
- **FLOW, buy pressure:** looked strong (PLSX +838% in dollars) but fragile: on PLS itself it went from +69% to −52%
  just by filling a day later. Much of it was the fill price. Didn't meet the bar.
- **REGIME, trend-or-range:** 6/11 made money, 2/11 beat luck. Didn't meet the bar.
- **ROT, rotation into the strongest token:** lost on both charts. Didn't meet the bar.

## Checks run
```
✔ no peeking: later prices and volumes never change an earlier weight (every family, every chart, 3 settings × 2 cut days)
PAIR HEX ⇄ eHEX (in PLS)    next open +495.9%   day's average +306.8%   a day later +194.6%   | 2023: -0.1% (hold -11.7%) · 2024: +260.5% (hold +86.3%) · 2025: -23.0% (hold -43.3%) · 2026: +107.4% (hold +37.9%)
FLOW PLS (dollars)          next open +69.2%    day's average -16.0%    a day later -51.5%    | 2023: -20.7% (hold -16.3%) · 2024: +191.1% (hold -14.3%) · 2025: +10.6% (hold -76.0%) · 2026: -33.8% (hold -63.8%)
FLOW PLSX (dollars)         next open +837.6%   day's average +406.6%   a day later +197.2%   | 2023: -10.4% (hold -29.4%) · 2024: +364.0% (hold +106.1%) · 2025: +55.6% (hold -69.6%) · 2026: +45.0% (hold -69.2%)
FLOW HEX (dollars)          next open +77.4%    day's average +153.1%   a day later +252.8%   | 2023: -14.5% (hold -33.2%) · 2024: +14.9% (hold +61.1%) · 2025: +82.2% (hold -86.3%) · 2026: -1.1% (hold -49.7%)
FLOW INC (dollars)          next open +173.2%   day's average +82.7%    a day later +51.8%    | 2023: +3.0% (hold -49.4%) · 2024: +301.5% (hold +248.9%) · 2025: +3.0% (hold -71.9%) · 2026: -35.9% (hold -61.6%)
FLOW EHEX (dollars)         next open +246.9%   day's average +130.9%   a day later +43.2%    | 2023: -5.9% (hold -6.1%) · 2024: +233.0% (hold -42.6%) · 2025: -5.9% (hold -75.5%) · 2026: +18.5% (hold -48.4%)
FLOW PRVX (dollars)         next open +0.0%     day's average +0.0%     a day later +0.0%     | 2026: +0.0% (hold -68.4%)
FLOW PLSX (PLS)             next open +17.3%    day's average +0.9%     a day later -15.4%    | 2023: +0.8% (hold -13.7%) · 2024: +0.7% (hold +138.4%) · 2025: +8.7% (hold +25.4%) · 2026: +6.3% (hold -15.7%)
FLOW HEX (PLS)              next open +33.3%    day's average +14.6%    a day later +4.8%     | 2023: -3.9% (hold -26.5%) · 2024: +38.8% (hold +86.3%) · 2025: +0.0% (hold -43.3%) · 2026: +0.0% (hold +37.9%)
FLOW INC (PLS)              next open +175.5%   day's average +103.0%   a day later +77.6%    | 2023: -0.2% (hold -41.3%) · 2024: +270.0% (hold +303.5%) · 2025: +7.8% (hold +15.6%) · 2026: -31.6% (hold +5.1%)
FLOW EHEX (PLS)             next open -36.2%    day's average +1.0%     a day later +49.7%    | 2023: -3.8% (hold -12.8%) · 2024: +0.0% (hold -33.6%) · 2025: -19.3% (hold +1.0%) · 2026: -17.7% (hold +40.8%)
FLOW PRVX (PLS)             next open +2.1%     day's average +1.3%     a day later +0.7%     | 2026: +2.1% (hold -21.9%)
```
```
walk-forward from 2023-11-28 to 2026-12-17
1M PLS: switching +564.4% in PLS (21 switches) · holding HEX +34.0% · holding eHEX -14.0% · HEX-equivalent ×4.944 vs holding HEX
10M PLS: switching +466.4% in PLS (21 switches) · holding HEX +33.9% · holding eHEX -14.3% · HEX-equivalent ×4.214 vs holding HEX
100M PLS: switching +128.8% in PLS (21 switches) · holding HEX +33.3% · holding eHEX -17.3% · HEX-equivalent ×1.704 vs holding HEX
1,000M PLS: switching -67.1% in PLS (21 switches) · holding HEX +27.2% · holding eHEX -39.0% · HEX-equivalent ×0.246 vs holding HEX
walk-forward from 2023-11-28 to 2026-12-17, every swap 12h later than planned
1M PLS: switching +458.9% in PLS (21 switches) · holding HEX +34.2% · holding eHEX -13.4% · HEX-equivalent ×4.152 vs holding HEX
10M PLS: switching +384.1% in PLS (21 switches) · holding HEX +34.2% · holding eHEX -13.7% · HEX-equivalent ×3.596 vs holding HEX
100M PLS: switching +107.0% in PLS (21 switches) · holding HEX +33.5% · holding eHEX -16.8% · HEX-equivalent ×1.539 vs holding HEX
1,000M PLS: switching -69.2% in PLS (21 switches) · holding HEX +27.4% · holding eHEX -38.7% · HEX-equivalent ×0.230 vs holding HEX
```
Caveats: 21 switches in three years is a small number; the HEX/eHEX gap has no guaranteed anchor (eHEX is bridged
from Ethereum, PulseChain HEX is the fork copy), so the pattern can stop. Past results don't predict the future.
