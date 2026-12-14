# Strategy research

Tests whether simple, slower strategies make money on PulseChain history, honestly: walk-forward (settings chosen
only on earlier data, judged on the next 120 days they never saw), 0.6% cost per buy and per sell, compared with
simply holding and with thousands of random strategies.

    NODE_USE_ENV_PROXY=1 node terminal/research/fetch.js   # downloads hourly prices since launch (~2 min)
    node terminal/research/test.js                         # in US dollars (out of the market = stablecoins)
    QUOTE=PLS node terminal/research/test.js               # in PLS (out of the market = PLS), as the app trades

## Result (run on 14 Dec 2026, data June 2023 → Dec 2026, tested Jan 2024 → Dec 2026)

- **No strategy reliably made a profit.** Holding PLS, PLSX, HEX, INC or eHEX lost 90-96% in dollars over the test period.
- **Trend filters lost far less**, e.g. PLS "hold only while above its 20-150 day average" -19% vs -96% holding,
  and weekly rotation into the strongest token (only if in an uptrend) -39% vs -93%; random strategies matched that
  only 0.5% of the time. So the real, tested edge is avoiding most of a crash, not making money.
- Breakout made money on PLS (+56%) and HEX (+70%) but lost on the other three: not consistent enough to trust.
- In PLS terms, holding the tokens beat PLS (+20% to +143%), and every rule did worse than holding (switching costs).
