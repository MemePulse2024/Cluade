# PulseSignal PRO (trading terminal)

**To use it:** open `PulseSignal.html` in Chrome, Edge, Firefox or Safari (double-click it). Everything is in that one file, like before.

## Files

| Path | What it is |
|---|---|
| `PulseSignal.html` | The finished app: the one file to open or share. Built from the files below, so don't edit it directly |
| `index.html` | The page layout (panels, buttons) |
| `css/` | Styles |
| `js/01-…20-*.js` | The code, one file per section (data loading, chart, backtest, AI learning, wallet, whales…) |
| `original-v38.html` | Your original v38 file, unchanged |
| `tools/build.py` | Joins everything into `PulseSignal.html` |
| `tools/split-original.py` | The one-off script that split v38 into these files |
| `test/` | Automated checks |

**After changing anything:** run `python3 terminal/tools/build.py`, `node terminal/test/clean-candles.test.js` and `node terminal/test/trend-shield.test.js`.

## What changed since v38

1. **Bad price spikes are cleaned out.** Thin pools sometimes print one candle at half (or double) the price that snaps straight back. Those fake spikes threw off indicators, triggered fake stop-losses in the backtest and squashed the chart. A new cleaner (`js/03b-clean-candles.js`) judges every candle against how much that token normally moves. It repairs one-candle snap-backs and trims impossible wicks, and it never touches a real move that holds.
2. **Faster loading.** The chart starts with the last 5,000 candles; "Full history" in the chart's history menu loads everything back to 2023. The AI learns 15-minute patterns from the last ~2 months (6,000 candles, the backtest's default) instead of 20,000 candles, which could only be fetched slowly. On a fresh visit in testing, all 17 models (every token, every timeframe) were ready in about 3½ minutes. Before, 5 were ready after 4 minutes and the rest never finished.
3. **Data sources fixed.** Two addresses that no longer exist (`thegraph.pulsechain.com`, `rpc-pulsechain.g4mm4.io`) were removed: every request to them failed and held loading up. GeckoTerminal now shows "busy · going slower" (amber) when it's refusing extra requests, instead of a red "FAIL · blocked". That's its free ~30-requests-a-minute limit, not a fault.
4. **Less confusing.**
   - A **View: Simple / Full** button in the top bar. Simple (the default) hides four expert panels: strength ranking, AI report card, upgrade tests, and the per-token model list.
   - When nothing has a tested edge, the top card says **"No trade right now"** and explains why, instead of a token name in giant letters.
   - "Recommended trade right now" is now **"Ask the data for a trade"**, because it's a question, not a recommendation.
5. **No longer one 660 KB file.** The code is split into 21 files by section, so a change touches one small file instead of searching 11,800 lines.

## Trend Shield (added after v38 fixes)

A panel under the top card (Trade and Markets tabs). For each token, on daily candles in US dollars:
"Uptrend: holding is fine" or "Downtrend: data says sit in stablecoins", the price at which it would flip, and an
honest tested result (walk-forward, costs included, from four start dates, compared with holding). You get an alert
when a token flips. Tap a token to open its daily chart. Code: `js/13b-trend-shield.js`, test:
`node terminal/test/trend-shield.test.js`. Why this signal and not others: see `research/README.md`.

## Being straight about the signals

The backtest tests every strategy on price history it never learned from. In testing on PLSX, HEX, INC, eHEX and PRVX, no strategy passed that test: rules that won ~87% of the time on the history they learned from won ~20% on new data. The app reports that honestly, and the top card now says so plainly. Treat signals as ideas to check, never as instructions, and only risk what you can afford to lose.
