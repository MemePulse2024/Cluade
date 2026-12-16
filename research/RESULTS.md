# Strategy Lab results (2026-12-16)

Built from **every swap** in each token's main PulseX pool since it opened (17,382,437 swaps), checked by `research/verify-data.js` and `research/test-lab.js`. Prices are the pools' own exchange rates, in US dollars from 16 May 2023 (the first day PLS had a dollar price) and in PLS from the very first swap. Costs: PulseX 0.29% fee + 0.3% slippage on every buy and sell. Every result is compared with 200 versions that trade at random times (same exits, same number of trades).

"Works" means ALL of: made money, beat random 97.5%+ of the time, made money in at least 3 of 4 parts of the period, 20+ trades, and still made money with 1% slippage instead of 0.3%.

## US dollars · learned on the past, tested on unseen data

276 tests, **1 passed every check**, 18 promising. By chance alone about 7 would pass the luck check.

| Token | TF | Strategy | Result | With 1% slippage | Holding | Trades | Beat random | Profitable parts | Worst drop |
|---|---|---|---|---|---|---|---|---|---|
| eHEX | 4h | RSI dip-buy | +263.3% | +162.5% | −82% | 23 | 98.0% | 4/4 | 58% |

## US dollars · full history, standard settings

276 tests, **0 passed every check**, 5 promising. By chance alone about 7 would pass the luck check.

## PLS · learned on the past, tested on unseen data

228 tests, **1 passed every check**, 9 promising. By chance alone about 6 would pass the luck check.

| Token | TF | Strategy | Result | With 1% slippage | Holding | Trades | Beat random | Profitable parts | Worst drop |
|---|---|---|---|---|---|---|---|---|---|
| PLSX | 1h | RSI dip-buy | +56.3% | +5.2% | +24% | 28 | 100.0% | 3/4 | 19% |

## PLS · full history, standard settings

228 tests, **0 passed every check**, 6 promising. By chance alone about 6 would pass the luck check.

## Every result

| Unit | Test | Token | TF | Strategy | Result | With 1% slippage | Holding | Trades | Beat random | Profitable parts | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|
| USD | full | PLS | 15m | Volatility Snapback | −95.6% | −99.9% | −98% | 555 | 43% | 0/4 | fails |
| USD | full | PLS | 15m | Squeeze Breakout | −99.4% | −100.0% | −98% | 1032 | 97% | 0/4 | fails |
| USD | full | PLS | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | −98% | 1756 | 53% | 0/4 | fails |
| USD | full | PLS | 15m | Liquidity Breakout | −100.0% | −100.0% | −98% | 2018 | 100% | 0/4 | fails |
| USD | full | PLS | 15m | MACD Momentum Cross | −100.0% | −100.0% | −98% | 1962 | 42% | 0/4 | fails |
| USD | full | PLS | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | −98% | 2410 | 76% | 0/4 | fails |
| USD | full | PLS | 15m | RSI dip-buy | −100.0% | −100.0% | −98% | 642 | 0% | 0/4 | fails |
| USD | full | PLS | 15m | Supertrend Flip | −100.0% | −100.0% | −98% | 2470 | 83% | 0/4 | fails |
| USD | full | PLS | 15m | EMA Pullback Sniper | −100.0% | −100.0% | −98% | 4238 | 85% | 0/4 | fails |
| USD | full | PLS | 15m | Supertrend flip | −100.0% | −100.0% | −98% | 2658 | 0% | 0/4 | fails |
| USD | full | PLS | 15m | EMA crossover | −100.0% | −100.0% | −98% | 2610 | 0% | 0/4 | fails |
| USD | full | PLS | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −98% | 3653 | 0% | 0/4 | fails |
| USD | full | PLS | 1h | Volatility Snapback | −52.2% | −68.3% | −98% | 88 | 24% | 0/4 | fails |
| USD | full | PLS | 1h | Squeeze Breakout | −73.2% | −94.6% | −98% | 240 | 91% | 0/4 | fails |
| USD | full | PLS | 1h | Liquidity Breakout | −88.0% | −99.8% | −98% | 446 | 100% | 0/4 | fails |
| USD | full | PLS | 1h | Stoch RSI Dip Buy | −91.6% | −99.5% | −98% | 433 | 97% | 0/4 | fails |
| USD | full | PLS | 1h | Supertrend Flip | −95.2% | −99.8% | −98% | 501 | 93% | 0/4 | fails |
| USD | full | PLS | 1h | Trend Momentum Reclaim | −96.7% | −100.0% | −98% | 597 | 100% | 0/4 | fails |
| USD | full | PLS | 1h | MACD Momentum Cross | −96.9% | −99.9% | −98% | 517 | 56% | 0/4 | fails |
| USD | full | PLS | 1h | EMA Pullback Sniper | −99.6% | −100.0% | −98% | 985 | 100% | 0/4 | fails |
| USD | full | PLS | 1h | RSI dip-buy | −99.8% | −100.0% | −98% | 124 | 0% | 0/4 | fails |
| USD | full | PLS | 1h | Supertrend flip | −99.9% | −100.0% | −98% | 515 | 9% | 0/4 | fails |
| USD | full | PLS | 1h | EMA crossover | −100.0% | −100.0% | −98% | 625 | 1% | 0/4 | fails |
| USD | full | PLS | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −98% | 964 | 0% | 0/4 | fails |
| USD | full | PLS | 4h | Volatility Snapback | −13.3% | −19.4% | −97% | 19 | 51% | 1/4 | fails |
| USD | full | PLS | 4h | Squeeze Breakout | −34.2% | −54.9% | −97% | 64 | 73% | 0/4 | fails |
| USD | full | PLS | 4h | Liquidity Breakout | −40.6% | −67.9% | −97% | 107 | 86% | 0/4 | fails |
| USD | full | PLS | 4h | Stoch RSI Dip Buy | −51.5% | −72.8% | −97% | 103 | 68% | 0/4 | fails |
| USD | full | PLS | 4h | Supertrend Flip | −53.0% | −71.6% | −97% | 98 | 39% | 0/4 | fails |
| USD | full | PLS | 4h | MACD Momentum Cross | −56.1% | −77.4% | −97% | 117 | 69% | 0/4 | fails |
| USD | full | PLS | 4h | Trend Momentum Reclaim | −60.0% | −83.3% | −97% | 147 | 82% | 0/4 | fails |
| USD | full | PLS | 4h | EMA Pullback Sniper | −67.5% | −91.2% | −97% | 215 | 99% | 0/4 | fails |
| USD | full | PLS | 4h | EMA crossover | −75.3% | −96.9% | −97% | 147 | 83% | 1/4 | fails |
| USD | full | PLS | 4h | Trend Shield (price above its average) | −78.9% | −99.1% | −97% | 222 | 88% | 0/4 | fails |
| USD | full | PLS | 4h | Supertrend flip | −86.9% | −96.8% | −97% | 100 | 46% | 0/4 | fails |
| USD | full | PLS | 4h | RSI dip-buy | −93.5% | −95.9% | −97% | 32 | 13% | 0/4 | fails |
| USD | full | PLS | 1D | EMA crossover | +42.1% | +4.1% | −88% | 22 | 85% | 2/4 | fails |
| USD | full | PLS | 1D | Supertrend flip | +37.3% | +15.9% | −88% | 12 | 88% | 2/4 | fails |
| USD | full | PLS | 1D | Volatility Snapback | +3.8% | +0.9% | −88% | 5 | 100% | 2/4 | too-few |
| USD | full | PLS | 1D | Squeeze Breakout | +0.9% | +0.7% | −88% | 1 | 91% | 1/4 | too-few |
| USD | full | PLS | 1D | Liquidity Breakout | −3.8% | −6.6% | −88% | 17 | 84% | 1/4 | fails |
| USD | full | PLS | 1D | Stoch RSI Dip Buy | −8.3% | −11.7% | −88% | 11 | 36% | 2/4 | fails |
| USD | full | PLS | 1D | MACD Momentum Cross | −11.4% | −14.4% | −88% | 17 | 44% | 1/4 | fails |
| USD | full | PLS | 1D | Supertrend Flip | −12.9% | −14.6% | −88% | 12 | 14% | 0/4 | fails |
| USD | full | PLS | 1D | Trend Momentum Reclaim | −13.9% | −14.9% | −88% | 21 | 44% | 1/4 | fails |
| USD | full | PLS | 1D | Trend Shield (price above its average) | −23.6% | −55.4% | −88% | 38 | 82% | 1/4 | fails |
| USD | full | PLS | 1D | EMA Pullback Sniper | −30.7% | −35.8% | −88% | 41 | 30% | 0/4 | fails |
| USD | full | PLS | 1D | RSI dip-buy | −89.0% | −89.8% | −88% | 5 | 14% | 0/4 | too-few |
| USD | full | PLSX | 15m | Volatility Snapback | −91.7% | −99.8% | −94% | 503 | 60% | 0/4 | fails |
| USD | full | PLSX | 15m | Squeeze Breakout | −99.0% | −100.0% | −94% | 1028 | 99% | 0/4 | fails |
| USD | full | PLSX | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | −94% | 1778 | 78% | 0/4 | fails |
| USD | full | PLSX | 15m | MACD Momentum Cross | −100.0% | −100.0% | −94% | 1907 | 77% | 0/4 | fails |
| USD | full | PLSX | 15m | Liquidity Breakout | −100.0% | −100.0% | −94% | 2173 | 91% | 0/4 | fails |
| USD | full | PLSX | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | −94% | 2190 | 68% | 0/4 | fails |
| USD | full | PLSX | 15m | RSI dip-buy | −100.0% | −100.0% | −94% | 668 | 0% | 0/4 | fails |
| USD | full | PLSX | 15m | Supertrend Flip | −100.0% | −100.0% | −94% | 3253 | 81% | 0/4 | fails |
| USD | full | PLSX | 15m | EMA Pullback Sniper | −100.0% | −100.0% | −94% | 3761 | 79% | 0/4 | fails |
| USD | full | PLSX | 15m | EMA crossover | −100.0% | −100.0% | −94% | 2611 | 0% | 0/4 | fails |
| USD | full | PLSX | 15m | Supertrend flip | −100.0% | −100.0% | −94% | 3517 | 0% | 0/4 | fails |
| USD | full | PLSX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −94% | 3629 | 0% | 0/4 | fails |
| USD | full | PLSX | 1h | Volatility Snapback | −9.9% | −42.2% | −96% | 70 | 100% | 1/4 | fails |
| USD | full | PLSX | 1h | Squeeze Breakout | −60.7% | −91.3% | −96% | 224 | 98% | 0/4 | fails |
| USD | full | PLSX | 1h | Stoch RSI Dip Buy | −87.9% | −99.3% | −96% | 420 | 96% | 0/4 | fails |
| USD | full | PLSX | 1h | Liquidity Breakout | −93.0% | −99.9% | −96% | 503 | 89% | 0/4 | fails |
| USD | full | PLSX | 1h | Supertrend Flip | −94.5% | −99.9% | −96% | 649 | 100% | 0/4 | fails |
| USD | full | PLSX | 1h | Trend Momentum Reclaim | −95.1% | −99.9% | −96% | 591 | 98% | 0/4 | fails |
| USD | full | PLSX | 1h | MACD Momentum Cross | −97.3% | −99.9% | −96% | 550 | 25% | 0/4 | fails |
| USD | full | PLSX | 1h | RSI dip-buy | −98.2% | −99.7% | −96% | 137 | 9% | 0/4 | fails |
| USD | full | PLSX | 1h | EMA Pullback Sniper | −99.2% | −100.0% | −96% | 946 | 100% | 0/4 | fails |
| USD | full | PLSX | 1h | EMA crossover | −100.0% | −100.0% | −96% | 656 | 2% | 0/4 | fails |
| USD | full | PLSX | 1h | Supertrend flip | −100.0% | −100.0% | −96% | 667 | 1% | 0/4 | fails |
| USD | full | PLSX | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −96% | 987 | 0% | 0/4 | fails |
| USD | full | PLSX | 4h | Volatility Snapback | +4.0% | +2.4% | −94% | 6 | 96% | 3/4 | too-few |
| USD | full | PLSX | 4h | Squeeze Breakout | −40.2% | −53.6% | −94% | 57 | 31% | 0/4 | fails |
| USD | full | PLSX | 4h | Stoch RSI Dip Buy | −43.1% | −68.2% | −94% | 96 | 83% | 1/4 | fails |
| USD | full | PLSX | 4h | Liquidity Breakout | −47.2% | −68.0% | −94% | 119 | 82% | 0/4 | fails |
| USD | full | PLSX | 4h | Trend Momentum Reclaim | −64.9% | −79.7% | −94% | 154 | 68% | 0/4 | fails |
| USD | full | PLSX | 4h | Supertrend Flip | −65.1% | −83.5% | −94% | 124 | 20% | 0/4 | fails |
| USD | full | PLSX | 4h | MACD Momentum Cross | −76.5% | −87.6% | −94% | 140 | 5% | 0/4 | fails |
| USD | full | PLSX | 4h | EMA Pullback Sniper | −80.9% | −92.7% | −94% | 236 | 70% | 0/4 | fails |
| USD | full | PLSX | 4h | RSI dip-buy | −91.5% | −94.3% | −94% | 28 | 18% | 0/4 | fails |
| USD | full | PLSX | 4h | Supertrend flip | −93.7% | −98.9% | −94% | 127 | 23% | 0/4 | fails |
| USD | full | PLSX | 4h | EMA crossover | −94.3% | −99.4% | −94% | 160 | 29% | 1/4 | fails |
| USD | full | PLSX | 4h | Trend Shield (price above its average) | −98.0% | −100.0% | −94% | 265 | 21% | 0/4 | fails |
| USD | full | PLSX | 1D | Supertrend flip | +275.7% | +217.1% | −74% | 12 | 95% | 3/4 | maybe |
| USD | full | PLSX | 1D | Trend Shield (price above its average) | +13.0% | −30.1% | −74% | 34 | 77% | 2/4 | fails |
| USD | full | PLSX | 1D | Volatility Snapback | +2.8% | +2.6% | −74% | 1 | 96% | 1/4 | too-few |
| USD | full | PLSX | 1D | Supertrend Flip | −1.8% | +0.8% | −74% | 12 | 85% | 2/4 | fails |
| USD | full | PLSX | 1D | MACD Momentum Cross | −2.1% | −7.5% | −74% | 15 | 92% | 2/4 | fails |
| USD | full | PLSX | 1D | Liquidity Breakout | −2.6% | −11.6% | −74% | 23 | 96% | 2/4 | fails |
| USD | full | PLSX | 1D | Trend Momentum Reclaim | −5.3% | −15.4% | −74% | 20 | 85% | 1/4 | fails |
| USD | full | PLSX | 1D | Squeeze Breakout | −6.5% | −6.9% | −74% | 3 | 11% | 0/4 | too-few |
| USD | full | PLSX | 1D | Stoch RSI Dip Buy | −15.3% | −18.8% | −74% | 11 | 5% | 1/4 | fails |
| USD | full | PLSX | 1D | EMA Pullback Sniper | −16.3% | −33.5% | −74% | 39 | 85% | 1/4 | fails |
| USD | full | PLSX | 1D | EMA crossover | −46.8% | −62.7% | −74% | 25 | 50% | 1/4 | fails |
| USD | full | PLSX | 1D | RSI dip-buy | −56.9% | −60.4% | −74% | 6 | 53% | 2/4 | too-few |
| USD | full | HEX | 15m | Volatility Snapback | −93.7% | −99.8% | −95% | 511 | 52% | 0/4 | fails |
| USD | full | HEX | 15m | Squeeze Breakout | −99.5% | −100.0% | −95% | 985 | 35% | 0/4 | fails |
| USD | full | HEX | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | −95% | 1699 | 62% | 0/4 | fails |
| USD | full | HEX | 15m | RSI dip-buy | −100.0% | −100.0% | −95% | 646 | 0% | 0/4 | fails |
| USD | full | HEX | 15m | Liquidity Breakout | −100.0% | −100.0% | −95% | 2051 | 92% | 0/4 | fails |
| USD | full | HEX | 15m | MACD Momentum Cross | −100.0% | −100.0% | −95% | 2075 | 37% | 0/4 | fails |
| USD | full | HEX | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | −95% | 2173 | 79% | 0/4 | fails |
| USD | full | HEX | 15m | Supertrend Flip | −100.0% | −100.0% | −95% | 2997 | 86% | 0/4 | fails |
| USD | full | HEX | 15m | EMA Pullback Sniper | −100.0% | −100.0% | −95% | 3770 | 31% | 0/4 | fails |
| USD | full | HEX | 15m | EMA crossover | −100.0% | −100.0% | −95% | 2711 | 0% | 0/4 | fails |
| USD | full | HEX | 15m | Supertrend flip | −100.0% | −100.0% | −95% | 3225 | 0% | 0/4 | fails |
| USD | full | HEX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −95% | 3841 | 0% | 0/4 | fails |
| USD | full | HEX | 1h | Volatility Snapback | −30.3% | −56.8% | −97% | 73 | 91% | 0/4 | fails |
| USD | full | HEX | 1h | Squeeze Breakout | −78.6% | −95.5% | −97% | 238 | 69% | 0/4 | fails |
| USD | full | HEX | 1h | RSI dip-buy | −84.8% | −97.4% | −97% | 125 | 59% | 2/4 | fails |
| USD | full | HEX | 1h | Stoch RSI Dip Buy | −89.2% | −99.1% | −97% | 388 | 96% | 0/4 | fails |
| USD | full | HEX | 1h | Liquidity Breakout | −96.2% | −99.9% | −97% | 470 | 67% | 0/4 | fails |
| USD | full | HEX | 1h | MACD Momentum Cross | −98.6% | −100.0% | −97% | 548 | 14% | 0/4 | fails |
| USD | full | HEX | 1h | Trend Momentum Reclaim | −98.6% | −100.0% | −97% | 631 | 85% | 0/4 | fails |
| USD | full | HEX | 1h | Supertrend Flip | −99.3% | −100.0% | −97% | 603 | 15% | 0/4 | fails |
| USD | full | HEX | 1h | EMA Pullback Sniper | −99.9% | −100.0% | −97% | 958 | 85% | 0/4 | fails |
| USD | full | HEX | 1h | EMA crossover | −100.0% | −100.0% | −97% | 696 | 0% | 0/4 | fails |
| USD | full | HEX | 1h | Supertrend flip | −100.0% | −100.0% | −97% | 621 | 0% | 0/4 | fails |
| USD | full | HEX | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −97% | 1058 | 0% | 0/4 | fails |
| USD | full | HEX | 4h | Volatility Snapback | −14.9% | −21.2% | −94% | 11 | 18% | 0/4 | fails |
| USD | full | HEX | 4h | Squeeze Breakout | −28.3% | −51.6% | −94% | 62 | 91% | 0/4 | fails |
| USD | full | HEX | 4h | RSI dip-buy | −50.8% | −68.7% | −94% | 32 | 67% | 1/4 | fails |
| USD | full | HEX | 4h | Liquidity Breakout | −53.0% | −77.0% | −94% | 125 | 89% | 0/4 | fails |
| USD | full | HEX | 4h | Supertrend Flip | −54.5% | −71.4% | −94% | 106 | 68% | 0/4 | fails |
| USD | full | HEX | 4h | Stoch RSI Dip Buy | −55.6% | −69.4% | −94% | 102 | 61% | 0/4 | fails |
| USD | full | HEX | 4h | MACD Momentum Cross | −66.9% | −80.2% | −94% | 136 | 64% | 0/4 | fails |
| USD | full | HEX | 4h | Trend Momentum Reclaim | −80.1% | −88.6% | −94% | 167 | 30% | 0/4 | fails |
| USD | full | HEX | 4h | EMA Pullback Sniper | −90.4% | −96.5% | −94% | 238 | 19% | 0/4 | fails |
| USD | full | HEX | 4h | EMA crossover | −90.7% | −99.0% | −94% | 161 | 44% | 0/4 | fails |
| USD | full | HEX | 4h | Supertrend flip | −92.1% | −98.3% | −94% | 109 | 31% | 0/4 | fails |
| USD | full | HEX | 4h | Trend Shield (price above its average) | −92.1% | −99.8% | −94% | 245 | 59% | 1/4 | fails |
| USD | full | HEX | 1D | Trend Shield (price above its average) | +93.3% | +32.0% | −84% | 27 | 86% | 2/4 | fails |
| USD | full | HEX | 1D | Supertrend flip | +92.2% | +64.5% | −84% | 11 | 86% | 3/4 | fails |
| USD | full | HEX | 1D | RSI dip-buy | +1.1% | −9.7% | −84% | 8 | 77% | 1/4 | too-few |
| USD | full | HEX | 1D | Supertrend Flip | −3.4% | −5.2% | −84% | 11 | 83% | 2/4 | fails |
| USD | full | HEX | 1D | Volatility Snapback | −3.6% | −4.1% | −84% | 3 | 50% | 0/4 | too-few |
| USD | full | HEX | 1D | Squeeze Breakout | −5.4% | −9.6% | −84% | 6 | 51% | 1/4 | too-few |
| USD | full | HEX | 1D | MACD Momentum Cross | −6.4% | −11.8% | −84% | 17 | 88% | 1/4 | fails |
| USD | full | HEX | 1D | Liquidity Breakout | −10.9% | −18.5% | −84% | 19 | 77% | 1/4 | fails |
| USD | full | HEX | 1D | Stoch RSI Dip Buy | −18.9% | −21.2% | −84% | 17 | 22% | 0/4 | fails |
| USD | full | HEX | 1D | EMA crossover | −24.1% | −46.7% | −84% | 25 | 68% | 2/4 | fails |
| USD | full | HEX | 1D | Trend Momentum Reclaim | −31.3% | −34.3% | −84% | 26 | 7% | 0/4 | fails |
| USD | full | HEX | 1D | EMA Pullback Sniper | −42.0% | −48.9% | −84% | 43 | 15% | 0/4 | fails |
| USD | full | INC | 15m | Volatility Snapback | −93.4% | −99.8% | −99% | 515 | 41% | 0/4 | fails |
| USD | full | INC | 15m | Squeeze Breakout | −98.8% | −100.0% | −99% | 954 | 95% | 0/4 | fails |
| USD | full | INC | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | −99% | 1713 | 66% | 0/4 | fails |
| USD | full | INC | 15m | Liquidity Breakout | −100.0% | −100.0% | −99% | 2082 | 99% | 0/4 | fails |
| USD | full | INC | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | −99% | 1966 | 64% | 0/4 | fails |
| USD | full | INC | 15m | MACD Momentum Cross | −100.0% | −100.0% | −99% | 1933 | 36% | 0/4 | fails |
| USD | full | INC | 15m | RSI dip-buy | −100.0% | −100.0% | −99% | 698 | 0% | 1/4 | fails |
| USD | full | INC | 15m | Supertrend Flip | −100.0% | −100.0% | −99% | 3319 | 98% | 0/4 | fails |
| USD | full | INC | 15m | EMA Pullback Sniper | −100.0% | −100.0% | −99% | 3484 | 91% | 0/4 | fails |
| USD | full | INC | 15m | EMA crossover | −100.0% | −100.0% | −99% | 2648 | 0% | 0/4 | fails |
| USD | full | INC | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −99% | 3611 | 0% | 0/4 | fails |
| USD | full | INC | 15m | Supertrend flip | −100.0% | −100.0% | −99% | 3594 | 0% | 0/4 | fails |
| USD | full | INC | 1h | Volatility Snapback | −25.8% | −52.6% | −99% | 69 | 90% | 0/4 | fails |
| USD | full | INC | 1h | Squeeze Breakout | −75.9% | −93.5% | −99% | 236 | 61% | 0/4 | fails |
| USD | full | INC | 1h | Stoch RSI Dip Buy | −88.5% | −99.3% | −99% | 404 | 94% | 0/4 | fails |
| USD | full | INC | 1h | Liquidity Breakout | −95.8% | −99.9% | −99% | 510 | 74% | 0/4 | fails |
| USD | full | INC | 1h | Trend Momentum Reclaim | −97.4% | −100.0% | −99% | 603 | 87% | 0/4 | fails |
| USD | full | INC | 1h | MACD Momentum Cross | −98.3% | −100.0% | −99% | 560 | 10% | 0/4 | fails |
| USD | full | INC | 1h | Supertrend Flip | −98.8% | −100.0% | −99% | 670 | 59% | 0/4 | fails |
| USD | full | INC | 1h | EMA Pullback Sniper | −99.6% | −100.0% | −99% | 934 | 98% | 0/4 | fails |
| USD | full | INC | 1h | RSI dip-buy | −99.7% | −99.9% | −99% | 125 | 5% | 0/4 | fails |
| USD | full | INC | 1h | EMA crossover | −100.0% | −100.0% | −99% | 677 | 2% | 1/4 | fails |
| USD | full | INC | 1h | Supertrend flip | −100.0% | −100.0% | −99% | 699 | 0% | 0/4 | fails |
| USD | full | INC | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −99% | 1064 | 0% | 0/4 | fails |
| USD | full | INC | 4h | Volatility Snapback | −0.6% | −6.5% | −99% | 5 | 75% | 3/4 | too-few |
| USD | full | INC | 4h | Squeeze Breakout | −38.6% | −55.5% | −99% | 54 | 38% | 0/4 | fails |
| USD | full | INC | 4h | Liquidity Breakout | −45.8% | −67.1% | −99% | 113 | 89% | 0/4 | fails |
| USD | full | INC | 4h | Stoch RSI Dip Buy | −50.5% | −65.1% | −99% | 93 | 57% | 0/4 | fails |
| USD | full | INC | 4h | Trend Momentum Reclaim | −65.9% | −84.4% | −99% | 154 | 74% | 0/4 | fails |
| USD | full | INC | 4h | Supertrend Flip | −70.1% | −85.1% | −99% | 129 | 25% | 0/4 | fails |
| USD | full | INC | 4h | MACD Momentum Cross | −72.2% | −85.8% | −99% | 138 | 25% | 0/4 | fails |
| USD | full | INC | 4h | EMA Pullback Sniper | −84.1% | −94.1% | −99% | 228 | 52% | 0/4 | fails |
| USD | full | INC | 4h | EMA crossover | −95.4% | −99.6% | −99% | 166 | 39% | 1/4 | fails |
| USD | full | INC | 4h | RSI dip-buy | −99.3% | −99.5% | −99% | 25 | 2% | 0/4 | fails |
| USD | full | INC | 4h | Supertrend flip | −99.4% | −99.9% | −99% | 131 | 5% | 1/4 | fails |
| USD | full | INC | 4h | Trend Shield (price above its average) | −99.4% | −100.0% | −99% | 291 | 18% | 1/4 | fails |
| USD | full | INC | 1D | EMA crossover | +129.8% | +75.7% | −85% | 19 | 87% | 1/4 | fails |
| USD | full | INC | 1D | Trend Shield (price above its average) | +28.4% | −17.2% | −85% | 31 | 79% | 1/4 | fails |
| USD | full | INC | 1D | RSI dip-buy | +16.4% | +8.4% | −85% | 5 | 74% | 2/4 | too-few |
| USD | full | INC | 1D | Volatility Snapback | +0.8% | +2.6% | −85% | 1 | 84% | 1/4 | too-few |
| USD | full | INC | 1D | Squeeze Breakout | −2.9% | −3.5% | −85% | 4 | 49% | 2/4 | too-few |
| USD | full | INC | 1D | MACD Momentum Cross | −6.8% | −16.5% | −85% | 15 | 74% | 1/4 | fails |
| USD | full | INC | 1D | Liquidity Breakout | −7.2% | −13.1% | −85% | 19 | 83% | 1/4 | fails |
| USD | full | INC | 1D | Supertrend flip | −9.2% | −26.6% | −85% | 15 | 67% | 1/4 | fails |
| USD | full | INC | 1D | Stoch RSI Dip Buy | −9.6% | −11.6% | −85% | 13 | 48% | 1/4 | fails |
| USD | full | INC | 1D | Trend Momentum Reclaim | −9.7% | −18.0% | −85% | 24 | 81% | 1/4 | fails |
| USD | full | INC | 1D | EMA Pullback Sniper | −11.8% | −25.5% | −85% | 38 | 95% | 1/4 | fails |
| USD | full | INC | 1D | Supertrend Flip | −16.0% | −18.2% | −85% | 15 | 24% | 0/4 | fails |
| USD | full | eHEX | 15m | Volatility Snapback | −92.0% | −99.7% | −97% | 476 | 87% | 0/4 | fails |
| USD | full | eHEX | 15m | Squeeze Breakout | −99.7% | −100.0% | −97% | 985 | 30% | 0/4 | fails |
| USD | full | eHEX | 15m | RSI dip-buy | −99.8% | −100.0% | −97% | 547 | 29% | 0/4 | fails |
| USD | full | eHEX | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | −97% | 1711 | 66% | 0/4 | fails |
| USD | full | eHEX | 15m | Liquidity Breakout | −100.0% | −100.0% | −97% | 1788 | 41% | 0/4 | fails |
| USD | full | eHEX | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | −97% | 2446 | 8% | 0/4 | fails |
| USD | full | eHEX | 15m | MACD Momentum Cross | −100.0% | −100.0% | −97% | 2530 | 16% | 0/4 | fails |
| USD | full | eHEX | 15m | Supertrend Flip | −100.0% | −100.0% | −97% | 2668 | 16% | 0/4 | fails |
| USD | full | eHEX | 15m | EMA Pullback Sniper | −100.0% | −100.0% | −97% | 4007 | 16% | 0/4 | fails |
| USD | full | eHEX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −97% | 4360 | 0% | 0/4 | fails |
| USD | full | eHEX | 15m | EMA crossover | −100.0% | −100.0% | −97% | 2859 | 0% | 0/4 | fails |
| USD | full | eHEX | 15m | Supertrend flip | −100.0% | −100.0% | −97% | 2800 | 0% | 0/4 | fails |
| USD | full | eHEX | 1h | Volatility Snapback | −34.1% | −58.5% | −97% | 71 | 87% | 2/4 | fails |
| USD | full | eHEX | 1h | RSI dip-buy | −62.8% | −93.2% | −97% | 120 | 72% | 2/4 | fails |
| USD | full | eHEX | 1h | Squeeze Breakout | −85.4% | −96.2% | −97% | 252 | 64% | 0/4 | fails |
| USD | full | eHEX | 1h | Liquidity Breakout | −93.7% | −99.8% | −97% | 415 | 97% | 0/4 | fails |
| USD | full | eHEX | 1h | Stoch RSI Dip Buy | −95.8% | −99.6% | −97% | 373 | 27% | 0/4 | fails |
| USD | full | eHEX | 1h | Supertrend Flip | −98.8% | −99.9% | −97% | 451 | 10% | 0/4 | fails |
| USD | full | eHEX | 1h | MACD Momentum Cross | −99.4% | −100.0% | −97% | 571 | 14% | 0/4 | fails |
| USD | full | eHEX | 1h | Trend Momentum Reclaim | −99.7% | −100.0% | −97% | 642 | 34% | 0/4 | fails |
| USD | full | eHEX | 1h | EMA Pullback Sniper | −100.0% | −100.0% | −97% | 1037 | 50% | 0/4 | fails |
| USD | full | eHEX | 1h | Supertrend flip | −100.0% | −100.0% | −97% | 458 | 0% | 0/4 | fails |
| USD | full | eHEX | 1h | EMA crossover | −100.0% | −100.0% | −97% | 695 | 0% | 0/4 | fails |
| USD | full | eHEX | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −97% | 1203 | 0% | 0/4 | fails |
| USD | full | eHEX | 4h | Volatility Snapback | −11.7% | −13.3% | −96% | 8 | 21% | 1/4 | too-few |
| USD | full | eHEX | 4h | RSI dip-buy | −37.4% | −59.0% | −96% | 30 | 75% | 2/4 | fails |
| USD | full | eHEX | 4h | Squeeze Breakout | −41.9% | −51.0% | −96% | 46 | 18% | 0/4 | fails |
| USD | full | eHEX | 4h | Supertrend Flip | −48.1% | −62.3% | −96% | 90 | 61% | 0/4 | fails |
| USD | full | eHEX | 4h | Liquidity Breakout | −49.1% | −60.6% | −96% | 92 | 61% | 0/4 | fails |
| USD | full | eHEX | 4h | Stoch RSI Dip Buy | −49.4% | −70.1% | −96% | 91 | 62% | 0/4 | fails |
| USD | full | eHEX | 4h | Trend Momentum Reclaim | −79.2% | −92.6% | −96% | 169 | 36% | 0/4 | fails |
| USD | full | eHEX | 4h | MACD Momentum Cross | −80.1% | −89.1% | −96% | 149 | 11% | 0/4 | fails |
| USD | full | eHEX | 4h | EMA Pullback Sniper | −90.4% | −97.9% | −96% | 274 | 52% | 0/4 | fails |
| USD | full | eHEX | 4h | EMA crossover | −94.9% | −99.5% | −96% | 171 | 37% | 0/4 | fails |
| USD | full | eHEX | 4h | Trend Shield (price above its average) | −99.1% | −100.0% | −96% | 294 | 14% | 0/4 | fails |
| USD | full | eHEX | 4h | Supertrend flip | −99.5% | −99.9% | −96% | 93 | 1% | 0/4 | fails |
| USD | full | eHEX | 1D | Squeeze Breakout | −2.1% | −3.0% | −90% | 5 | 73% | 1/4 | too-few |
| USD | full | eHEX | 1D | Volatility Snapback | −2.2% | −2.4% | −90% | 1 | 15% | 0/4 | too-few |
| USD | full | eHEX | 1D | Supertrend Flip | −3.2% | −11.1% | −90% | 11 | 81% | 1/4 | fails |
| USD | full | eHEX | 1D | Liquidity Breakout | −5.7% | −11.6% | −90% | 18 | 85% | 1/4 | fails |
| USD | full | eHEX | 1D | Stoch RSI Dip Buy | −6.6% | −11.2% | −90% | 11 | 56% | 2/4 | fails |
| USD | full | eHEX | 1D | MACD Momentum Cross | −17.4% | −22.8% | −90% | 22 | 39% | 1/4 | fails |
| USD | full | eHEX | 1D | Trend Momentum Reclaim | −36.4% | −39.6% | −90% | 31 | 1% | 0/4 | fails |
| USD | full | eHEX | 1D | EMA Pullback Sniper | −45.7% | −53.3% | −90% | 50 | 7% | 0/4 | fails |
| USD | full | eHEX | 1D | RSI dip-buy | −52.9% | −56.7% | −90% | 6 | 58% | 1/4 | too-few |
| USD | full | eHEX | 1D | Supertrend flip | −60.4% | −66.1% | −90% | 11 | 45% | 1/4 | fails |
| USD | full | eHEX | 1D | EMA crossover | −85.9% | −90.9% | −90% | 31 | 14% | 1/4 | fails |
| USD | full | eHEX | 1D | Trend Shield (price above its average) | −87.6% | −93.1% | −90% | 42 | 20% | 1/4 | fails |
| USD | full | PRVX | 15m | Squeeze Breakout | −56.7% | −91.5% | −56% | 181 | 95% | 0/4 | fails |
| USD | full | PRVX | 15m | Volatility Snapback | −62.3% | −91.3% | −56% | 181 | 70% | 0/4 | fails |
| USD | full | PRVX | 15m | MACD Momentum Cross | −79.2% | −98.0% | −56% | 273 | 23% | 0/4 | fails |
| USD | full | PRVX | 15m | Trend Momentum Reclaim | −81.8% | −99.8% | −56% | 333 | 88% | 0/4 | fails |
| USD | full | PRVX | 15m | Stoch RSI Dip Buy | −84.6% | −99.7% | −56% | 351 | 74% | 0/4 | fails |
| USD | full | PRVX | 15m | Liquidity Breakout | −85.0% | −99.9% | −56% | 378 | 89% | 0/4 | fails |
| USD | full | PRVX | 15m | Supertrend Flip | −95.3% | −100.0% | −56% | 559 | 70% | 0/4 | fails |
| USD | full | PRVX | 15m | EMA Pullback Sniper | −95.4% | −100.0% | −56% | 594 | 98% | 0/4 | fails |
| USD | full | PRVX | 15m | EMA crossover | −98.6% | −100.0% | −56% | 484 | 19% | 0/4 | fails |
| USD | full | PRVX | 15m | RSI dip-buy | −98.7% | −99.9% | −56% | 160 | 0% | 0/4 | fails |
| USD | full | PRVX | 15m | Trend Shield (price above its average) | −99.1% | −100.0% | −56% | 556 | 31% | 0/4 | fails |
| USD | full | PRVX | 15m | Supertrend flip | −99.7% | −100.0% | −56% | 677 | 21% | 0/4 | fails |
| USD | full | PRVX | 1h | Squeeze Breakout | −10.0% | −35.7% | −76% | 42 | 100% | 1/4 | fails |
| USD | full | PRVX | 1h | EMA crossover | −22.8% | −84.6% | −76% | 114 | 98% | 2/4 | fails |
| USD | full | PRVX | 1h | Volatility Snapback | −31.3% | −45.3% | −76% | 40 | 10% | 0/4 | fails |
| USD | full | PRVX | 1h | Liquidity Breakout | −34.9% | −71.1% | −76% | 92 | 96% | 1/4 | fails |
| USD | full | PRVX | 1h | MACD Momentum Cross | −35.4% | −59.9% | −76% | 65 | 33% | 0/4 | fails |
| USD | full | PRVX | 1h | Trend Shield (price above its average) | −36.9% | −92.0% | −76% | 146 | 99% | 2/4 | fails |
| USD | full | PRVX | 1h | Supertrend flip | −37.4% | −88.0% | −76% | 117 | 96% | 2/4 | fails |
| USD | full | PRVX | 1h | Stoch RSI Dip Buy | −43.2% | −73.5% | −76% | 94 | 57% | 0/4 | fails |
| USD | full | PRVX | 1h | Trend Momentum Reclaim | −46.9% | −77.5% | −76% | 98 | 47% | 0/4 | fails |
| USD | full | PRVX | 1h | Supertrend Flip | −49.4% | −77.2% | −76% | 112 | 79% | 0/4 | fails |
| USD | full | PRVX | 1h | EMA Pullback Sniper | −63.0% | −97.0% | −76% | 179 | 94% | 0/4 | fails |
| USD | full | PRVX | 1h | RSI dip-buy | −92.2% | −94.8% | −76% | 29 | 0% | 0/4 | fails |
| USD | full | PRVX | 4h | Supertrend flip | +93.5% | +43.8% | −53% | 21 | 97% | 3/4 | maybe |
| USD | full | PRVX | 4h | EMA crossover | +57.4% | +12.1% | −53% | 24 | 95% | 3/4 | maybe |
| USD | full | PRVX | 4h | Trend Shield (price above its average) | +47.8% | −13.6% | −53% | 38 | 96% | 3/4 | maybe |
| USD | full | PRVX | 4h | Liquidity Breakout | +8.0% | −0.6% | −53% | 22 | 99% | 2/4 | maybe |
| USD | full | PRVX | 4h | Squeeze Breakout | +0.6% | −4.8% | −53% | 6 | 88% | 2/4 | too-few |
| USD | full | PRVX | 4h | Supertrend Flip | −6.2% | −18.0% | −53% | 21 | 74% | 1/4 | fails |
| USD | full | PRVX | 4h | Trend Momentum Reclaim | −7.1% | −16.6% | −53% | 21 | 71% | 2/4 | fails |
| USD | full | PRVX | 4h | MACD Momentum Cross | −9.2% | −19.1% | −53% | 13 | 36% | 1/4 | fails |
| USD | full | PRVX | 4h | Volatility Snapback | −9.3% | −10.9% | −53% | 6 | 13% | 0/4 | too-few |
| USD | full | PRVX | 4h | Stoch RSI Dip Buy | −12.7% | −22.9% | −53% | 17 | 31% | 1/4 | fails |
| USD | full | PRVX | 4h | EMA Pullback Sniper | −18.7% | −34.8% | −53% | 32 | 41% | 1/4 | fails |
| USD | full | PRVX | 4h | RSI dip-buy | −52.4% | −57.5% | −53% | 8 | 34% | 2/4 | too-few |
| USD | unseen | PLS | 15m | Supertrend Flip | −3.3% | −9.8% | −91% | 7 | 24% | 1/4 | too-few |
| USD | unseen | PLS | 15m | MACD Momentum Cross | −4.7% | −27.1% | −91% | 28 | 99% | 2/4 | fails |
| USD | unseen | PLS | 15m | Squeeze Breakout | −5.6% | −22.9% | −91% | 23 | 90% | 0/4 | fails |
| USD | unseen | PLS | 15m | EMA Pullback Sniper | −6.5% | −20.6% | −91% | 18 | 86% | 1/4 | fails |
| USD | unseen | PLS | 15m | Trend Momentum Reclaim | −12.6% | −18.2% | −91% | 14 | 0% | 0/4 | fails |
| USD | unseen | PLS | 15m | AI learner (all rules + filters) | −13.2% |  | −91% | 25 | FAILS OOS | 1/4 | fails |
| USD | unseen | PLS | 15m | Stoch RSI Dip Buy | −16.6% | −33.8% | −91% | 32 | 48% | 1/4 | fails |
| USD | unseen | PLS | 15m | Volatility Snapback | −16.9% | −34.6% | −91% | 33 | 46% | 1/4 | fails |
| USD | unseen | PLS | 15m | Liquidity Breakout | −20.0% | −36.2% | −91% | 34 | 19% | 0/4 | fails |
| USD | unseen | PLS | 15m | RSI dip-buy | −62.2% | −97.8% | −91% | 200 | 99% | 1/4 | fails |
| USD | unseen | PLS | 15m | EMA crossover | −95.1% | −99.8% | −91% | 231 | 28% | 0/4 | fails |
| USD | unseen | PLS | 15m | Supertrend flip | −100.0% | −100.0% | −91% | 993 | 0% | 0/4 | fails |
| USD | unseen | PLS | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −91% | 1136 | 0% | 0/4 | fails |
| USD | unseen | PLS | 1h | Squeeze Breakout | +3.4% | −22.0% | −91% | 27 | 100% | 2/4 | maybe |
| USD | unseen | PLS | 1h | EMA crossover | −5.3% | −51.9% | −91% | 48 | 93% | 3/4 | fails |
| USD | unseen | PLS | 1h | Volatility Snapback | −5.5% | −20.5% | −91% | 23 | 85% | 2/4 | fails |
| USD | unseen | PLS | 1h | Trend Momentum Reclaim | −10.3% | −26.6% | −91% | 33 | 88% | 1/4 | fails |
| USD | unseen | PLS | 1h | Supertrend Flip | −12.8% | −36.1% | −91% | 39 | 87% | 1/4 | fails |
| USD | unseen | PLS | 1h | Stoch RSI Dip Buy | −14.4% | −33.4% | −91% | 38 | 85% | 0/4 | fails |
| USD | unseen | PLS | 1h | AI learner (all rules + filters) | −14.5% |  | −91% | 41 | FAILS OOS | 0/4 | fails |
| USD | unseen | PLS | 1h | MACD Momentum Cross | −16.9% | −34.6% | −91% | 40 | 83% | 0/4 | fails |
| USD | unseen | PLS | 1h | Liquidity Breakout | −20.9% | −38.2% | −91% | 24 | 30% | 1/4 | fails |
| USD | unseen | PLS | 1h | EMA Pullback Sniper | −24.1% | −32.9% | −91% | 23 | 9% | 0/4 | fails |
| USD | unseen | PLS | 1h | RSI dip-buy | −53.8% | −66.6% | −91% | 23 | 47% | 1/4 | fails |
| USD | unseen | PLS | 1h | Trend Shield (price above its average) | −91.5% | −99.7% | −91% | 248 | 62% | 0/4 | fails |
| USD | unseen | PLS | 1h | Supertrend flip | −98.3% | −99.9% | −91% | 189 | 2% | 0/4 | fails |
| USD | unseen | PLS | 4h | EMA crossover | +13.6% | −31.7% | −90% | 36 | 93% | 3/4 | maybe |
| USD | unseen | PLS | 4h | Trend Momentum Reclaim | +1.4% | +0.7% | −90% | 3 | 86% | 1/4 | too-few |
| USD | unseen | PLS | 4h | EMA Pullback Sniper | −2.3% | −10.6% | −90% | 18 | 67% | 2/4 | fails |
| USD | unseen | PLS | 4h | Squeeze Breakout | −2.4% | −4.0% | −90% | 9 | 73% | 1/4 | too-few |
| USD | unseen | PLS | 4h | Volatility Snapback | −3.8% | −14.0% | −90% | 17 | 87% | 2/4 | fails |
| USD | unseen | PLS | 4h | Supertrend Flip | −3.8% | −8.5% | −90% | 13 | 63% | 2/4 | fails |
| USD | unseen | PLS | 4h | Stoch RSI Dip Buy | −4.9% | −12.5% | −90% | 7 | 52% | 2/4 | too-few |
| USD | unseen | PLS | 4h | AI learner (all rules + filters) | −7.9% |  | −90% | 18 | FAILS OOS | 1/4 | fails |
| USD | unseen | PLS | 4h | Liquidity Breakout | −8.9% | −13.1% | −90% | 17 | 46% | 1/4 | fails |
| USD | unseen | PLS | 4h | MACD Momentum Cross | −10.3% | −18.2% | −90% | 9 | 42% | 0/4 | too-few |
| USD | unseen | PLS | 4h | RSI dip-buy | −26.2% | −38.6% | −90% | 13 | 63% | 2/4 | fails |
| USD | unseen | PLS | 4h | Trend Shield (price above its average) | −45.9% | −78.1% | −90% | 64 | 84% | 2/4 | fails |
| USD | unseen | PLS | 4h | Supertrend flip | −71.9% | −86.9% | −90% | 54 | 48% | 0/4 | fails |
| USD | unseen | PLS | 1D | Supertrend flip | +107.0% | +98.4% | −90% | 3 | 98% | 2/3 | too-few |
| USD | unseen | PLS | 1D | RSI dip-buy | +46.7% | +40.6% | −90% | 3 | 99% | 2/3 | too-few |
| USD | unseen | PLS | 1D | Squeeze Breakout | +3.5% | +3.2% | −90% | 1 | 97% | 1/3 | too-few |
| USD | unseen | PLS | 1D | AI learner (all rules + filters) | +0.6% |  | −90% | 3 | LOW SAMPLE | 1/3 | maybe |
| USD | unseen | PLS | 1D | Stoch RSI Dip Buy | −0.9% | −1.9% | −90% | 6 | 69% | 1/3 | too-few |
| USD | unseen | PLS | 1D | Volatility Snapback | −1.4% | −6.7% | −90% | 7 | 72% | 2/3 | too-few |
| USD | unseen | PLS | 1D | EMA Pullback Sniper | −3.8% | −7.8% | −90% | 11 | 33% | 0/3 | fails |
| USD | unseen | PLS | 1D | Trend Momentum Reclaim | −5.9% | −7.0% | −90% | 6 | 20% | 0/3 | too-few |
| USD | unseen | PLS | 1D | Supertrend Flip | −7.6% | −8.4% | −90% | 5 | 14% | 0/3 | too-few |
| USD | unseen | PLS | 1D | Liquidity Breakout | −10.6% | −11.3% | −90% | 5 | 4% | 0/3 | too-few |
| USD | unseen | PLS | 1D | MACD Momentum Cross | −12.0% | −13.5% | −90% | 10 | 23% | 0/3 | fails |
| USD | unseen | PLS | 1D | Trend Shield (price above its average) | −23.0% | −46.6% | −90% | 26 | 86% | 2/3 | fails |
| USD | unseen | PLS | 1D | EMA crossover | −25.0% | −42.7% | −90% | 19 | 76% | 1/3 | fails |
| USD | unseen | PLSX | 15m | Squeeze Breakout | +3.8% | −14.2% | −89% | 18 | 99% | 2/4 | maybe |
| USD | unseen | PLSX | 15m | MACD Momentum Cross | −2.0% | −25.7% | −89% | 24 | 97% | 2/4 | fails |
| USD | unseen | PLSX | 15m | Trend Momentum Reclaim | −5.8% | −17.0% | −89% | 16 | 88% | 1/4 | fails |
| USD | unseen | PLSX | 15m | AI learner (all rules + filters) | −6.0% |  | −89% | 35 | FAILS OOS | 0/4 | fails |
| USD | unseen | PLSX | 15m | EMA Pullback Sniper | −7.2% | −14.9% | −89% | 13 | 62% | 0/4 | fails |
| USD | unseen | PLSX | 15m | Volatility Snapback | −10.7% | −14.6% | −89% | 10 | 14% | 0/4 | fails |
| USD | unseen | PLSX | 15m | Stoch RSI Dip Buy | −11.0% | −26.9% | −89% | 29 | 24% | 0/4 | fails |
| USD | unseen | PLSX | 15m | Supertrend Flip | −12.7% | −20.7% | −89% | 15 | 5% | 0/4 | fails |
| USD | unseen | PLSX | 15m | Liquidity Breakout | −15.3% | −36.2% | −89% | 42 | 66% | 0/4 | fails |
| USD | unseen | PLSX | 15m | RSI dip-buy | −32.2% | −95.8% | −89% | 196 | 100% | 2/4 | fails |
| USD | unseen | PLSX | 15m | EMA crossover | −99.4% | −100.0% | −89% | 238 | 0% | 0/4 | fails |
| USD | unseen | PLSX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −89% | 1244 | 0% | 0/4 | fails |
| USD | unseen | PLSX | 15m | Supertrend flip | −100.0% | −100.0% | −89% | 1485 | 0% | 0/4 | fails |
| USD | unseen | PLSX | 1h | Volatility Snapback | +17.2% | −0.8% | −89% | 20 | 100% | 4/4 | maybe |
| USD | unseen | PLSX | 1h | MACD Momentum Cross | −0.8% | −10.5% | −89% | 24 | 92% | 2/4 | fails |
| USD | unseen | PLSX | 1h | Trend Momentum Reclaim | −0.8% | −17.4% | −89% | 20 | 76% | 2/4 | fails |
| USD | unseen | PLSX | 1h | AI learner (all rules + filters) | −2.6% |  | −89% | 26 | FAILS OOS | 1/4 | fails |
| USD | unseen | PLSX | 1h | EMA Pullback Sniper | −4.6% | −20.7% | −89% | 31 | 72% | 1/4 | fails |
| USD | unseen | PLSX | 1h | Supertrend Flip | −5.4% | −37.0% | −89% | 46 | 87% | 2/4 | fails |
| USD | unseen | PLSX | 1h | Squeeze Breakout | −10.4% | −22.4% | −89% | 30 | 60% | 2/4 | fails |
| USD | unseen | PLSX | 1h | Liquidity Breakout | −17.5% | −31.4% | −89% | 36 | 56% | 1/4 | fails |
| USD | unseen | PLSX | 1h | Stoch RSI Dip Buy | −26.7% | −40.5% | −89% | 40 | 28% | 0/4 | fails |
| USD | unseen | PLSX | 1h | RSI dip-buy | −48.5% | −60.6% | −89% | 19 | 48% | 1/4 | fails |
| USD | unseen | PLSX | 1h | EMA crossover | −75.5% | −89.2% | −89% | 58 | 41% | 1/4 | fails |
| USD | unseen | PLSX | 1h | Supertrend flip | −99.6% | −100.0% | −89% | 247 | 0% | 0/4 | fails |
| USD | unseen | PLSX | 1h | Trend Shield (price above its average) | −99.8% | −100.0% | −89% | 359 | 1% | 0/4 | fails |
| USD | unseen | PLSX | 4h | RSI dip-buy | +200.6% | +143.2% | −88% | 15 | 99% | 3/4 | maybe |
| USD | unseen | PLSX | 4h | Liquidity Breakout | +1.4% | +2.1% | −88% | 18 | 95% | 2/4 | maybe |
| USD | unseen | PLSX | 4h | Volatility Snapback | −2.6% | −5.0% | −88% | 14 | 79% | 1/4 | fails |
| USD | unseen | PLSX | 4h | Squeeze Breakout | −5.7% | −23.9% | −88% | 18 | 89% | 2/4 | fails |
| USD | unseen | PLSX | 4h | Trend Momentum Reclaim | −6.1% | −7.7% | −88% | 6 | 27% | 0/4 | too-few |
| USD | unseen | PLSX | 4h | MACD Momentum Cross | −6.7% | −10.9% | −88% | 18 | 80% | 2/4 | fails |
| USD | unseen | PLSX | 4h | AI learner (all rules + filters) | −8.2% |  | −88% | 8 | FAILS OOS | 0/4 | fails |
| USD | unseen | PLSX | 4h | Supertrend Flip | −10.5% | −9.3% | −88% | 8 | 18% | 1/4 | too-few |
| USD | unseen | PLSX | 4h | EMA Pullback Sniper | −12.1% | −31.2% | −88% | 30 | 69% | 1/4 | fails |
| USD | unseen | PLSX | 4h | Stoch RSI Dip Buy | −16.6% | −22.7% | −88% | 27 | 43% | 1/4 | fails |
| USD | unseen | PLSX | 4h | EMA crossover | −73.1% | −81.1% | −88% | 25 | 29% | 1/4 | fails |
| USD | unseen | PLSX | 4h | Trend Shield (price above its average) | −80.1% | −94.3% | −88% | 88 | 40% | 1/4 | fails |
| USD | unseen | PLSX | 4h | Supertrend flip | −94.6% | −98.7% | −88% | 98 | 8% | 0/4 | fails |
| USD | unseen | PLSX | 1D | Supertrend flip | +14.1% | +4.9% | −90% | 6 | 83% | 2/3 | too-few |
| USD | unseen | PLSX | 1D | AI learner (all rules + filters) | +8.8% |  | −90% | 4 | LOW SAMPLE | 2/3 | maybe |
| USD | unseen | PLSX | 1D | Volatility Snapback | +0.5% | −0.6% | −90% | 6 | 87% | 1/3 | too-few |
| USD | unseen | PLSX | 1D | EMA Pullback Sniper | +0.5% | −9.7% | −90% | 5 | 83% | 1/3 | too-few |
| USD | unseen | PLSX | 1D | Stoch RSI Dip Buy | −0.0% | −0.7% | −90% | 4 | 64% | 1/3 | too-few |
| USD | unseen | PLSX | 1D | Liquidity Breakout | −0.1% | −2.3% | −90% | 7 | 82% | 0/3 | too-few |
| USD | unseen | PLSX | 1D | Trend Momentum Reclaim | −3.1% | −6.9% | −90% | 3 | 59% | 0/3 | too-few |
| USD | unseen | PLSX | 1D | MACD Momentum Cross | −3.5% | −4.6% | −90% | 6 | 60% | 0/3 | too-few |
| USD | unseen | PLSX | 1D | Supertrend Flip | −4.1% | −5.1% | −90% | 6 | 49% | 2/3 | too-few |
| USD | unseen | PLSX | 1D | Squeeze Breakout | −7.2% | −8.0% | −90% | 5 | 14% | 0/3 | too-few |
| USD | unseen | PLSX | 1D | RSI dip-buy | −41.0% | −45.0% | −90% | 5 | 90% | 1/3 | too-few |
| USD | unseen | PLSX | 1D | Trend Shield (price above its average) | −42.7% | −66.5% | −90% | 38 | 69% | 1/3 | fails |
| USD | unseen | PLSX | 1D | EMA crossover | −51.5% | −60.8% | −90% | 15 | 51% | 1/3 | fails |
| USD | unseen | HEX | 15m | RSI dip-buy | +206.1% | −76.9% | −92% | 183 | 100% | 3/4 | maybe |
| USD | unseen | HEX | 15m | Stoch RSI Dip Buy | +0.2% | −13.7% | −92% | 14 | 74% | 2/4 | fails |
| USD | unseen | HEX | 15m | Trend Momentum Reclaim | −5.6% | −16.6% | −92% | 19 | 73% | 3/4 | fails |
| USD | unseen | HEX | 15m | Supertrend Flip | −6.6% | −11.5% | −92% | 12 | 38% | 0/4 | fails |
| USD | unseen | HEX | 15m | MACD Momentum Cross | −7.3% | −21.0% | −92% | 27 | 71% | 0/4 | fails |
| USD | unseen | HEX | 15m | Volatility Snapback | −11.1% | −31.8% | −92% | 36 | 69% | 2/4 | fails |
| USD | unseen | HEX | 15m | AI learner (all rules + filters) | −13.6% |  | −92% | 35 | FAILS OOS | 0/4 | fails |
| USD | unseen | HEX | 15m | EMA Pullback Sniper | −14.5% | −32.0% | −92% | 26 | 37% | 0/4 | fails |
| USD | unseen | HEX | 15m | Liquidity Breakout | −16.7% | −34.6% | −92% | 31 | 63% | 1/4 | fails |
| USD | unseen | HEX | 15m | Squeeze Breakout | −19.0% | −39.9% | −92% | 42 | 61% | 0/4 | fails |
| USD | unseen | HEX | 15m | EMA crossover | −99.5% | −100.0% | −92% | 236 | 0% | 0/4 | fails |
| USD | unseen | HEX | 15m | Supertrend flip | −100.0% | −100.0% | −92% | 1259 | 0% | 0/4 | fails |
| USD | unseen | HEX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −92% | 1308 | 0% | 0/4 | fails |
| USD | unseen | HEX | 1h | EMA crossover | +8.8% | −41.6% | −91% | 44 | 86% | 2/4 | fails |
| USD | unseen | HEX | 1h | Squeeze Breakout | −0.1% | −18.7% | −91% | 30 | 96% | 1/4 | fails |
| USD | unseen | HEX | 1h | MACD Momentum Cross | −4.6% | −39.1% | −91% | 30 | 93% | 3/4 | fails |
| USD | unseen | HEX | 1h | EMA Pullback Sniper | −8.7% | −24.9% | −91% | 27 | 56% | 2/4 | fails |
| USD | unseen | HEX | 1h | Supertrend Flip | −14.7% | −19.2% | −91% | 17 | 52% | 1/4 | fails |
| USD | unseen | HEX | 1h | Volatility Snapback | −16.8% | −27.7% | −91% | 24 | 54% | 0/4 | fails |
| USD | unseen | HEX | 1h | AI learner (all rules + filters) | −18.4% |  | −91% | 24 | FAILS OOS | 1/4 | fails |
| USD | unseen | HEX | 1h | Stoch RSI Dip Buy | −20.7% | −28.2% | −91% | 20 | 8% | 0/4 | fails |
| USD | unseen | HEX | 1h | Liquidity Breakout | −22.8% | −35.6% | −91% | 34 | 16% | 0/4 | fails |
| USD | unseen | HEX | 1h | Trend Momentum Reclaim | −25.0% | −31.1% | −91% | 18 | 8% | 0/4 | fails |
| USD | unseen | HEX | 1h | RSI dip-buy | −69.7% | −74.8% | −91% | 13 | 6% | 1/4 | fails |
| USD | unseen | HEX | 1h | Trend Shield (price above its average) | −99.3% | −100.0% | −91% | 312 | 5% | 0/4 | fails |
| USD | unseen | HEX | 1h | Supertrend flip | −99.9% | −100.0% | −91% | 242 | 0% | 0/4 | fails |
| USD | unseen | HEX | 4h | Squeeze Breakout | −0.7% | −7.3% | −92% | 10 | 84% | 2/4 | fails |
| USD | unseen | HEX | 4h | RSI dip-buy | −5.8% | −15.9% | −92% | 8 | 77% | 1/4 | too-few |
| USD | unseen | HEX | 4h | MACD Momentum Cross | −6.1% | −14.1% | −92% | 16 | 75% | 1/4 | fails |
| USD | unseen | HEX | 4h | Volatility Snapback | −7.6% | −19.7% | −92% | 20 | 83% | 2/4 | fails |
| USD | unseen | HEX | 4h | Supertrend Flip | −8.3% | −24.5% | −92% | 17 | 74% | 1/4 | fails |
| USD | unseen | HEX | 4h | Liquidity Breakout | −10.6% | −12.4% | −92% | 15 | 26% | 2/4 | fails |
| USD | unseen | HEX | 4h | Stoch RSI Dip Buy | −10.8% | −14.5% | −92% | 16 | 39% | 0/4 | fails |
| USD | unseen | HEX | 4h | AI learner (all rules + filters) | −15.8% |  | −92% | 10 | FAILS OOS | 0/4 | fails |
| USD | unseen | HEX | 4h | EMA Pullback Sniper | −16.0% | −17.9% | −92% | 10 | 1% | 0/4 | fails |
| USD | unseen | HEX | 4h | Trend Momentum Reclaim | −17.9% | −24.6% | −92% | 19 | 21% | 0/4 | fails |
| USD | unseen | HEX | 4h | EMA crossover | −54.0% | −79.5% | −92% | 57 | 61% | 1/4 | fails |
| USD | unseen | HEX | 4h | Supertrend flip | −72.6% | −83.3% | −92% | 35 | 45% | 0/4 | fails |
| USD | unseen | HEX | 4h | Trend Shield (price above its average) | −86.1% | −97.7% | −92% | 128 | 38% | 1/4 | fails |
| USD | unseen | HEX | 1D | MACD Momentum Cross | +1.4% | +0.5% | −92% | 5 | 94% | 2/3 | too-few |
| USD | unseen | HEX | 1D | AI learner (all rules + filters) | −2.5% |  | −92% | 6 | LOW SAMPLE | 1/3 | fails |
| USD | unseen | HEX | 1D | Squeeze Breakout | −4.6% | −5.4% | −92% | 5 | 56% | 0/3 | too-few |
| USD | unseen | HEX | 1D | Liquidity Breakout | −6.1% | −7.9% | −92% | 11 | 73% | 1/3 | fails |
| USD | unseen | HEX | 1D | Trend Momentum Reclaim | −6.9% | −7.7% | −92% | 5 | 38% | 0/3 | too-few |
| USD | unseen | HEX | 1D | EMA Pullback Sniper | −9.5% | −10.6% | −92% | 7 | 25% | 1/3 | too-few |
| USD | unseen | HEX | 1D | Stoch RSI Dip Buy | −11.3% | −12.3% | −92% | 7 | 22% | 0/3 | too-few |
| USD | unseen | HEX | 1D | Volatility Snapback | −11.6% | −12.8% | −92% | 8 | 18% | 0/3 | too-few |
| USD | unseen | HEX | 1D | Supertrend Flip | −12.6% | −13.4% | −92% | 6 | 7% | 0/3 | too-few |
| USD | unseen | HEX | 1D | EMA crossover | −33.1% | −46.6% | −92% | 16 | 66% | 1/3 | fails |
| USD | unseen | HEX | 1D | Trend Shield (price above its average) | −45.0% | −70.0% | −92% | 43 | 68% | 1/3 | fails |
| USD | unseen | HEX | 1D | Supertrend flip | −62.4% | −69.6% | −92% | 15 | 39% | 1/3 | fails |
| USD | unseen | HEX | 1D | RSI dip-buy | −74.3% | −76.1% | −92% | 5 | 60% | 1/3 | too-few |
| USD | unseen | INC | 15m | RSI dip-buy | +36.1% | −94.2% | −91% | 223 | 100% | 2/4 | maybe |
| USD | unseen | INC | 15m | MACD Momentum Cross | +0.9% | −21.2% | −91% | 18 | 94% | 1/4 | maybe |
| USD | unseen | INC | 15m | Squeeze Breakout | −2.8% | −17.6% | −91% | 20 | 96% | 1/4 | fails |
| USD | unseen | INC | 15m | EMA Pullback Sniper | −3.2% | −15.0% | −91% | 19 | 56% | 2/4 | fails |
| USD | unseen | INC | 15m | Stoch RSI Dip Buy | −3.6% | −10.5% | −91% | 12 | 34% | 0/4 | fails |
| USD | unseen | INC | 15m | Trend Momentum Reclaim | −3.7% | −21.5% | −91% | 23 | 93% | 2/4 | fails |
| USD | unseen | INC | 15m | Supertrend Flip | −10.9% | −28.6% | −91% | 30 | 3% | 1/4 | fails |
| USD | unseen | INC | 15m | AI learner (all rules + filters) | −13.4% |  | −91% | 22 | FAILS OOS | 1/4 | fails |
| USD | unseen | INC | 15m | Liquidity Breakout | −18.2% | −35.4% | −91% | 40 | 95% | 0/4 | fails |
| USD | unseen | INC | 15m | Volatility Snapback | −23.3% | −36.3% | −91% | 36 | 4% | 0/4 | fails |
| USD | unseen | INC | 15m | EMA crossover | −100.0% | −100.0% | −91% | 246 | 0% | 0/4 | fails |
| USD | unseen | INC | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −91% | 1151 | 0% | 0/4 | fails |
| USD | unseen | INC | 15m | Supertrend flip | −100.0% | −100.0% | −91% | 1576 | 0% | 0/4 | fails |
| USD | unseen | INC | 1h | AI learner (all rules + filters) | +5.2% |  | −90% | 21 | MARGINAL | 2/4 | maybe |
| USD | unseen | INC | 1h | Volatility Snapback | +0.5% | −12.0% | −90% | 21 | 93% | 1/4 | maybe |
| USD | unseen | INC | 1h | EMA Pullback Sniper | −0.9% | −22.1% | −90% | 24 | 80% | 1/4 | fails |
| USD | unseen | INC | 1h | Stoch RSI Dip Buy | −6.0% | −15.7% | −90% | 25 | 91% | 1/4 | fails |
| USD | unseen | INC | 1h | Trend Momentum Reclaim | −6.1% | −15.8% | −90% | 26 | 54% | 1/4 | fails |
| USD | unseen | INC | 1h | Squeeze Breakout | −14.5% | −19.8% | −90% | 18 | 23% | 0/4 | fails |
| USD | unseen | INC | 1h | Supertrend Flip | −15.5% | −25.7% | −90% | 26 | 62% | 0/4 | fails |
| USD | unseen | INC | 1h | MACD Momentum Cross | −22.7% | −31.6% | −90% | 27 | 31% | 1/4 | fails |
| USD | unseen | INC | 1h | Liquidity Breakout | −24.7% | −35.2% | −90% | 29 | 30% | 0/4 | fails |
| USD | unseen | INC | 1h | RSI dip-buy | −43.5% | −59.2% | −90% | 23 | 44% | 0/4 | fails |
| USD | unseen | INC | 1h | EMA crossover | −98.4% | −99.6% | −90% | 95 | 0% | 0/4 | fails |
| USD | unseen | INC | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −90% | 384 | 0% | 0/4 | fails |
| USD | unseen | INC | 1h | Supertrend flip | −100.0% | −100.0% | −90% | 327 | 0% | 0/4 | fails |
| USD | unseen | INC | 4h | RSI dip-buy | +7.4% | +4.4% | −89% | 2 | 74% | 1/4 | too-few |
| USD | unseen | INC | 4h | Trend Momentum Reclaim | +0.5% | −2.1% | −89% | 9 | 82% | 2/4 | too-few |
| USD | unseen | INC | 4h | Volatility Snapback | −2.9% | −7.0% | −89% | 6 | 58% | 2/4 | too-few |
| USD | unseen | INC | 4h | Squeeze Breakout | −5.5% | −7.7% | −89% | 9 | 61% | 2/4 | too-few |
| USD | unseen | INC | 4h | Liquidity Breakout | −5.8% | −8.0% | −89% | 9 | 48% | 1/4 | too-few |
| USD | unseen | INC | 4h | AI learner (all rules + filters) | −5.9% |  | −89% | 16 | FAILS OOS | 1/4 | fails |
| USD | unseen | INC | 4h | Supertrend Flip | −11.0% | −17.3% | −89% | 16 | 33% | 0/4 | fails |
| USD | unseen | INC | 4h | Stoch RSI Dip Buy | −11.9% | −15.1% | −89% | 14 | 28% | 0/4 | fails |
| USD | unseen | INC | 4h | MACD Momentum Cross | −15.0% | −17.4% | −89% | 10 | 8% | 0/4 | fails |
| USD | unseen | INC | 4h | EMA Pullback Sniper | −23.3% | −27.3% | −89% | 20 | 7% | 0/4 | fails |
| USD | unseen | INC | 4h | EMA crossover | −88.5% | −94.2% | −89% | 48 | 7% | 0/4 | fails |
| USD | unseen | INC | 4h | Supertrend flip | −97.0% | −98.8% | −89% | 63 | 1% | 0/4 | fails |
| USD | unseen | INC | 4h | Trend Shield (price above its average) | −99.3% | −99.9% | −89% | 126 | 0% | 0/4 | fails |
| USD | unseen | INC | 1D | RSI dip-buy | +33.2% | +27.7% | −88% | 3 | 99% | 2/3 | too-few |
| USD | unseen | INC | 1D | Volatility Snapback | +1.6% | +1.1% | −88% | 9 | 89% | 1/3 | too-few |
| USD | unseen | INC | 1D | Stoch RSI Dip Buy | −4.8% | −5.6% | −88% | 5 | 52% | 1/3 | too-few |
| USD | unseen | INC | 1D | AI learner (all rules + filters) | −5.0% |  | −88% | 10 | FAILS OOS | 1/3 | fails |
| USD | unseen | INC | 1D | MACD Momentum Cross | −7.6% | −8.9% | −88% | 8 | 46% | 0/3 | too-few |
| USD | unseen | INC | 1D | EMA Pullback Sniper | −8.9% | −10.9% | −88% | 13 | 64% | 1/3 | fails |
| USD | unseen | INC | 1D | Trend Momentum Reclaim | −9.3% | −11.5% | −88% | 14 | 61% | 1/3 | fails |
| USD | unseen | INC | 1D | Liquidity Breakout | −10.6% | −11.3% | −88% | 5 | 23% | 0/3 | too-few |
| USD | unseen | INC | 1D | Supertrend Flip | −10.6% | −11.3% | −88% | 5 | 11% | 0/3 | too-few |
| USD | unseen | INC | 1D | Squeeze Breakout | −11.4% | −13.1% | −88% | 10 | 21% | 0/3 | fails |
| USD | unseen | INC | 1D | Supertrend flip | −63.8% | −68.1% | −88% | 9 | 14% | 1/3 | too-few |
| USD | unseen | INC | 1D | EMA crossover | −68.5% | −75.2% | −88% | 17 | 25% | 1/3 | fails |
| USD | unseen | INC | 1D | Trend Shield (price above its average) | −81.1% | −87.4% | −88% | 29 | 14% | 1/3 | fails |
| USD | unseen | eHEX | 15m | RSI dip-buy | +55.6% | −77.5% | −82% | 137 | 100% | 2/4 | maybe |
| USD | unseen | eHEX | 15m | Stoch RSI Dip Buy | −6.7% | −16.8% | −82% | 26 | 83% | 1/4 | fails |
| USD | unseen | eHEX | 15m | Volatility Snapback | −12.2% | −27.2% | −82% | 29 | 48% | 0/4 | fails |
| USD | unseen | eHEX | 15m | Liquidity Breakout | −12.2% | −33.4% | −82% | 44 | 48% | 1/4 | fails |
| USD | unseen | eHEX | 15m | Supertrend Flip | −14.9% | −27.7% | −82% | 27 | 64% | 0/4 | fails |
| USD | unseen | eHEX | 15m | Squeeze Breakout | −17.5% | −32.0% | −82% | 32 | 39% | 0/4 | fails |
| USD | unseen | eHEX | 15m | Trend Momentum Reclaim | −20.9% | −34.7% | −82% | 40 | 42% | 0/4 | fails |
| USD | unseen | eHEX | 15m | AI learner (all rules + filters) | −21.2% |  | −82% | 36 | FAILS OOS | 0/4 | fails |
| USD | unseen | eHEX | 15m | EMA Pullback Sniper | −31.6% | −47.5% | −82% | 43 | 11% | 0/4 | fails |
| USD | unseen | eHEX | 15m | MACD Momentum Cross | −37.7% | −53.4% | −82% | 50 | 9% | 0/4 | fails |
| USD | unseen | eHEX | 15m | EMA crossover | −99.7% | −100.0% | −82% | 221 | 0% | 1/4 | fails |
| USD | unseen | eHEX | 15m | Supertrend flip | −100.0% | −100.0% | −82% | 1114 | 0% | 0/4 | fails |
| USD | unseen | eHEX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −82% | 1297 | 0% | 0/4 | fails |
| USD | unseen | eHEX | 1h | RSI dip-buy | +166.4% | +43.0% | −79% | 44 | 95% | 3/4 | maybe |
| USD | unseen | eHEX | 1h | Volatility Snapback | −3.2% | −28.8% | −79% | 28 | 95% | 2/4 | fails |
| USD | unseen | eHEX | 1h | EMA Pullback Sniper | −6.2% | −40.6% | −79% | 47 | 89% | 2/4 | fails |
| USD | unseen | eHEX | 1h | Trend Momentum Reclaim | −6.9% | −31.7% | −79% | 37 | 88% | 2/4 | fails |
| USD | unseen | eHEX | 1h | AI learner (all rules + filters) | −7.1% |  | −79% | 33 | FAILS OOS | 1/4 | fails |
| USD | unseen | eHEX | 1h | Liquidity Breakout | −13.3% | −36.3% | −79% | 36 | 42% | 1/4 | fails |
| USD | unseen | eHEX | 1h | Squeeze Breakout | −23.0% | −35.9% | −79% | 27 | 61% | 0/4 | fails |
| USD | unseen | eHEX | 1h | MACD Momentum Cross | −25.1% | −38.1% | −79% | 25 | 4% | 1/4 | fails |
| USD | unseen | eHEX | 1h | Supertrend Flip | −29.5% | −45.4% | −79% | 39 | 26% | 0/4 | fails |
| USD | unseen | eHEX | 1h | Stoch RSI Dip Buy | −33.2% | −52.7% | −79% | 51 | 47% | 0/4 | fails |
| USD | unseen | eHEX | 1h | EMA crossover | −33.5% | −67.6% | −79% | 51 | 76% | 2/4 | fails |
| USD | unseen | eHEX | 1h | Supertrend flip | −99.0% | −99.9% | −79% | 176 | 0% | 0/4 | fails |
| USD | unseen | eHEX | 1h | Trend Shield (price above its average) | −99.6% | −100.0% | −79% | 330 | 1% | 0/4 | fails |
| USD | unseen | eHEX | 4h | RSI dip-buy | +263.3% | +162.5% | −82% | 23 | 98% | 4/4 | works |
| USD | unseen | eHEX | 4h | AI learner (all rules + filters) | +5.1% |  | −82% | 13 | MARGINAL | 2/4 | maybe |
| USD | unseen | eHEX | 4h | Squeeze Breakout | −6.0% | −10.0% | −82% | 11 | 52% | 1/4 | fails |
| USD | unseen | eHEX | 4h | EMA Pullback Sniper | −6.4% | −11.8% | −82% | 17 | 57% | 1/4 | fails |
| USD | unseen | eHEX | 4h | Stoch RSI Dip Buy | −12.0% | −14.5% | −82% | 12 | 14% | 0/4 | fails |
| USD | unseen | eHEX | 4h | Supertrend Flip | −12.5% | −14.8% | −82% | 11 | 23% | 0/4 | fails |
| USD | unseen | eHEX | 4h | Volatility Snapback | −14.2% | −18.2% | −82% | 10 | 22% | 1/4 | fails |
| USD | unseen | eHEX | 4h | Liquidity Breakout | −14.2% | −20.9% | −82% | 24 | 26% | 1/4 | fails |
| USD | unseen | eHEX | 4h | MACD Momentum Cross | −18.7% | −27.9% | −82% | 24 | 63% | 1/4 | fails |
| USD | unseen | eHEX | 4h | Trend Momentum Reclaim | −26.4% | −32.4% | −82% | 18 | 2% | 0/4 | fails |
| USD | unseen | eHEX | 4h | EMA crossover | −57.7% | −80.5% | −82% | 55 | 53% | 2/4 | fails |
| USD | unseen | eHEX | 4h | Supertrend flip | −72.3% | −81.9% | −82% | 30 | 31% | 1/4 | fails |
| USD | unseen | eHEX | 4h | Trend Shield (price above its average) | −87.5% | −96.7% | −82% | 94 | 23% | 1/4 | fails |
| USD | unseen | eHEX | 1D | Volatility Snapback | −1.4% | −3.1% | −88% | 10 | 90% | 2/3 | fails |
| USD | unseen | eHEX | 1D | Stoch RSI Dip Buy | −1.6% | −2.7% | −88% | 6 | 79% | 1/3 | too-few |
| USD | unseen | eHEX | 1D | Squeeze Breakout | −4.6% | −5.4% | −88% | 5 | 47% | 1/3 | too-few |
| USD | unseen | eHEX | 1D | Supertrend Flip | −5.0% | −8.8% | −88% | 5 | 38% | 1/3 | too-few |
| USD | unseen | eHEX | 1D | AI learner (all rules + filters) | −5.9% |  | −88% | 6 | LOW SAMPLE | 0/3 | fails |
| USD | unseen | eHEX | 1D | Liquidity Breakout | −6.0% | −7.0% | −88% | 6 | 28% | 0/3 | too-few |
| USD | unseen | eHEX | 1D | MACD Momentum Cross | −11.2% | −15.7% | −88% | 11 | 51% | 1/3 | fails |
| USD | unseen | eHEX | 1D | EMA Pullback Sniper | −12.3% | −13.6% | −88% | 9 | 5% | 0/3 | too-few |
| USD | unseen | eHEX | 1D | Trend Momentum Reclaim | −16.4% | −16.2% | −88% | 8 | 2% | 0/3 | too-few |
| USD | unseen | eHEX | 1D | Supertrend flip | −45.7% | −50.8% | −88% | 7 | 48% | 1/3 | too-few |
| USD | unseen | eHEX | 1D | RSI dip-buy | −56.6% | −57.8% | −88% | 2 | 82% | 0/3 | too-few |
| USD | unseen | eHEX | 1D | EMA crossover | −63.9% | −70.0% | −88% | 13 | 31% | 1/3 | fails |
| USD | unseen | eHEX | 1D | Trend Shield (price above its average) | −91.3% | −95.7% | −88% | 51 | 7% | 1/3 | fails |
| USD | unseen | PRVX | 15m | EMA crossover | +95.3% | +29.7% | −33% | 29 | 100% | 2/4 | maybe |
| USD | unseen | PRVX | 15m | Trend Shield (price above its average) | +47.7% | −62.5% | −33% | 97 | 100% | 3/4 | maybe |
| USD | unseen | PRVX | 15m | Volatility Snapback | −9.2% | −25.5% | −33% | 26 | 78% | 0/4 | fails |
| USD | unseen | PRVX | 15m | Supertrend Flip | −9.7% | −27.0% | −33% | 24 | 45% | 1/4 | fails |
| USD | unseen | PRVX | 15m | MACD Momentum Cross | −13.5% | −37.4% | −33% | 32 | 45% | 1/4 | fails |
| USD | unseen | PRVX | 15m | Squeeze Breakout | −13.6% | −31.3% | −33% | 26 | 39% | 0/4 | fails |
| USD | unseen | PRVX | 15m | Liquidity Breakout | −14.1% | −48.3% | −33% | 37 | 35% | 0/4 | fails |
| USD | unseen | PRVX | 15m | Stoch RSI Dip Buy | −19.5% | −51.2% | −33% | 45 | 28% | 0/4 | fails |
| USD | unseen | PRVX | 15m | Trend Momentum Reclaim | −20.1% | −61.8% | −33% | 53 | 18% | 0/4 | fails |
| USD | unseen | PRVX | 15m | EMA Pullback Sniper | −20.8% | −73.7% | −33% | 63 | 11% | 0/4 | fails |
| USD | unseen | PRVX | 15m | AI learner (all rules + filters) | −23.8% |  | −33% | 56 | FAILS OOS | 0/4 | fails |
| USD | unseen | PRVX | 15m | Supertrend flip | −78.9% | −99.7% | −33% | 294 | 86% | 1/4 | fails |
| USD | unseen | PRVX | 15m | RSI dip-buy | −87.2% | −96.2% | −33% | 85 | 2% | 0/4 | fails |
| USD | unseen | PRVX | 1h | Supertrend flip | +31.3% | −46.1% | −34% | 63 | 99% | 2/4 | maybe |
| USD | unseen | PRVX | 1h | EMA Pullback Sniper | +7.9% | −23.2% | −34% | 29 | 93% | 2/4 | maybe |
| USD | unseen | PRVX | 1h | Stoch RSI Dip Buy | +4.8% | −4.6% | −34% | 13 | 85% | 1/4 | fails |
| USD | unseen | PRVX | 1h | Squeeze Breakout | +4.8% | −7.5% | −34% | 11 | 82% | 3/4 | fails |
| USD | unseen | PRVX | 1h | Trend Shield (price above its average) | +1.1% | −45.7% | −34% | 44 | 89% | 2/4 | fails |
| USD | unseen | PRVX | 1h | Liquidity Breakout | −1.3% | −13.3% | −34% | 18 | 54% | 1/4 | fails |
| USD | unseen | PRVX | 1h | Supertrend Flip | −2.6% | −10.9% | −34% | 12 | 46% | 1/4 | fails |
| USD | unseen | PRVX | 1h | AI learner (all rules + filters) | −4.6% |  | −34% | 20 | FAILS OOS | 1/4 | fails |
| USD | unseen | PRVX | 1h | Volatility Snapback | −4.8% | −5.7% | −34% | 3 | 13% | 0/4 | too-few |
| USD | unseen | PRVX | 1h | MACD Momentum Cross | −5.7% | −9.0% | −34% | 11 | 32% | 1/4 | fails |
| USD | unseen | PRVX | 1h | Trend Momentum Reclaim | −6.6% | −23.0% | −34% | 16 | 23% | 1/4 | fails |
| USD | unseen | PRVX | 1h | EMA crossover | −41.6% | −60.7% | −34% | 28 | 43% | 2/4 | fails |
| USD | unseen | PRVX | 1h | RSI dip-buy | −62.1% | −69.3% | −34% | 15 | 14% | 2/4 | fails |
| USD | unseen | PRVX | 4h | EMA crossover | +50.9% | +15.4% | −30% | 19 | 90% | 1/3 | maybe |
| USD | unseen | PRVX | 4h | Supertrend flip | +50.2% | +19.8% | −30% | 16 | 91% | 1/3 | maybe |
| USD | unseen | PRVX | 4h | Trend Shield (price above its average) | +41.7% | −0.5% | −30% | 25 | 87% | 1/3 | fails |
| USD | unseen | PRVX | 4h | Trend Momentum Reclaim | +9.7% | +2.4% | −30% | 7 | 100% | 1/3 | too-few |
| USD | unseen | PRVX | 4h | Liquidity Breakout | +7.0% | +4.5% | −30% | 11 | 82% | 2/3 | fails |
| USD | unseen | PRVX | 4h | EMA Pullback Sniper | +5.8% | +2.2% | −30% | 10 | 60% | 1/3 | fails |
| USD | unseen | PRVX | 4h | Squeeze Breakout | −1.4% | −3.9% | −30% | 6 | 71% | 0/3 | too-few |
| USD | unseen | PRVX | 4h | MACD Momentum Cross | −1.5% | −9.3% | −30% | 8 | 80% | 1/3 | too-few |
| USD | unseen | PRVX | 4h | AI learner (all rules + filters) | −2.7% |  | −30% | 14 | FAILS OOS | 1/3 | fails |
| USD | unseen | PRVX | 4h | Stoch RSI Dip Buy | −5.6% | −8.9% | −30% | 11 | 9% | 0/3 | fails |
| USD | unseen | PRVX | 4h | Supertrend Flip | −5.8% | −10.4% | −30% | 11 | 42% | 1/3 | fails |
| USD | unseen | PRVX | 4h | Volatility Snapback | −9.2% | −13.4% | −30% | 7 | 11% | 0/3 | too-few |
| USD | unseen | PRVX | 4h | RSI dip-buy | −22.2% | −25.4% | −30% | 3 | 25% | 2/3 | too-few |
| PLS | full | PLSX | 15m | Volatility Snapback | −95.1% | −100.0% | +164% | 604 | 99% | 0/4 | fails |
| PLS | full | PLSX | 15m | Squeeze Breakout | −99.2% | −100.0% | +164% | 862 | 27% | 0/4 | fails |
| PLS | full | PLSX | 15m | RSI dip-buy | −99.9% | −100.0% | +164% | 727 | 0% | 0/4 | fails |
| PLS | full | PLSX | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | +164% | 1440 | 40% | 0/4 | fails |
| PLS | full | PLSX | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | +164% | 1873 | 50% | 0/4 | fails |
| PLS | full | PLSX | 15m | MACD Momentum Cross | −100.0% | −100.0% | +164% | 1890 | 14% | 0/4 | fails |
| PLS | full | PLSX | 15m | Liquidity Breakout | −100.0% | −100.0% | +164% | 1924 | 27% | 0/4 | fails |
| PLS | full | PLSX | 15m | Supertrend Flip | −100.0% | −100.0% | +164% | 2727 | 28% | 0/4 | fails |
| PLS | full | PLSX | 15m | EMA Pullback Sniper | −100.0% | −100.0% | +164% | 3274 | 3% | 0/4 | fails |
| PLS | full | PLSX | 15m | EMA crossover | −100.0% | −100.0% | +164% | 2781 | 0% | 0/4 | fails |
| PLS | full | PLSX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | +164% | 3753 | 0% | 0/4 | fails |
| PLS | full | PLSX | 15m | Supertrend flip | −100.0% | −100.0% | +164% | 3480 | 0% | 0/4 | fails |
| PLS | full | PLSX | 1h | RSI dip-buy | −12.0% | −86.4% | +162% | 132 | 88% | 2/4 | fails |
| PLS | full | PLSX | 1h | Volatility Snapback | −36.4% | −61.8% | +162% | 76 | 40% | 0/4 | fails |
| PLS | full | PLSX | 1h | Squeeze Breakout | −80.5% | −97.1% | +162% | 262 | 21% | 0/4 | fails |
| PLS | full | PLSX | 1h | Stoch RSI Dip Buy | −90.7% | −99.8% | +162% | 429 | 93% | 0/4 | fails |
| PLS | full | PLSX | 1h | Liquidity Breakout | −97.0% | −100.0% | +162% | 510 | 4% | 0/4 | fails |
| PLS | full | PLSX | 1h | Supertrend Flip | −97.9% | −100.0% | +162% | 614 | 44% | 0/4 | fails |
| PLS | full | PLSX | 1h | Trend Momentum Reclaim | −98.3% | −100.0% | +162% | 694 | 89% | 0/4 | fails |
| PLS | full | PLSX | 1h | MACD Momentum Cross | −98.5% | −100.0% | +162% | 660 | 11% | 0/4 | fails |
| PLS | full | PLSX | 1h | EMA Pullback Sniper | −99.9% | −100.0% | +162% | 1166 | 9% | 0/4 | fails |
| PLS | full | PLSX | 1h | Supertrend flip | −100.0% | −100.0% | +162% | 658 | 0% | 0/4 | fails |
| PLS | full | PLSX | 1h | EMA crossover | −100.0% | −100.0% | +162% | 723 | 0% | 0/4 | fails |
| PLS | full | PLSX | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | +162% | 1165 | 0% | 0/4 | fails |
| PLS | full | PLSX | 4h | RSI dip-buy | +106.0% | +34.8% | +61% | 30 | 97% | 3/4 | maybe |
| PLS | full | PLSX | 4h | Volatility Snapback | −2.4% | −11.3% | +61% | 13 | 94% | 1/4 | fails |
| PLS | full | PLSX | 4h | Squeeze Breakout | −31.9% | −55.1% | +61% | 59 | 75% | 0/4 | fails |
| PLS | full | PLSX | 4h | Liquidity Breakout | −59.6% | −80.8% | +61% | 109 | 40% | 0/4 | fails |
| PLS | full | PLSX | 4h | Stoch RSI Dip Buy | −61.8% | −83.9% | +61% | 113 | 16% | 0/4 | fails |
| PLS | full | PLSX | 4h | Supertrend Flip | −68.2% | −85.4% | +61% | 118 | 9% | 0/4 | fails |
| PLS | full | PLSX | 4h | MACD Momentum Cross | −74.9% | −91.4% | +61% | 154 | 12% | 0/4 | fails |
| PLS | full | PLSX | 4h | Trend Momentum Reclaim | −82.6% | −96.1% | +61% | 179 | 3% | 0/4 | fails |
| PLS | full | PLSX | 4h | EMA Pullback Sniper | −91.1% | −99.3% | +61% | 275 | 9% | 0/4 | fails |
| PLS | full | PLSX | 4h | Supertrend flip | −91.3% | −98.4% | +61% | 121 | 0% | 0/4 | fails |
| PLS | full | PLSX | 4h | EMA crossover | −95.2% | −99.7% | +61% | 187 | 0% | 0/4 | fails |
| PLS | full | PLSX | 4h | Trend Shield (price above its average) | −99.6% | −100.0% | +61% | 340 | 0% | 0/4 | fails |
| PLS | full | PLSX | 1D | Supertrend flip | +36.5% | +15.2% | +120% | 12 | 51% | 3/4 | fails |
| PLS | full | PLSX | 1D | RSI dip-buy | +19.9% | +11.8% | +120% | 5 | 39% | 2/4 | too-few |
| PLS | full | PLSX | 1D | Supertrend Flip | +13.9% | +1.9% | +120% | 12 | 100% | 3/4 | maybe |
| PLS | full | PLSX | 1D | EMA crossover | +13.4% | −23.7% | +120% | 28 | 49% | 1/4 | fails |
| PLS | full | PLSX | 1D | Liquidity Breakout | −0.2% | −12.6% | +120% | 18 | 94% | 2/4 | fails |
| PLS | full | PLSX | 1D | Volatility Snapback | −3.6% | −4.1% | +120% | 3 | 34% | 0/4 | too-few |
| PLS | full | PLSX | 1D | Stoch RSI Dip Buy | −8.9% | −15.9% | +120% | 18 | 81% | 0/4 | fails |
| PLS | full | PLSX | 1D | Squeeze Breakout | −11.2% | −12.5% | +120% | 9 | 15% | 0/4 | too-few |
| PLS | full | PLSX | 1D | MACD Momentum Cross | −15.6% | −22.8% | +120% | 21 | 51% | 0/4 | fails |
| PLS | full | PLSX | 1D | EMA Pullback Sniper | −15.9% | −31.0% | +120% | 39 | 86% | 0/4 | fails |
| PLS | full | PLSX | 1D | Trend Momentum Reclaim | −19.3% | −26.3% | +120% | 31 | 58% | 0/4 | fails |
| PLS | full | PLSX | 1D | Trend Shield (price above its average) | −42.0% | −70.6% | +120% | 48 | 4% | 1/4 | fails |
| PLS | full | HEX | 15m | Volatility Snapback | −95.1% | −99.9% | +131% | 557 | 92% | 0/4 | fails |
| PLS | full | HEX | 15m | RSI dip-buy | −98.9% | −100.0% | +131% | 632 | 26% | 0/4 | fails |
| PLS | full | HEX | 15m | Squeeze Breakout | −99.6% | −100.0% | +131% | 920 | 14% | 0/4 | fails |
| PLS | full | HEX | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | +131% | 1587 | 34% | 0/4 | fails |
| PLS | full | HEX | 15m | Liquidity Breakout | −100.0% | −100.0% | +131% | 1802 | 69% | 0/4 | fails |
| PLS | full | HEX | 15m | MACD Momentum Cross | −100.0% | −100.0% | +131% | 2231 | 0% | 0/4 | fails |
| PLS | full | HEX | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | +131% | 2410 | 1% | 0/4 | fails |
| PLS | full | HEX | 15m | Supertrend Flip | −100.0% | −100.0% | +131% | 2658 | 7% | 0/4 | fails |
| PLS | full | HEX | 15m | EMA Pullback Sniper | −100.0% | −100.0% | +131% | 4122 | 0% | 0/4 | fails |
| PLS | full | HEX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | +131% | 4372 | 0% | 0/4 | fails |
| PLS | full | HEX | 15m | EMA crossover | −100.0% | −100.0% | +131% | 2956 | 0% | 0/4 | fails |
| PLS | full | HEX | 15m | Supertrend flip | −100.0% | −100.0% | +131% | 3080 | 0% | 0/4 | fails |
| PLS | full | HEX | 1h | RSI dip-buy | +46.5% | −76.7% | +110% | 130 | 93% | 2/4 | maybe |
| PLS | full | HEX | 1h | Volatility Snapback | −41.7% | −67.5% | +110% | 91 | 88% | 0/4 | fails |
| PLS | full | HEX | 1h | Squeeze Breakout | −85.7% | −96.5% | +110% | 242 | 3% | 0/4 | fails |
| PLS | full | HEX | 1h | Stoch RSI Dip Buy | −92.8% | −99.8% | +110% | 407 | 88% | 0/4 | fails |
| PLS | full | HEX | 1h | Liquidity Breakout | −95.1% | −99.8% | +110% | 431 | 84% | 0/4 | fails |
| PLS | full | HEX | 1h | Supertrend Flip | −98.6% | −100.0% | +110% | 545 | 44% | 0/4 | fails |
| PLS | full | HEX | 1h | Trend Momentum Reclaim | −99.5% | −100.0% | +110% | 674 | 26% | 0/4 | fails |
| PLS | full | HEX | 1h | MACD Momentum Cross | −99.5% | −100.0% | +110% | 636 | 0% | 0/4 | fails |
| PLS | full | HEX | 1h | EMA Pullback Sniper | −100.0% | −100.0% | +110% | 1084 | 13% | 0/4 | fails |
| PLS | full | HEX | 1h | Supertrend flip | −100.0% | −100.0% | +110% | 571 | 0% | 0/4 | fails |
| PLS | full | HEX | 1h | EMA crossover | −100.0% | −100.0% | +110% | 747 | 0% | 0/4 | fails |
| PLS | full | HEX | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | +110% | 1218 | 0% | 0/4 | fails |
| PLS | full | HEX | 4h | RSI dip-buy | +25.5% | −11.9% | +94% | 25 | 68% | 2/4 | fails |
| PLS | full | HEX | 4h | Volatility Snapback | −13.9% | −16.9% | +94% | 12 | 28% | 0/4 | fails |
| PLS | full | HEX | 4h | Squeeze Breakout | −35.4% | −48.8% | +94% | 53 | 59% | 0/4 | fails |
| PLS | full | HEX | 4h | Supertrend Flip | −49.3% | −75.1% | +94% | 101 | 91% | 0/4 | fails |
| PLS | full | HEX | 4h | Liquidity Breakout | −57.5% | −74.5% | +94% | 95 | 48% | 0/4 | fails |
| PLS | full | HEX | 4h | Stoch RSI Dip Buy | −59.6% | −76.5% | +94% | 102 | 40% | 0/4 | fails |
| PLS | full | HEX | 4h | MACD Momentum Cross | −72.0% | −89.5% | +94% | 156 | 80% | 0/4 | fails |
| PLS | full | HEX | 4h | Trend Momentum Reclaim | −81.7% | −93.8% | +94% | 154 | 6% | 0/4 | fails |
| PLS | full | HEX | 4h | EMA Pullback Sniper | −87.1% | −97.2% | +94% | 227 | 54% | 0/4 | fails |
| PLS | full | HEX | 4h | Supertrend flip | −88.2% | −97.3% | +94% | 104 | 1% | 0/4 | fails |
| PLS | full | HEX | 4h | EMA crossover | −95.2% | −99.7% | +94% | 192 | 0% | 0/4 | fails |
| PLS | full | HEX | 4h | Trend Shield (price above its average) | −98.8% | −100.0% | +94% | 292 | 0% | 0/4 | fails |
| PLS | full | HEX | 1D | RSI dip-buy | +59.7% | +44.6% | +28% | 7 | 81% | 2/4 | too-few |
| PLS | full | HEX | 1D | Supertrend Flip | +3.8% | +0.6% | +28% | 15 | 98% | 3/4 | maybe |
| PLS | full | HEX | 1D | Liquidity Breakout | −2.3% | −10.7% | +28% | 20 | 96% | 1/4 | fails |
| PLS | full | HEX | 1D | Volatility Snapback | −3.6% | −4.1% | +28% | 3 | 43% | 0/4 | too-few |
| PLS | full | HEX | 1D | Squeeze Breakout | −6.2% | −10.3% | +28% | 7 | 43% | 2/4 | too-few |
| PLS | full | HEX | 1D | MACD Momentum Cross | −20.0% | −30.4% | +28% | 18 | 21% | 0/4 | fails |
| PLS | full | HEX | 1D | Trend Momentum Reclaim | −20.1% | −25.5% | +28% | 23 | 36% | 1/4 | fails |
| PLS | full | HEX | 1D | Stoch RSI Dip Buy | −21.8% | −29.9% | +28% | 19 | 14% | 0/4 | fails |
| PLS | full | HEX | 1D | EMA Pullback Sniper | −25.0% | −36.9% | +28% | 38 | 76% | 0/4 | fails |
| PLS | full | HEX | 1D | Trend Shield (price above its average) | −30.2% | −62.5% | +28% | 44 | 52% | 2/4 | fails |
| PLS | full | HEX | 1D | Supertrend flip | −45.1% | −55.6% | +28% | 15 | 18% | 2/4 | fails |
| PLS | full | HEX | 1D | EMA crossover | −47.9% | −65.9% | +28% | 30 | 23% | 1/4 | fails |
| PLS | full | INC | 15m | Volatility Snapback | −97.0% | −100.0% | −72% | 663 | 92% | 0/4 | fails |
| PLS | full | INC | 15m | Squeeze Breakout | −98.8% | −100.0% | −72% | 755 | 31% | 0/4 | fails |
| PLS | full | INC | 15m | RSI dip-buy | −100.0% | −100.0% | −72% | 764 | 0% | 0/4 | fails |
| PLS | full | INC | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | −72% | 1460 | 8% | 0/4 | fails |
| PLS | full | INC | 15m | MACD Momentum Cross | −100.0% | −100.0% | −72% | 1810 | 26% | 0/4 | fails |
| PLS | full | INC | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | −72% | 1835 | 19% | 0/4 | fails |
| PLS | full | INC | 15m | Liquidity Breakout | −100.0% | −100.0% | −72% | 1914 | 46% | 0/4 | fails |
| PLS | full | INC | 15m | Supertrend Flip | −100.0% | −100.0% | −72% | 3001 | 47% | 0/4 | fails |
| PLS | full | INC | 15m | EMA Pullback Sniper | −100.0% | −100.0% | −72% | 3266 | 8% | 0/4 | fails |
| PLS | full | INC | 15m | EMA crossover | −100.0% | −100.0% | −72% | 2689 | 0% | 0/4 | fails |
| PLS | full | INC | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −72% | 3497 | 0% | 0/4 | fails |
| PLS | full | INC | 15m | Supertrend flip | −100.0% | −100.0% | −72% | 3578 | 0% | 0/4 | fails |
| PLS | full | INC | 1h | Volatility Snapback | −30.6% | −54.9% | −43% | 78 | 96% | 1/4 | fails |
| PLS | full | INC | 1h | Squeeze Breakout | −79.0% | −94.6% | −43% | 221 | 10% | 0/4 | fails |
| PLS | full | INC | 1h | Stoch RSI Dip Buy | −93.3% | −99.7% | −43% | 414 | 29% | 0/4 | fails |
| PLS | full | INC | 1h | RSI dip-buy | −93.6% | −98.8% | −43% | 116 | 2% | 1/4 | fails |
| PLS | full | INC | 1h | Liquidity Breakout | −97.9% | −100.0% | −43% | 502 | 3% | 0/4 | fails |
| PLS | full | INC | 1h | MACD Momentum Cross | −98.6% | −100.0% | −43% | 598 | 2% | 0/4 | fails |
| PLS | full | INC | 1h | Trend Momentum Reclaim | −98.8% | −100.0% | −43% | 625 | 14% | 0/4 | fails |
| PLS | full | INC | 1h | Supertrend Flip | −99.1% | −100.0% | −43% | 635 | 8% | 0/4 | fails |
| PLS | full | INC | 1h | EMA Pullback Sniper | −99.9% | −100.0% | −43% | 1073 | 20% | 0/4 | fails |
| PLS | full | INC | 1h | EMA crossover | −100.0% | −100.0% | −43% | 711 | 0% | 1/4 | fails |
| PLS | full | INC | 1h | Supertrend flip | −100.0% | −100.0% | −43% | 670 | 0% | 0/4 | fails |
| PLS | full | INC | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −43% | 1107 | 0% | 1/4 | fails |
| PLS | full | INC | 4h | Volatility Snapback | −18.3% | −23.5% | −79% | 14 | 10% | 0/4 | fails |
| PLS | full | INC | 4h | Squeeze Breakout | −36.6% | −53.5% | −79% | 51 | 34% | 0/4 | fails |
| PLS | full | INC | 4h | Liquidity Breakout | −61.4% | −77.9% | −79% | 104 | 28% | 1/4 | fails |
| PLS | full | INC | 4h | Stoch RSI Dip Buy | −61.7% | −78.7% | −79% | 94 | 3% | 0/4 | fails |
| PLS | full | INC | 4h | Supertrend Flip | −65.1% | −79.3% | −79% | 110 | 22% | 0/4 | fails |
| PLS | full | INC | 4h | MACD Momentum Cross | −73.6% | −90.3% | −79% | 148 | 38% | 0/4 | fails |
| PLS | full | INC | 4h | Trend Momentum Reclaim | −78.4% | −90.7% | −79% | 145 | 8% | 0/4 | fails |
| PLS | full | INC | 4h | EMA crossover | −87.0% | −98.8% | −79% | 171 | 34% | 1/4 | fails |
| PLS | full | INC | 4h | EMA Pullback Sniper | −87.5% | −97.1% | −79% | 216 | 22% | 0/4 | fails |
| PLS | full | INC | 4h | RSI dip-buy | −88.7% | −91.7% | −79% | 22 | 5% | 3/4 | fails |
| PLS | full | INC | 4h | Supertrend flip | −89.5% | −97.9% | −79% | 114 | 11% | 1/4 | fails |
| PLS | full | INC | 4h | Trend Shield (price above its average) | −97.5% | −99.9% | −79% | 265 | 4% | 1/4 | fails |
| PLS | full | INC | 1D | Supertrend flip | +15.9% | −4.9% | +20% | 14 | 51% | 1/4 | fails |
| PLS | full | INC | 1D | EMA crossover | +4.5% | −32.6% | +20% | 31 | 64% | 1/4 | fails |
| PLS | full | INC | 1D | Liquidity Breakout | +1.0% | +0.4% | +20% | 12 | 90% | 2/4 | maybe |
| PLS | full | INC | 1D | Volatility Snapback | −2.2% | −2.4% | +20% | 1 | 15% | 0/4 | too-few |
| PLS | full | INC | 1D | Supertrend Flip | −4.4% | −11.7% | +20% | 13 | 69% | 1/4 | fails |
| PLS | full | INC | 1D | Squeeze Breakout | −10.2% | −11.9% | +20% | 9 | 15% | 0/4 | too-few |
| PLS | full | INC | 1D | Stoch RSI Dip Buy | −18.7% | −22.7% | +20% | 17 | 10% | 1/4 | fails |
| PLS | full | INC | 1D | Trend Momentum Reclaim | −21.7% | −28.2% | +20% | 26 | 22% | 1/4 | fails |
| PLS | full | INC | 1D | MACD Momentum Cross | −24.2% | −34.9% | +20% | 26 | 16% | 0/4 | fails |
| PLS | full | INC | 1D | EMA Pullback Sniper | −31.4% | −45.7% | +20% | 42 | 28% | 1/4 | fails |
| PLS | full | INC | 1D | RSI dip-buy | −41.1% | −45.1% | +20% | 5 | 14% | 2/4 | too-few |
| PLS | full | INC | 1D | Trend Shield (price above its average) | −48.2% | −75.9% | +20% | 54 | 25% | 1/4 | fails |
| PLS | full | eHEX | 15m | Volatility Snapback | −93.5% | −99.8% | −12% | 490 | 94% | 0/4 | fails |
| PLS | full | eHEX | 15m | RSI dip-buy | −93.6% | −100.0% | −12% | 511 | 80% | 0/4 | fails |
| PLS | full | eHEX | 15m | Squeeze Breakout | −99.8% | −100.0% | −12% | 1002 | 9% | 0/4 | fails |
| PLS | full | eHEX | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | −12% | 1671 | 9% | 0/4 | fails |
| PLS | full | eHEX | 15m | Liquidity Breakout | −100.0% | −100.0% | −12% | 1709 | 62% | 0/4 | fails |
| PLS | full | eHEX | 15m | Supertrend Flip | −100.0% | −100.0% | −12% | 2345 | 6% | 0/4 | fails |
| PLS | full | eHEX | 15m | MACD Momentum Cross | −100.0% | −100.0% | −12% | 2729 | 1% | 0/4 | fails |
| PLS | full | eHEX | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | −12% | 2866 | 0% | 0/4 | fails |
| PLS | full | eHEX | 15m | EMA Pullback Sniper | −100.0% | −100.0% | −12% | 4717 | 0% | 0/4 | fails |
| PLS | full | eHEX | 15m | Supertrend flip | −100.0% | −100.0% | −12% | 2468 | 0% | 0/4 | fails |
| PLS | full | eHEX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −12% | 4927 | 0% | 0/4 | fails |
| PLS | full | eHEX | 15m | EMA crossover | −100.0% | −100.0% | −12% | 3061 | 0% | 0/4 | fails |
| PLS | full | eHEX | 1h | RSI dip-buy | −45.5% | −88.2% | −1% | 108 | 48% | 1/4 | fails |
| PLS | full | eHEX | 1h | Volatility Snapback | −52.7% | −76.3% | −1% | 89 | 59% | 0/4 | fails |
| PLS | full | eHEX | 1h | Squeeze Breakout | −82.0% | −96.8% | −1% | 238 | 82% | 0/4 | fails |
| PLS | full | eHEX | 1h | Liquidity Breakout | −91.9% | −99.4% | −1% | 342 | 96% | 0/4 | fails |
| PLS | full | eHEX | 1h | Stoch RSI Dip Buy | −95.8% | −99.8% | −1% | 403 | 63% | 0/4 | fails |
| PLS | full | eHEX | 1h | Supertrend Flip | −96.3% | −99.6% | −1% | 351 | 19% | 0/4 | fails |
| PLS | full | eHEX | 1h | MACD Momentum Cross | −99.5% | −100.0% | −1% | 651 | 45% | 0/4 | fails |
| PLS | full | eHEX | 1h | Trend Momentum Reclaim | −99.7% | −100.0% | −1% | 716 | 67% | 0/4 | fails |
| PLS | full | eHEX | 1h | Supertrend flip | −99.9% | −100.0% | −1% | 362 | 0% | 0/4 | fails |
| PLS | full | eHEX | 1h | EMA Pullback Sniper | −100.0% | −100.0% | −1% | 1092 | 36% | 0/4 | fails |
| PLS | full | eHEX | 1h | EMA crossover | −100.0% | −100.0% | −1% | 741 | 0% | 0/4 | fails |
| PLS | full | eHEX | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −1% | 1281 | 0% | 0/4 | fails |
| PLS | full | eHEX | 4h | Volatility Snapback | −12.2% | −17.1% | −10% | 14 | 47% | 2/4 | fails |
| PLS | full | eHEX | 4h | Squeeze Breakout | −41.7% | −57.4% | −10% | 65 | 67% | 0/4 | fails |
| PLS | full | eHEX | 4h | Supertrend Flip | −43.5% | −57.3% | −10% | 71 | 65% | 1/4 | fails |
| PLS | full | eHEX | 4h | Liquidity Breakout | −57.4% | −73.3% | −10% | 98 | 48% | 0/4 | fails |
| PLS | full | eHEX | 4h | RSI dip-buy | −61.8% | −73.5% | −10% | 26 | 20% | 1/4 | fails |
| PLS | full | eHEX | 4h | Stoch RSI Dip Buy | −68.1% | −81.0% | −10% | 112 | 24% | 0/4 | fails |
| PLS | full | eHEX | 4h | MACD Momentum Cross | −70.2% | −90.4% | −10% | 144 | 71% | 0/4 | fails |
| PLS | full | eHEX | 4h | Trend Momentum Reclaim | −82.0% | −92.0% | −10% | 170 | 21% | 0/4 | fails |
| PLS | full | eHEX | 4h | Supertrend flip | −90.5% | −96.7% | −10% | 75 | 7% | 0/4 | fails |
| PLS | full | eHEX | 4h | EMA Pullback Sniper | −91.4% | −98.1% | −10% | 274 | 34% | 0/4 | fails |
| PLS | full | eHEX | 4h | EMA crossover | −94.4% | −99.6% | −10% | 190 | 9% | 0/4 | fails |
| PLS | full | eHEX | 4h | Trend Shield (price above its average) | −99.6% | −100.0% | −10% | 342 | 1% | 0/4 | fails |
| PLS | full | eHEX | 1D | RSI dip-buy | +540.9% | +497.2% | −16% | 5 | 100% | 4/4 | too-few |
| PLS | full | eHEX | 1D | EMA crossover | +200.3% | +120.1% | −16% | 22 | 91% | 4/4 | maybe |
| PLS | full | eHEX | 1D | Supertrend Flip | −0.7% | −2.9% | −16% | 12 | 90% | 2/4 | fails |
| PLS | full | eHEX | 1D | Squeeze Breakout | −2.1% | −5.8% | −16% | 5 | 63% | 1/4 | too-few |
| PLS | full | eHEX | 1D | Volatility Snapback | −2.2% | −2.4% | −16% | 1 | 12% | 0/4 | too-few |
| PLS | full | eHEX | 1D | Stoch RSI Dip Buy | −16.8% | −19.5% | −16% | 19 | 26% | 0/4 | fails |
| PLS | full | eHEX | 1D | Trend Momentum Reclaim | −17.3% | −25.5% | −16% | 26 | 56% | 1/4 | fails |
| PLS | full | eHEX | 1D | Liquidity Breakout | −18.8% | −21.7% | −16% | 21 | 23% | 0/4 | fails |
| PLS | full | eHEX | 1D | Trend Shield (price above its average) | −24.7% | −57.8% | −16% | 41 | 51% | 1/4 | fails |
| PLS | full | eHEX | 1D | MACD Momentum Cross | −28.3% | −30.7% | −16% | 20 | 1% | 0/4 | fails |
| PLS | full | eHEX | 1D | EMA Pullback Sniper | −28.4% | −46.8% | −16% | 54 | 82% | 1/4 | fails |
| PLS | full | eHEX | 1D | Supertrend flip | −53.4% | −61.8% | −16% | 14 | 26% | 1/4 | fails |
| PLS | full | PRVX | 15m | Volatility Snapback | −34.7% | −65.0% | +2% | 83 | 90% | 0/4 | fails |
| PLS | full | PRVX | 15m | RSI dip-buy | −59.2% | −89.7% | +2% | 97 | 41% | 1/4 | fails |
| PLS | full | PRVX | 15m | Squeeze Breakout | −78.6% | −95.0% | +2% | 230 | 33% | 0/4 | fails |
| PLS | full | PRVX | 15m | Stoch RSI Dip Buy | −92.8% | −99.7% | +2% | 374 | 9% | 0/4 | fails |
| PLS | full | PRVX | 15m | Liquidity Breakout | −96.1% | −99.9% | +2% | 410 | 2% | 0/4 | fails |
| PLS | full | PRVX | 15m | Trend Momentum Reclaim | −96.9% | −100.0% | +2% | 499 | 23% | 0/4 | fails |
| PLS | full | PRVX | 15m | MACD Momentum Cross | −99.0% | −100.0% | +2% | 623 | 3% | 0/4 | fails |
| PLS | full | PRVX | 15m | Supertrend Flip | −99.2% | −100.0% | +2% | 637 | 5% | 0/4 | fails |
| PLS | full | PRVX | 15m | EMA Pullback Sniper | −99.9% | −100.0% | +2% | 918 | 1% | 0/4 | fails |
| PLS | full | PRVX | 15m | Supertrend flip | −100.0% | −100.0% | +2% | 716 | 0% | 0/4 | fails |
| PLS | full | PRVX | 15m | EMA crossover | −100.0% | −100.0% | +2% | 678 | 0% | 0/4 | fails |
| PLS | full | PRVX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | +2% | 1089 | 0% | 0/4 | fails |
| PLS | full | PRVX | 1h | Volatility Snapback | −7.5% | −11.4% | −50% | 9 | 44% | 0/4 | too-few |
| PLS | full | PRVX | 1h | Liquidity Breakout | −34.8% | −62.1% | −50% | 67 | 83% | 0/4 | fails |
| PLS | full | PRVX | 1h | Squeeze Breakout | −37.6% | −52.5% | −50% | 50 | 12% | 0/4 | fails |
| PLS | full | PRVX | 1h | Stoch RSI Dip Buy | −45.5% | −69.5% | −50% | 82 | 47% | 0/4 | fails |
| PLS | full | PRVX | 1h | Supertrend Flip | −55.9% | −75.1% | −50% | 93 | 46% | 0/4 | fails |
| PLS | full | PRVX | 1h | RSI dip-buy | −61.4% | −67.9% | −50% | 13 | 5% | 1/4 | fails |
| PLS | full | PRVX | 1h | Trend Momentum Reclaim | −71.8% | −92.7% | −50% | 144 | 22% | 0/4 | fails |
| PLS | full | PRVX | 1h | MACD Momentum Cross | −78.5% | −93.5% | −50% | 166 | 4% | 0/4 | fails |
| PLS | full | PRVX | 1h | EMA Pullback Sniper | −81.6% | −98.8% | −50% | 225 | 69% | 0/4 | fails |
| PLS | full | PRVX | 1h | Supertrend flip | −85.9% | −96.3% | −50% | 95 | 1% | 0/4 | fails |
| PLS | full | PRVX | 1h | EMA crossover | −94.2% | −99.5% | −50% | 169 | 0% | 0/4 | fails |
| PLS | full | PRVX | 1h | Trend Shield (price above its average) | −99.1% | −100.0% | −50% | 295 | 0% | 0/4 | fails |
| PLS | full | PRVX | 4h | Supertrend flip | +17.4% | −5.0% | −23% | 15 | 77% | 2/4 | fails |
| PLS | full | PRVX | 4h | Squeeze Breakout | −1.0% | −5.5% | −23% | 7 | 85% | 2/4 | too-few |
| PLS | full | PRVX | 4h | Volatility Snapback | −1.4% | −7.2% | −23% | 4 | 72% | 1/4 | too-few |
| PLS | full | PRVX | 4h | Stoch RSI Dip Buy | −4.8% | −22.7% | −23% | 16 | 88% | 2/4 | fails |
| PLS | full | PRVX | 4h | Liquidity Breakout | −6.8% | −23.0% | −23% | 16 | 79% | 0/4 | fails |
| PLS | full | PRVX | 4h | EMA crossover | −8.6% | −44.2% | −23% | 35 | 77% | 2/4 | fails |
| PLS | full | PRVX | 4h | Trend Momentum Reclaim | −10.8% | −30.7% | −23% | 30 | 93% | 0/4 | fails |
| PLS | full | PRVX | 4h | Supertrend Flip | −11.6% | −20.0% | −23% | 15 | 46% | 2/4 | fails |
| PLS | full | PRVX | 4h | RSI dip-buy | −17.6% | −23.2% | −23% | 5 | 48% | 2/4 | too-few |
| PLS | full | PRVX | 4h | MACD Momentum Cross | −29.9% | −42.1% | −23% | 34 | 34% | 0/4 | fails |
| PLS | full | PRVX | 4h | EMA Pullback Sniper | −41.7% | −55.0% | −23% | 55 | 33% | 0/4 | fails |
| PLS | full | PRVX | 4h | Trend Shield (price above its average) | −52.5% | −82.8% | −23% | 72 | 42% | 1/4 | fails |
| PLS | unseen | PLSX | 15m | Supertrend Flip | −9.2% | −18.6% | +20% | 16 | 24% | 0/4 | fails |
| PLS | unseen | PLSX | 15m | Stoch RSI Dip Buy | −9.9% | −22.3% | +20% | 22 | 50% | 0/4 | fails |
| PLS | unseen | PLSX | 15m | EMA Pullback Sniper | −11.8% | −31.3% | +20% | 23 | 6% | 1/4 | fails |
| PLS | unseen | PLSX | 15m | Trend Momentum Reclaim | −12.9% | −26.8% | +20% | 24 | 5% | 0/4 | fails |
| PLS | unseen | PLSX | 15m | MACD Momentum Cross | −14.0% | −32.5% | +20% | 27 | 24% | 0/4 | fails |
| PLS | unseen | PLSX | 15m | AI learner (all rules + filters) | −14.9% |  | +20% | 27 | FAILS OOS | 0/4 | fails |
| PLS | unseen | PLSX | 15m | Liquidity Breakout | −16.0% | −35.0% | +20% | 26 | 1% | 0/4 | fails |
| PLS | unseen | PLSX | 15m | Squeeze Breakout | −17.2% | −31.1% | +20% | 27 | 38% | 0/4 | fails |
| PLS | unseen | PLSX | 15m | Volatility Snapback | −22.7% | −55.8% | +20% | 64 | 97% | 0/4 | fails |
| PLS | unseen | PLSX | 15m | RSI dip-buy | −47.8% | −95.3% | +20% | 170 | 98% | 1/4 | fails |
| PLS | unseen | PLSX | 15m | EMA crossover | −98.1% | −99.9% | +20% | 248 | 0% | 0/4 | fails |
| PLS | unseen | PLSX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | +20% | 1318 | 0% | 0/4 | fails |
| PLS | unseen | PLSX | 15m | Supertrend flip | −100.0% | −100.0% | +20% | 1489 | 0% | 0/4 | fails |
| PLS | unseen | PLSX | 1h | RSI dip-buy | +56.3% | +5.2% | +24% | 28 | 100% | 3/4 | works |
| PLS | unseen | PLSX | 1h | Volatility Snapback | +2.8% | −18.3% | +24% | 22 | 100% | 3/4 | maybe |
| PLS | unseen | PLSX | 1h | AI learner (all rules + filters) | −5.6% |  | +24% | 12 | FAILS OOS | 1/4 | fails |
| PLS | unseen | PLSX | 1h | Trend Momentum Reclaim | −12.2% | −20.4% | +24% | 17 | 17% | 1/4 | fails |
| PLS | unseen | PLSX | 1h | Stoch RSI Dip Buy | −12.8% | −24.7% | +24% | 21 | 19% | 0/4 | fails |
| PLS | unseen | PLSX | 1h | MACD Momentum Cross | −14.0% | −29.1% | +24% | 30 | 68% | 0/4 | fails |
| PLS | unseen | PLSX | 1h | Liquidity Breakout | −14.6% | −23.8% | +24% | 20 | 19% | 0/4 | fails |
| PLS | unseen | PLSX | 1h | EMA Pullback Sniper | −20.5% | −43.0% | +24% | 38 | 34% | 0/4 | fails |
| PLS | unseen | PLSX | 1h | Supertrend Flip | −22.5% | −34.7% | +24% | 32 | 41% | 0/4 | fails |
| PLS | unseen | PLSX | 1h | Squeeze Breakout | −23.9% | −40.6% | +24% | 36 | 17% | 0/4 | fails |
| PLS | unseen | PLSX | 1h | EMA crossover | −87.2% | −97.8% | +24% | 126 | 0% | 0/4 | fails |
| PLS | unseen | PLSX | 1h | Supertrend flip | −97.9% | −99.9% | +24% | 225 | 0% | 0/4 | fails |
| PLS | unseen | PLSX | 1h | Trend Shield (price above its average) | −99.9% | −100.0% | +24% | 457 | 0% | 0/4 | fails |
| PLS | unseen | PLSX | 4h | RSI dip-buy | +45.3% | −2.2% | +21% | 28 | 99% | 3/4 | maybe |
| PLS | unseen | PLSX | 4h | Volatility Snapback | +0.6% | −8.8% | +21% | 11 | 96% | 2/4 | maybe |
| PLS | unseen | PLSX | 4h | Trend Momentum Reclaim | −1.5% | −3.2% | +21% | 5 | 56% | 1/4 | too-few |
| PLS | unseen | PLSX | 4h | AI learner (all rules + filters) | −6.1% |  | +21% | 7 | LOW SAMPLE | 1/4 | fails |
| PLS | unseen | PLSX | 4h | Supertrend Flip | −6.6% | −10.1% | +21% | 6 | 24% | 0/4 | too-few |
| PLS | unseen | PLSX | 4h | Liquidity Breakout | −6.6% | −10.8% | +21% | 7 | 28% | 1/4 | too-few |
| PLS | unseen | PLSX | 4h | Stoch RSI Dip Buy | −7.0% | −15.6% | +21% | 9 | 47% | 0/4 | too-few |
| PLS | unseen | PLSX | 4h | MACD Momentum Cross | −8.5% | −17.6% | +21% | 11 | 46% | 0/4 | fails |
| PLS | unseen | PLSX | 4h | Squeeze Breakout | −8.5% | −11.8% | +21% | 11 | 86% | 0/4 | fails |
| PLS | unseen | PLSX | 4h | EMA Pullback Sniper | −10.3% | −12.4% | +21% | 7 | 3% | 0/4 | too-few |
| PLS | unseen | PLSX | 4h | EMA crossover | −47.0% | −59.5% | +21% | 19 | 4% | 1/4 | fails |
| PLS | unseen | PLSX | 4h | Supertrend flip | −60.8% | −77.1% | +21% | 38 | 0% | 0/4 | fails |
| PLS | unseen | PLSX | 4h | Trend Shield (price above its average) | −78.9% | −94.6% | +21% | 97 | 0% | 0/4 | fails |
| PLS | unseen | PLSX | 1D | RSI dip-buy | +27.2% | +18.5% | +9% | 5 | 77% | 2/3 | too-few |
| PLS | unseen | PLSX | 1D | Supertrend flip | +4.5% | −5.3% | +9% | 7 | 53% | 2/3 | too-few |
| PLS | unseen | PLSX | 1D | Supertrend Flip | +3.6% | +2.2% | +9% | 5 | 97% | 2/3 | too-few |
| PLS | unseen | PLSX | 1D | MACD Momentum Cross | +0.2% | −0.9% | +9% | 5 | 97% | 1/3 | too-few |
| PLS | unseen | PLSX | 1D | Liquidity Breakout | +0.2% | −4.3% | +9% | 8 | 92% | 2/3 | too-few |
| PLS | unseen | PLSX | 1D | Squeeze Breakout | −0.7% | −3.3% | +9% | 9 | 89% | 2/3 | too-few |
| PLS | unseen | PLSX | 1D | Trend Momentum Reclaim | −1.7% | −3.0% | +9% | 3 | 56% | 1/3 | too-few |
| PLS | unseen | PLSX | 1D | AI learner (all rules + filters) | −2.7% |  | +9% | 7 | LOW SAMPLE | 1/3 | fails |
| PLS | unseen | PLSX | 1D | Trend Shield (price above its average) | −3.5% | −18.5% | +9% | 12 | 41% | 1/3 | fails |
| PLS | unseen | PLSX | 1D | Stoch RSI Dip Buy | −4.0% | −7.9% | +9% | 7 | 72% | 1/3 | too-few |
| PLS | unseen | PLSX | 1D | Volatility Snapback | −4.8% | −4.8% | +9% | 7 | 72% | 1/3 | too-few |
| PLS | unseen | PLSX | 1D | EMA Pullback Sniper | −14.0% | −15.5% | +9% | 11 | 2% | 0/3 | fails |
| PLS | unseen | PLSX | 1D | EMA crossover | −31.7% | −39.0% | +9% | 8 | 4% | 0/3 | too-few |
| PLS | unseen | HEX | 15m | Squeeze Breakout | −5.4% | −9.9% | −18% | 8 | 0% | 0/4 | too-few |
| PLS | unseen | HEX | 15m | Supertrend Flip | −5.5% | −9.3% | −18% | 7 | 4% | 0/4 | too-few |
| PLS | unseen | HEX | 15m | Trend Momentum Reclaim | −6.2% | −15.9% | −18% | 12 | 18% | 0/4 | fails |
| PLS | unseen | HEX | 15m | AI learner (all rules + filters) | −6.3% |  | −18% | 17 | FAILS OOS | 0/4 | fails |
| PLS | unseen | HEX | 15m | Stoch RSI Dip Buy | −6.9% | −14.0% | −18% | 11 | 7% | 0/4 | fails |
| PLS | unseen | HEX | 15m | MACD Momentum Cross | −12.5% | −25.5% | −18% | 22 | 54% | 0/4 | fails |
| PLS | unseen | HEX | 15m | EMA Pullback Sniper | −12.6% | −26.4% | −18% | 26 | 30% | 0/4 | fails |
| PLS | unseen | HEX | 15m | Liquidity Breakout | −13.0% | −26.4% | −18% | 22 | 3% | 0/4 | fails |
| PLS | unseen | HEX | 15m | Volatility Snapback | −30.7% | −52.8% | −18% | 57 | 13% | 0/4 | fails |
| PLS | unseen | HEX | 15m | RSI dip-buy | −41.5% | −86.5% | −18% | 104 | 83% | 1/4 | fails |
| PLS | unseen | HEX | 15m | EMA crossover | −99.1% | −100.0% | −18% | 254 | 0% | 0/4 | fails |
| PLS | unseen | HEX | 15m | Supertrend flip | −100.0% | −100.0% | −18% | 1116 | 0% | 0/4 | fails |
| PLS | unseen | HEX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −18% | 1663 | 0% | 0/4 | fails |
| PLS | unseen | HEX | 1h | RSI dip-buy | +27.6% | −18.8% | −12% | 32 | 96% | 2/4 | maybe |
| PLS | unseen | HEX | 1h | Liquidity Breakout | +7.2% | −2.5% | −12% | 13 | 99% | 3/4 | maybe |
| PLS | unseen | HEX | 1h | EMA Pullback Sniper | +6.9% | −3.1% | −12% | 12 | 100% | 3/4 | maybe |
| PLS | unseen | HEX | 1h | MACD Momentum Cross | −5.3% | −15.9% | −12% | 16 | 49% | 1/4 | fails |
| PLS | unseen | HEX | 1h | AI learner (all rules + filters) | −8.3% |  | −12% | 25 | FAILS OOS | 1/4 | fails |
| PLS | unseen | HEX | 1h | Supertrend Flip | −11.9% | −27.0% | −12% | 23 | 73% | 1/4 | fails |
| PLS | unseen | HEX | 1h | Trend Momentum Reclaim | −12.1% | −22.7% | −12% | 22 | 48% | 0/4 | fails |
| PLS | unseen | HEX | 1h | Squeeze Breakout | −16.6% | −27.3% | −12% | 14 | 14% | 0/4 | fails |
| PLS | unseen | HEX | 1h | Stoch RSI Dip Buy | −17.2% | −30.1% | −12% | 21 | 39% | 1/4 | fails |
| PLS | unseen | HEX | 1h | Volatility Snapback | −23.4% | −46.3% | −12% | 47 | 92% | 2/4 | fails |
| PLS | unseen | HEX | 1h | EMA crossover | −79.3% | −91.6% | −12% | 64 | 2% | 0/4 | fails |
| PLS | unseen | HEX | 1h | Supertrend flip | −91.7% | −98.9% | −12% | 140 | 0% | 0/4 | fails |
| PLS | unseen | HEX | 1h | Trend Shield (price above its average) | −99.9% | −100.0% | −12% | 467 | 0% | 0/4 | fails |
| PLS | unseen | HEX | 4h | Squeeze Breakout | +9.2% | +1.5% | −17% | 16 | 100% | 3/4 | maybe |
| PLS | unseen | HEX | 4h | EMA Pullback Sniper | +6.3% | +4.5% | −17% | 5 | 97% | 2/4 | too-few |
| PLS | unseen | HEX | 4h | MACD Momentum Cross | +0.7% | −1.3% | −17% | 6 | 71% | 2/4 | too-few |
| PLS | unseen | HEX | 4h | RSI dip-buy | −2.2% | −19.8% | −17% | 14 | 59% | 3/4 | fails |
| PLS | unseen | HEX | 4h | Supertrend Flip | −3.6% | −10.1% | −17% | 8 | 45% | 2/4 | too-few |
| PLS | unseen | HEX | 4h | AI learner (all rules + filters) | −5.6% |  | −17% | 10 | FAILS OOS | 1/4 | fails |
| PLS | unseen | HEX | 4h | Stoch RSI Dip Buy | −7.7% | −10.1% | −17% | 10 | 23% | 1/4 | fails |
| PLS | unseen | HEX | 4h | Liquidity Breakout | −8.0% | −6.0% | −17% | 12 | 23% | 1/4 | fails |
| PLS | unseen | HEX | 4h | Trend Momentum Reclaim | −8.7% | −12.3% | −17% | 15 | 40% | 1/4 | fails |
| PLS | unseen | HEX | 4h | Volatility Snapback | −14.7% | −18.6% | −17% | 13 | 17% | 1/4 | fails |
| PLS | unseen | HEX | 4h | Supertrend flip | −56.1% | −74.7% | −17% | 39 | 11% | 1/4 | fails |
| PLS | unseen | HEX | 4h | EMA crossover | −74.7% | −87.0% | −17% | 47 | 1% | 0/4 | fails |
| PLS | unseen | HEX | 4h | Trend Shield (price above its average) | −85.5% | −96.3% | −17% | 97 | 1% | 1/4 | fails |
| PLS | unseen | HEX | 1D | MACD Momentum Cross | +2.0% | −2.8% | −18% | 5 | 90% | 1/3 | too-few |
| PLS | unseen | HEX | 1D | AI learner (all rules + filters) | −0.5% |  | −18% | 5 | LOW SAMPLE | 1/3 | fails |
| PLS | unseen | HEX | 1D | Supertrend Flip | −0.8% | −5.3% | −18% | 6 | 79% | 1/3 | too-few |
| PLS | unseen | HEX | 1D | Squeeze Breakout | −1.9% | −6.3% | −18% | 6 | 77% | 1/3 | too-few |
| PLS | unseen | HEX | 1D | EMA Pullback Sniper | −2.9% | −3.9% | −18% | 5 | 63% | 1/3 | too-few |
| PLS | unseen | HEX | 1D | Stoch RSI Dip Buy | −4.4% | −11.5% | −18% | 8 | 69% | 1/3 | too-few |
| PLS | unseen | HEX | 1D | Liquidity Breakout | −5.7% | −6.5% | −18% | 5 | 55% | 1/3 | too-few |
| PLS | unseen | HEX | 1D | Volatility Snapback | −5.8% | −9.1% | −18% | 5 | 40% | 0/3 | too-few |
| PLS | unseen | HEX | 1D | RSI dip-buy | −8.9% | −12.7% | −18% | 3 | 49% | 0/3 | too-few |
| PLS | unseen | HEX | 1D | Trend Momentum Reclaim | −9.2% | −12.7% | −18% | 9 | 53% | 0/3 | too-few |
| PLS | unseen | HEX | 1D | Supertrend flip | −28.9% | −38.3% | −18% | 10 | 30% | 1/3 | fails |
| PLS | unseen | HEX | 1D | Trend Shield (price above its average) | −52.8% | −66.4% | −18% | 24 | 12% | 0/3 | fails |
| PLS | unseen | HEX | 1D | EMA crossover | −61.0% | −63.7% | −18% | 5 | 1% | 0/3 | too-few |
| PLS | unseen | INC | 15m | AI learner (all rules + filters) | +1.0% |  | +3% | 6 | LOW SAMPLE | 1/4 | maybe |
| PLS | unseen | INC | 15m | Stoch RSI Dip Buy | +0.9% | −7.7% | +3% | 6 | 100% | 1/4 | too-few |
| PLS | unseen | INC | 15m | Trend Momentum Reclaim | −5.5% | −13.6% | +3% | 10 | 28% | 0/4 | fails |
| PLS | unseen | INC | 15m | Liquidity Breakout | −8.3% | −20.6% | +3% | 17 | 4% | 0/4 | fails |
| PLS | unseen | INC | 15m | Squeeze Breakout | −10.4% | −18.6% | +3% | 16 | 21% | 0/4 | fails |
| PLS | unseen | INC | 15m | Supertrend Flip | −11.8% | −24.0% | +3% | 22 | 45% | 0/4 | fails |
| PLS | unseen | INC | 15m | Volatility Snapback | −14.4% | −38.1% | +3% | 41 | 85% | 0/4 | fails |
| PLS | unseen | INC | 15m | EMA Pullback Sniper | −14.5% | −25.8% | +3% | 19 | 0% | 0/4 | fails |
| PLS | unseen | INC | 15m | MACD Momentum Cross | −15.8% | −24.5% | +3% | 20 | 0% | 0/4 | fails |
| PLS | unseen | INC | 15m | RSI dip-buy | −61.0% | −97.2% | +3% | 186 | 94% | 1/4 | fails |
| PLS | unseen | INC | 15m | EMA crossover | −99.2% | −100.0% | +3% | 262 | 0% | 0/4 | fails |
| PLS | unseen | INC | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | +3% | 1285 | 0% | 0/4 | fails |
| PLS | unseen | INC | 15m | Supertrend flip | −100.0% | −100.0% | +3% | 1643 | 0% | 0/4 | fails |
| PLS | unseen | INC | 1h | RSI dip-buy | +81.1% | −14.4% | +2% | 53 | 99% | 4/4 | maybe |
| PLS | unseen | INC | 1h | Supertrend Flip | +2.9% | −1.4% | +2% | 6 | 95% | 2/4 | too-few |
| PLS | unseen | INC | 1h | EMA Pullback Sniper | −0.3% | −2.6% | +2% | 6 | 46% | 1/4 | too-few |
| PLS | unseen | INC | 1h | Liquidity Breakout | −2.3% | −5.0% | +2% | 6 | 13% | 0/4 | too-few |
| PLS | unseen | INC | 1h | MACD Momentum Cross | −3.9% | −13.3% | +2% | 11 | 52% | 0/4 | fails |
| PLS | unseen | INC | 1h | Trend Momentum Reclaim | −3.9% | −9.4% | +2% | 15 | 54% | 1/4 | fails |
| PLS | unseen | INC | 1h | Stoch RSI Dip Buy | −5.3% | −10.5% | +2% | 11 | 22% | 0/4 | fails |
| PLS | unseen | INC | 1h | AI learner (all rules + filters) | −13.9% |  | +2% | 16 | FAILS OOS | 0/4 | fails |
| PLS | unseen | INC | 1h | Volatility Snapback | −17.0% | −31.5% | +2% | 35 | 80% | 1/4 | fails |
| PLS | unseen | INC | 1h | Squeeze Breakout | −22.3% | −32.2% | +2% | 20 | 2% | 0/4 | fails |
| PLS | unseen | INC | 1h | EMA crossover | −91.1% | −98.7% | +2% | 134 | 0% | 0/4 | fails |
| PLS | unseen | INC | 1h | Supertrend flip | −99.1% | −100.0% | +2% | 239 | 0% | 0/4 | fails |
| PLS | unseen | INC | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | +2% | 468 | 0% | 0/4 | fails |
| PLS | unseen | INC | 4h | RSI dip-buy | +36.4% | +30.7% | +10% | 3 | 91% | 2/4 | too-few |
| PLS | unseen | INC | 4h | Stoch RSI Dip Buy | −4.5% | −7.4% | +10% | 5 | 93% | 0/4 | too-few |
| PLS | unseen | INC | 4h | Liquidity Breakout | −4.8% | −6.3% | +10% | 5 | 20% | 1/4 | too-few |
| PLS | unseen | INC | 4h | Volatility Snapback | −6.2% | −10.9% | +10% | 7 | 53% | 0/4 | too-few |
| PLS | unseen | INC | 4h | AI learner (all rules + filters) | −14.7% |  | +10% | 12 | FAILS OOS | 0/4 | fails |
| PLS | unseen | INC | 4h | Squeeze Breakout | −14.8% | −16.8% | +10% | 8 | 20% | 0/4 | too-few |
| PLS | unseen | INC | 4h | MACD Momentum Cross | −15.6% | −21.4% | +10% | 16 | 45% | 0/4 | fails |
| PLS | unseen | INC | 4h | EMA Pullback Sniper | −18.1% | −22.6% | +10% | 13 | 7% | 0/4 | fails |
| PLS | unseen | INC | 4h | Supertrend Flip | −19.5% | −23.1% | +10% | 13 | 22% | 0/4 | fails |
| PLS | unseen | INC | 4h | Trend Momentum Reclaim | −23.5% | −36.3% | +10% | 26 | 70% | 0/4 | fails |
| PLS | unseen | INC | 4h | EMA crossover | −52.9% | −64.5% | +10% | 20 | 4% | 0/4 | fails |
| PLS | unseen | INC | 4h | Supertrend flip | −58.7% | −75.1% | +10% | 36 | 6% | 1/4 | fails |
| PLS | unseen | INC | 4h | Trend Shield (price above its average) | −94.5% | −99.0% | +10% | 118 | 0% | 0/4 | fails |
| PLS | unseen | INC | 1D | RSI dip-buy | +54.1% | +45.6% | +24% | 4 | 95% | 3/3 | too-few |
| PLS | unseen | INC | 1D | Stoch RSI Dip Buy | −5.5% | −14.8% | +24% | 10 | 42% | 1/3 | fails |
| PLS | unseen | INC | 1D | Supertrend Flip | −5.7% | −6.7% | +24% | 6 | 38% | 0/3 | too-few |
| PLS | unseen | INC | 1D | Volatility Snapback | −7.4% | −8.5% | +24% | 6 | 26% | 0/3 | too-few |
| PLS | unseen | INC | 1D | Liquidity Breakout | −7.7% | −12.4% | +24% | 12 | 48% | 1/3 | fails |
| PLS | unseen | INC | 1D | Squeeze Breakout | −9.2% | −12.2% | +24% | 8 | 16% | 0/3 | too-few |
| PLS | unseen | INC | 1D | EMA Pullback Sniper | −12.5% | −15.6% | +24% | 12 | 12% | 0/3 | fails |
| PLS | unseen | INC | 1D | MACD Momentum Cross | −13.2% | −15.7% | +24% | 17 | 37% | 1/3 | fails |
| PLS | unseen | INC | 1D | Trend Momentum Reclaim | −13.8% | −15.7% | +24% | 10 | 54% | 0/3 | fails |
| PLS | unseen | INC | 1D | AI learner (all rules + filters) | −15.3% |  | +24% | 9 | FAILS OOS | 0/3 | fails |
| PLS | unseen | INC | 1D | Supertrend flip | −17.2% | −22.9% | +24% | 5 | 11% | 1/3 | too-few |
| PLS | unseen | INC | 1D | EMA crossover | −49.2% | −63.3% | +24% | 23 | 4% | 1/3 | fails |
| PLS | unseen | INC | 1D | Trend Shield (price above its average) | −57.3% | −76.1% | +24% | 41 | 3% | 0/3 | fails |
| PLS | unseen | eHEX | 15m | RSI dip-buy | +21.6% | −61.8% | +103% | 82 | 85% | 3/4 | fails |
| PLS | unseen | eHEX | 15m | Liquidity Breakout | −4.8% | −27.8% | +103% | 37 | 98% | 1/4 | fails |
| PLS | unseen | eHEX | 15m | Stoch RSI Dip Buy | −11.3% | −31.7% | +103% | 28 | 37% | 0/4 | fails |
| PLS | unseen | eHEX | 15m | Trend Momentum Reclaim | −13.6% | −24.9% | +103% | 24 | 38% | 0/4 | fails |
| PLS | unseen | eHEX | 15m | EMA Pullback Sniper | −16.2% | −36.3% | +103% | 44 | 36% | 0/4 | fails |
| PLS | unseen | eHEX | 15m | Supertrend Flip | −16.8% | −27.4% | +103% | 26 | 27% | 0/4 | fails |
| PLS | unseen | eHEX | 15m | Squeeze Breakout | −19.2% | −32.3% | +103% | 29 | 27% | 0/4 | fails |
| PLS | unseen | eHEX | 15m | Volatility Snapback | −23.1% | −38.8% | +103% | 32 | 14% | 0/4 | fails |
| PLS | unseen | eHEX | 15m | MACD Momentum Cross | −25.3% | −44.4% | +103% | 42 | 21% | 0/4 | fails |
| PLS | unseen | eHEX | 15m | AI learner (all rules + filters) | −27.4% |  | +103% | 40 | FAILS OOS | 0/4 | fails |
| PLS | unseen | eHEX | 15m | EMA crossover | −85.8% | −99.4% | +103% | 228 | 26% | 1/4 | fails |
| PLS | unseen | eHEX | 15m | Supertrend flip | −100.0% | −100.0% | +103% | 968 | 0% | 0/4 | fails |
| PLS | unseen | eHEX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | +103% | 1450 | 0% | 0/4 | fails |
| PLS | unseen | eHEX | 1h | Squeeze Breakout | −1.8% | −36.8% | +121% | 40 | 100% | 2/4 | fails |
| PLS | unseen | eHEX | 1h | Liquidity Breakout | −5.8% | −32.8% | +121% | 39 | 96% | 2/4 | fails |
| PLS | unseen | eHEX | 1h | MACD Momentum Cross | −10.1% | −18.3% | +121% | 19 | 85% | 0/4 | fails |
| PLS | unseen | eHEX | 1h | AI learner (all rules + filters) | −10.6% |  | +121% | 39 | FAILS OOS | 1/4 | fails |
| PLS | unseen | eHEX | 1h | Supertrend Flip | −16.3% | −37.8% | +121% | 27 | 44% | 1/4 | fails |
| PLS | unseen | eHEX | 1h | Trend Momentum Reclaim | −17.7% | −35.2% | +121% | 28 | 40% | 0/4 | fails |
| PLS | unseen | eHEX | 1h | EMA Pullback Sniper | −23.4% | −46.1% | +121% | 33 | 38% | 0/4 | fails |
| PLS | unseen | eHEX | 1h | Stoch RSI Dip Buy | −28.5% | −39.4% | +121% | 29 | 31% | 0/4 | fails |
| PLS | unseen | eHEX | 1h | Volatility Snapback | −34.2% | −46.7% | +121% | 30 | 12% | 1/4 | fails |
| PLS | unseen | eHEX | 1h | EMA crossover | −44.7% | −76.3% | +121% | 60 | 23% | 1/4 | fails |
| PLS | unseen | eHEX | 1h | RSI dip-buy | −45.3% | −66.7% | +121% | 35 | 14% | 1/4 | fails |
| PLS | unseen | eHEX | 1h | Supertrend flip | −54.1% | −92.0% | +121% | 124 | 38% | 1/4 | fails |
| PLS | unseen | eHEX | 1h | Trend Shield (price above its average) | −99.4% | −100.0% | +121% | 382 | 0% | 0/4 | fails |
| PLS | unseen | eHEX | 4h | RSI dip-buy | +111.4% | +97.0% | +127% | 5 | 90% | 4/4 | too-few |
| PLS | unseen | eHEX | 4h | Supertrend flip | +7.6% | −25.5% | +127% | 26 | 43% | 2/4 | fails |
| PLS | unseen | eHEX | 4h | Supertrend Flip | −0.7% | −7.6% | +127% | 15 | 98% | 1/4 | fails |
| PLS | unseen | eHEX | 4h | Squeeze Breakout | −1.5% | −8.1% | +127% | 15 | 79% | 2/4 | fails |
| PLS | unseen | eHEX | 4h | Trend Momentum Reclaim | −5.5% | −7.9% | +127% | 6 | 40% | 1/4 | too-few |
| PLS | unseen | eHEX | 4h | EMA crossover | −8.8% | −29.3% | +127% | 18 | 35% | 2/4 | fails |
| PLS | unseen | eHEX | 4h | Liquidity Breakout | −10.3% | −20.9% | +127% | 20 | 74% | 1/4 | fails |
| PLS | unseen | eHEX | 4h | Volatility Snapback | −11.3% | −14.2% | +127% | 11 | 42% | 1/4 | fails |
| PLS | unseen | eHEX | 4h | EMA Pullback Sniper | −13.8% | −17.3% | +127% | 16 | 63% | 1/4 | fails |
| PLS | unseen | eHEX | 4h | MACD Momentum Cross | −16.0% | −20.7% | +127% | 12 | 24% | 0/4 | fails |
| PLS | unseen | eHEX | 4h | AI learner (all rules + filters) | −18.3% |  | +127% | 18 | FAILS OOS | 1/4 | fails |
| PLS | unseen | eHEX | 4h | Stoch RSI Dip Buy | −19.1% | −26.2% | +127% | 14 | 37% | 0/4 | fails |
| PLS | unseen | eHEX | 4h | Trend Shield (price above its average) | −60.4% | −88.6% | +127% | 88 | 16% | 0/4 | fails |
| PLS | unseen | eHEX | 1D | Stoch RSI Dip Buy | −0.4% | −5.5% | +35% | 7 | 80% | 2/3 | too-few |
| PLS | unseen | eHEX | 1D | Volatility Snapback | −1.7% | −1.2% | +35% | 6 | 83% | 1/3 | too-few |
| PLS | unseen | eHEX | 1D | EMA Pullback Sniper | −5.1% | −10.8% | +35% | 9 | 56% | 0/3 | too-few |
| PLS | unseen | eHEX | 1D | AI learner (all rules + filters) | −8.2% |  | +35% | 8 | FAILS OOS | 0/3 | fails |
| PLS | unseen | eHEX | 1D | Liquidity Breakout | −10.4% | −12.0% | +35% | 10 | 42% | 1/3 | fails |
| PLS | unseen | eHEX | 1D | Supertrend Flip | −11.1% | −12.2% | +35% | 7 | 18% | 0/3 | too-few |
| PLS | unseen | eHEX | 1D | Trend Momentum Reclaim | −13.0% | −14.6% | +35% | 10 | 43% | 0/3 | fails |
| PLS | unseen | eHEX | 1D | MACD Momentum Cross | −13.8% | −15.6% | +35% | 10 | 32% | 1/3 | fails |
| PLS | unseen | eHEX | 1D | Squeeze Breakout | −14.5% | −15.4% | +35% | 7 | 9% | 0/3 | too-few |
| PLS | unseen | eHEX | 1D | RSI dip-buy | −15.2% | −16.4% | +35% | 1 | 0% | 0/3 | too-few |
| PLS | unseen | eHEX | 1D | EMA crossover | −20.3% | −37.3% | +35% | 17 | 49% | 2/3 | fails |
| PLS | unseen | eHEX | 1D | Supertrend flip | −34.3% | −44.6% | +35% | 12 | 28% | 1/3 | fails |
| PLS | unseen | eHEX | 1D | Trend Shield (price above its average) | −49.0% | −68.0% | +35% | 33 | 28% | 1/3 | fails |
| PLS | unseen | PRVX | 15m | RSI dip-buy | +8.7% | −21.5% | +1% | 23 | 96% | 2/4 | maybe |
| PLS | unseen | PRVX | 15m | Trend Momentum Reclaim | −7.6% | −17.9% | +1% | 15 | 94% | 0/4 | fails |
| PLS | unseen | PRVX | 15m | AI learner (all rules + filters) | −10.0% |  | +1% | 18 | FAILS OOS | 1/4 | fails |
| PLS | unseen | PRVX | 15m | Volatility Snapback | −14.1% | −28.6% | +1% | 27 | 75% | 1/4 | fails |
| PLS | unseen | PRVX | 15m | Liquidity Breakout | −15.4% | −32.4% | +1% | 23 | 8% | 0/4 | fails |
| PLS | unseen | PRVX | 15m | MACD Momentum Cross | −16.4% | −41.6% | +1% | 37 | 48% | 0/4 | fails |
| PLS | unseen | PRVX | 15m | Squeeze Breakout | −18.0% | −27.9% | +1% | 24 | 11% | 0/4 | fails |
| PLS | unseen | PRVX | 15m | EMA Pullback Sniper | −21.9% | −37.6% | +1% | 34 | 14% | 0/4 | fails |
| PLS | unseen | PRVX | 15m | Stoch RSI Dip Buy | −23.6% | −55.8% | +1% | 47 | 16% | 0/4 | fails |
| PLS | unseen | PRVX | 15m | Supertrend Flip | −29.2% | −43.1% | +1% | 41 | 46% | 0/4 | fails |
| PLS | unseen | PRVX | 15m | EMA crossover | −69.8% | −87.2% | +1% | 61 | 2% | 1/4 | fails |
| PLS | unseen | PRVX | 15m | Supertrend flip | −99.4% | −100.0% | +1% | 308 | 0% | 0/4 | fails |
| PLS | unseen | PRVX | 15m | Trend Shield (price above its average) | −99.5% | −100.0% | +1% | 330 | 0% | 0/4 | fails |
| PLS | unseen | PRVX | 1h | Liquidity Breakout | +0.1% | −1.6% | +1% | 5 | 90% | 1/4 | too-few |
| PLS | unseen | PRVX | 1h | EMA Pullback Sniper | −1.3% | −10.0% | +1% | 16 | 38% | 1/4 | fails |
| PLS | unseen | PRVX | 1h | Supertrend Flip | −1.8% | −9.9% | +1% | 14 | 97% | 1/4 | fails |
| PLS | unseen | PRVX | 1h | Stoch RSI Dip Buy | −4.1% | −11.7% | +1% | 10 | 43% | 1/4 | fails |
| PLS | unseen | PRVX | 1h | Trend Momentum Reclaim | −5.8% | −13.5% | +1% | 12 | 76% | 1/4 | fails |
| PLS | unseen | PRVX | 1h | Volatility Snapback | −6.6% | −10.0% | +1% | 6 | 40% | 0/4 | too-few |
| PLS | unseen | PRVX | 1h | MACD Momentum Cross | −8.3% | −17.3% | +1% | 12 | 69% | 0/4 | fails |
| PLS | unseen | PRVX | 1h | Squeeze Breakout | −8.3% | −14.0% | +1% | 11 | 82% | 1/4 | fails |
| PLS | unseen | PRVX | 1h | EMA crossover | −11.2% | −26.1% | +1% | 13 | 59% | 1/4 | fails |
| PLS | unseen | PRVX | 1h | AI learner (all rules + filters) | −13.1% |  | +1% | 16 | FAILS OOS | 1/4 | fails |
| PLS | unseen | PRVX | 1h | RSI dip-buy | −20.5% | −28.0% | +1% | 7 | 30% | 0/4 | too-few |
| PLS | unseen | PRVX | 1h | Supertrend flip | −43.2% | −66.8% | +1% | 38 | 14% | 1/4 | fails |
| PLS | unseen | PRVX | 1h | Trend Shield (price above its average) | −78.0% | −95.9% | +1% | 119 | 5% | 1/4 | fails |
| PLS | unseen | PRVX | 4h | RSI dip-buy | +41.4% | +33.6% | +2% | 4 | 78% | 3/3 | too-few |
| PLS | unseen | PRVX | 4h | Supertrend flip | +13.5% | +1.4% | +2% | 8 | 72% | 2/3 | too-few |
| PLS | unseen | PRVX | 4h | EMA Pullback Sniper | +1.9% | −6.5% | +2% | 12 | 87% | 1/3 | fails |
| PLS | unseen | PRVX | 4h | Stoch RSI Dip Buy | +0.5% | −5.3% | +2% | 6 | 90% | 1/3 | too-few |
| PLS | unseen | PRVX | 4h | AI learner (all rules + filters) | −0.4% |  | +2% | 9 | FAILS OOS | 1/3 | fails |
| PLS | unseen | PRVX | 4h | Trend Momentum Reclaim | −3.1% | −7.3% | +2% | 6 | 72% | 0/3 | too-few |
| PLS | unseen | PRVX | 4h | Liquidity Breakout | −4.1% | −4.3% | +2% | 5 | 43% | 1/3 | too-few |
| PLS | unseen | PRVX | 4h | Volatility Snapback | −5.8% | −7.4% | +2% | 6 | 42% | 0/3 | too-few |
| PLS | unseen | PRVX | 4h | Squeeze Breakout | −6.6% | −7.5% | +2% | 7 | 24% | 1/3 | too-few |
| PLS | unseen | PRVX | 4h | Supertrend Flip | −7.0% | −12.0% | +2% | 8 | 29% | 1/3 | too-few |
| PLS | unseen | PRVX | 4h | MACD Momentum Cross | −15.0% | −20.9% | +2% | 13 | 4% | 0/3 | fails |
| PLS | unseen | PRVX | 4h | EMA crossover | −41.1% | −55.6% | +2% | 20 | 8% | 1/3 | fails |
| PLS | unseen | PRVX | 4h | Trend Shield (price above its average) | −68.9% | −83.8% | +2% | 46 | 0% | 0/3 | fails |
