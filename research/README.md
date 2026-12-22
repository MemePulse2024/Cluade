# Strategy research

## Strategy Lab (every swap since launch)

The testing bench for PulseSignal's strategies, kept outside the app. It works from **every swap** ever made in each
core token's main PulseX pool (PLS, PLSX, HEX, INC, eHEX, PRVX: about 17 million), not from snapshots.

    NODE_USE_ENV_PROXY=1 node research/fetch-swaps.js    # every swap since each pool opened -> 5-minute candles (~40 min, resumable)
    NODE_USE_ENV_PROXY=1 node research/verify-data.js    # checks the data (must say ALL CHECKS PASSED)
    node research/trust-check.js 600 900000               # are the site's trust checks fair? (made-up prices, about 90 s)
    node research/test-lab.js                            # checks the lab itself (no peeking, correct maths)
    node research/strategy-lab.js                        # every strategy, token and timeframe, priced in US dollars
    UNIT=pls node research/strategy-lab.js               # the same, priced in PLS (from the very first swap)
    node research/report.js                              # -> RESULTS.md, report.html, results/best.json

How it stays honest:

- **Data:** every day from each pool's first day to yesterday, none missing (checked). A sample of days is downloaded
  again a different way and must match swap for swap. Prices are the pools' own exchange rates, in exact chain order,
  with the 0.29% swap fee taken out in the direction it was paid (raw rates bounce between buyers' prices ~0.29% above
  the pool price and sellers' ~0.29% below, which let a backtest "buy" at a seller's price: it made a 15-minute RSI
  strategy look like +358% when it wasn't; `verify-data.js` proves the 0.29% on real back-to-back swaps);
  dollar prices = that rate x PLS's price in the WPLS/DAI pool (DAI from Ethereum). The subgraph's own dollar figures
  are not used for prices (10-15% off in the first days after launch). Swaps under $1 are left out of prices (dust
  swaps of a few wei execute at absurd rates and drew fake wicks) but still count as volume. Dollar prices start on
  16 May 2023, when the WPLS/DAI pool opened; PLS prices start at the first swap.
- **No peeking:** `test-lab.js` changes every price after a moment and checks that nothing any strategy did before
  it changes (every AI rule with 300 random settings and filters, every simple strategy, the candles themselves).
  It caught two look-aheads in the app's backtest, both left out here: the candle cleaner decides whether a candle is
  a bad print by looking at the next candles, and wickless candles are given wicks sized from the whole history.
- **Two tests:** (1) *unseen data*: settings learned on the first 15% of the chart only, then traded on the other 85% in 6
  back-to-back stretches, re-learning before each on everything before it; (2) *whole chart*: each strategy's standard settings from candle 30 (once its indicators have data) to
  yesterday, nothing learned at all.
- **Luck check:** every result is compared with 200 versions that buy at random times with the same exits and the
  same number of trades. "Works" needs a profit, beating random 97.5%+ of the time, profit in at least 3/4 of the parts, 20+ trades,
  and still a profit with 1% slippage instead of 0.3% (an edge that only exists with cheap fills isn't trusted).
- **Conservative edges of the data:** each pool's first hour is skipped (its opening price is whatever ratio the
  liquidity went in at); upward wicks more than 50% above the body are cut (one buyer overpaying; nobody could sell
  there), downward ones are kept so stops still get hit.
- **The app's own engine** (`js/08-backtest.js`) does the trading, unchanged apart from switching off the wick fill.

Results: `RESULTS.md` and `report.html` (made by `report.js`).

## Earlier research (hourly snapshots, 14 Dec 2026)

Tests whether simple, slower strategies make money on PulseChain history, honestly: walk-forward (settings chosen
only on earlier data, judged on the next 120 days they never saw), 0.6% cost per buy and per sell, compared with
simply holding and with thousands of random strategies.

    NODE_USE_ENV_PROXY=1 node research/fetch.js   # downloads hourly prices since launch (~2 min)
    node research/test.js                         # in US dollars (out of the market = stablecoins)
    QUOTE=PLS node research/test.js               # in PLS (out of the market = PLS), as the app trades
    TF=4 node research/test.js                    # on 4h candles (TF=1 for 1h; default 24 = daily)
    node research/rotcheck.js                     # stress test of the hourly rotation result

## Result (run on 14 Dec 2026, data June 2023 → Dec 2026, tested Jan 2024 → Dec 2026)

- **No strategy reliably made a profit.** Holding PLS, PLSX, HEX, INC or eHEX lost 90-96% in dollars over the test period.
- **Trend filters lost far less**, e.g. PLS "hold only while above its 20-150 day average" -19% vs -96% holding,
  and weekly rotation into the strongest token (only if in an uptrend) -39% vs -93%; random strategies matched that
  only 0.5% of the time. So the real, tested edge is avoiding most of a crash, not making money.
- Breakout made money on PLS (+56%) and HEX (+70%) but lost on the other three: not consistent enough to trust.
- In PLS terms, holding the tokens beat PLS (+20% to +143%), and every rule did worse than holding (switching costs).

## Every timeframe (added the same day)

- **1h:** every single-token rule lost badly (-85% to -100%): hundreds of trades, and the 0.6% cost each way eats everything.
- **4h:** crossover made money on PLS, PLSX and HEX (+15% to +57%) but lost 81-83% on INC and eHEX. Not consistent.
- **Hourly rotation** first showed +1,183%, but it broke under `rotcheck.js`: shifting the weekly switch time made it
  lose money in 24 of 28 versions, small changes to its settings flipped the sign, and all of its profit came from
  5 lucky weeks. It was luck.
- **Daily** is where the trend filter was steadiest, so that's what the app's Trend Shield uses.

The Shield's results also depend on the day testing starts: INC ranged from -87% to +36% depending on the start month.
That's why the app shows each token's result from four start dates (middle, range, and how many beat holding).
