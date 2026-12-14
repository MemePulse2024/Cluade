# Strategy research

Tests whether simple, slower strategies make money on PulseChain history, honestly: walk-forward (settings chosen
only on earlier data, judged on the next 120 days they never saw), 0.6% cost per buy and per sell, compared with
simply holding and with thousands of random strategies.

    NODE_USE_ENV_PROXY=1 node terminal/research/fetch.js   # downloads hourly prices since launch (~2 min)
    node terminal/research/test.js                         # in US dollars (out of the market = stablecoins)
    QUOTE=PLS node terminal/research/test.js               # in PLS (out of the market = PLS), as the app trades
    TF=4 node terminal/research/test.js                    # on 4h candles (TF=1 for 1h; default 24 = daily)
    node terminal/research/rotcheck.js                     # stress test of the hourly rotation result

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
