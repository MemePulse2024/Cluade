# Strategy Lab results (2026-12-16)

Built from **every swap** in each token's main PulseX pool since it opened (17,382,437 swaps), checked by `research/verify-data.js` and `research/test-lab.js`. Prices are the pools' own exchange rates, in US dollars from 16 May 2023 (the first day PLS had a dollar price) and in PLS from the very first swap. Costs: PulseX 0.29% fee + 0.3% slippage on every buy and sell. Every result is compared with 200 versions that trade at random times (same exits, same number of trades).

"Works" means ALL of: made money, beat random 97.5%+ of the time, made money in at least 3/4 of the parts (5 of 6 unseen stretches; 3 of 4 quarters of the full history), 20+ trades, and still made money with 1% slippage instead of 0.3%.

## US dollars · learned on the first 15%, traded on the other 85% (6 unseen stretches)

276 tests, **0 passed every check**, 23 promising. By chance alone about 7 would pass the luck check.

## US dollars · whole chart, standard settings (from candle 30)

276 tests, **0 passed every check**, 9 promising. By chance alone about 7 would pass the luck check.

## PLS · learned on the first 15%, traded on the other 85% (6 unseen stretches)

228 tests, **1 passed every check**, 9 promising. By chance alone about 6 would pass the luck check.

| Token | TF | Strategy | Result | With 1% slippage | Holding | Trades | Beat random | Profitable parts | Worst drop |
|---|---|---|---|---|---|---|---|---|---|
| PLSX | 1h | RSI dip-buy | +100.1% | +9.0% | +134% | 43 | 99.0% | 5/6 | 19% |

## PLS · whole chart, standard settings (from candle 30)

228 tests, **0 passed every check**, 6 promising. By chance alone about 6 would pass the luck check.

## Every result

| Unit | Test | Token | TF | Strategy | Result | With 1% slippage | Holding | Trades | Beat random | Profitable parts | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|
| USD | full | PLS | 15m | Volatility Snapback | −95.6% | −99.9% | −96% | 555 | 43% | 0/4 | fails |
| USD | full | PLS | 15m | Squeeze Breakout | −99.4% | −100.0% | −96% | 1033 | 98% | 0/4 | fails |
| USD | full | PLS | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | −96% | 1758 | 56% | 0/4 | fails |
| USD | full | PLS | 15m | Liquidity Breakout | −100.0% | −100.0% | −96% | 2019 | 100% | 0/4 | fails |
| USD | full | PLS | 15m | MACD Momentum Cross | −100.0% | −100.0% | −96% | 1964 | 37% | 0/4 | fails |
| USD | full | PLS | 15m | RSI dip-buy | −100.0% | −100.0% | −96% | 642 | 0% | 0/4 | fails |
| USD | full | PLS | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | −96% | 2414 | 75% | 0/4 | fails |
| USD | full | PLS | 15m | Supertrend Flip | −100.0% | −100.0% | −96% | 2470 | 82% | 0/4 | fails |
| USD | full | PLS | 15m | EMA Pullback Sniper | −100.0% | −100.0% | −96% | 4243 | 82% | 0/4 | fails |
| USD | full | PLS | 15m | Supertrend flip | −100.0% | −100.0% | −96% | 2658 | 0% | 0/4 | fails |
| USD | full | PLS | 15m | EMA crossover | −100.0% | −100.0% | −96% | 2611 | 0% | 0/4 | fails |
| USD | full | PLS | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −96% | 3655 | 0% | 0/4 | fails |
| USD | full | PLS | 1h | Volatility Snapback | −52.2% | −68.3% | −92% | 88 | 24% | 0/4 | fails |
| USD | full | PLS | 1h | Squeeze Breakout | −73.7% | −94.7% | −92% | 242 | 92% | 0/4 | fails |
| USD | full | PLS | 1h | Liquidity Breakout | −88.4% | −99.8% | −92% | 450 | 100% | 0/4 | fails |
| USD | full | PLS | 1h | Stoch RSI Dip Buy | −91.7% | −99.6% | −92% | 435 | 97% | 0/4 | fails |
| USD | full | PLS | 1h | Supertrend Flip | −95.2% | −99.8% | −92% | 501 | 94% | 0/4 | fails |
| USD | full | PLS | 1h | Trend Momentum Reclaim | −97.0% | −100.0% | −92% | 601 | 100% | 0/4 | fails |
| USD | full | PLS | 1h | MACD Momentum Cross | −97.1% | −99.9% | −92% | 522 | 48% | 0/4 | fails |
| USD | full | PLS | 1h | Supertrend flip | −99.6% | −100.0% | −92% | 515 | 31% | 0/4 | fails |
| USD | full | PLS | 1h | EMA Pullback Sniper | −99.7% | −100.0% | −92% | 994 | 100% | 0/4 | fails |
| USD | full | PLS | 1h | RSI dip-buy | −99.8% | −100.0% | −92% | 124 | 1% | 0/4 | fails |
| USD | full | PLS | 1h | EMA crossover | −100.0% | −100.0% | −92% | 625 | 6% | 0/4 | fails |
| USD | full | PLS | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −92% | 964 | 1% | 0/4 | fails |
| USD | full | PLS | 4h | Volatility Snapback | −12.7% | −19.1% | −98% | 20 | 56% | 1/4 | fails |
| USD | full | PLS | 4h | Squeeze Breakout | −34.2% | −54.9% | −98% | 64 | 74% | 0/4 | fails |
| USD | full | PLS | 4h | Liquidity Breakout | −40.6% | −67.9% | −98% | 107 | 88% | 0/4 | fails |
| USD | full | PLS | 4h | Stoch RSI Dip Buy | −51.1% | −72.6% | −98% | 104 | 73% | 0/4 | fails |
| USD | full | PLS | 4h | Supertrend Flip | −53.0% | −71.6% | −98% | 98 | 39% | 0/4 | fails |
| USD | full | PLS | 4h | MACD Momentum Cross | −56.1% | −77.4% | −98% | 117 | 70% | 0/4 | fails |
| USD | full | PLS | 4h | Trend Momentum Reclaim | −60.6% | −83.7% | −98% | 149 | 84% | 0/4 | fails |
| USD | full | PLS | 4h | EMA Pullback Sniper | −69.4% | −91.8% | −98% | 219 | 98% | 0/4 | fails |
| USD | full | PLS | 4h | EMA crossover | −77.6% | −97.2% | −98% | 148 | 86% | 0/4 | fails |
| USD | full | PLS | 4h | Trend Shield (price above its average) | −83.8% | −99.3% | −98% | 223 | 90% | 0/4 | fails |
| USD | full | PLS | 4h | Supertrend flip | −90.5% | −97.7% | −98% | 101 | 37% | 0/4 | fails |
| USD | full | PLS | 4h | RSI dip-buy | −92.7% | −95.4% | −98% | 32 | 21% | 0/4 | fails |
| USD | full | PLS | 1D | EMA crossover | +24.5% | −10.1% | −94% | 23 | 90% | 2/4 | fails |
| USD | full | PLS | 1D | Supertrend flip | +10.7% | −7.9% | −94% | 13 | 87% | 2/4 | fails |
| USD | full | PLS | 1D | Volatility Snapback | +3.8% | +0.9% | −94% | 5 | 100% | 2/4 | too-few |
| USD | full | PLS | 1D | Squeeze Breakout | +0.9% | +0.7% | −94% | 1 | 90% | 1/4 | too-few |
| USD | full | PLS | 1D | Liquidity Breakout | −5.9% | −8.8% | −94% | 18 | 80% | 1/4 | fails |
| USD | full | PLS | 1D | Stoch RSI Dip Buy | −8.3% | −11.7% | −94% | 11 | 35% | 2/4 | fails |
| USD | full | PLS | 1D | MACD Momentum Cross | −11.4% | −14.4% | −94% | 17 | 46% | 1/4 | fails |
| USD | full | PLS | 1D | Supertrend Flip | −12.9% | −14.6% | −94% | 12 | 17% | 0/4 | fails |
| USD | full | PLS | 1D | Trend Momentum Reclaim | −13.9% | −14.9% | −94% | 21 | 49% | 1/4 | fails |
| USD | full | PLS | 1D | EMA Pullback Sniper | −32.3% | −37.3% | −94% | 42 | 25% | 0/4 | fails |
| USD | full | PLS | 1D | Trend Shield (price above its average) | −59.8% | −77.1% | −94% | 40 | 63% | 0/4 | fails |
| USD | full | PLS | 1D | RSI dip-buy | −93.8% | −94.2% | −94% | 5 | 7% | 0/4 | too-few |
| USD | full | PLSX | 15m | Volatility Snapback | −91.7% | −99.8% | −90% | 503 | 61% | 0/4 | fails |
| USD | full | PLSX | 15m | Squeeze Breakout | −99.0% | −100.0% | −90% | 1028 | 100% | 0/4 | fails |
| USD | full | PLSX | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | −90% | 1780 | 79% | 0/4 | fails |
| USD | full | PLSX | 15m | MACD Momentum Cross | −100.0% | −100.0% | −90% | 1908 | 78% | 0/4 | fails |
| USD | full | PLSX | 15m | Liquidity Breakout | −100.0% | −100.0% | −90% | 2174 | 91% | 0/4 | fails |
| USD | full | PLSX | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | −90% | 2193 | 63% | 0/4 | fails |
| USD | full | PLSX | 15m | RSI dip-buy | −100.0% | −100.0% | −90% | 668 | 0% | 0/4 | fails |
| USD | full | PLSX | 15m | Supertrend Flip | −100.0% | −100.0% | −90% | 3254 | 80% | 0/4 | fails |
| USD | full | PLSX | 15m | EMA Pullback Sniper | −100.0% | −100.0% | −90% | 3763 | 79% | 0/4 | fails |
| USD | full | PLSX | 15m | EMA crossover | −100.0% | −100.0% | −90% | 2612 | 0% | 0/4 | fails |
| USD | full | PLSX | 15m | Supertrend flip | −100.0% | −100.0% | −90% | 3518 | 0% | 0/4 | fails |
| USD | full | PLSX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −90% | 3631 | 0% | 0/4 | fails |
| USD | full | PLSX | 1h | Volatility Snapback | −9.9% | −42.2% | −81% | 70 | 100% | 1/4 | fails |
| USD | full | PLSX | 1h | Squeeze Breakout | −60.4% | −91.6% | −81% | 225 | 98% | 0/4 | fails |
| USD | full | PLSX | 1h | Stoch RSI Dip Buy | −87.8% | −99.3% | −81% | 422 | 98% | 0/4 | fails |
| USD | full | PLSX | 1h | Liquidity Breakout | −93.4% | −99.9% | −81% | 508 | 87% | 0/4 | fails |
| USD | full | PLSX | 1h | Supertrend Flip | −94.5% | −99.9% | −81% | 651 | 100% | 0/4 | fails |
| USD | full | PLSX | 1h | Trend Momentum Reclaim | −95.2% | −99.9% | −81% | 595 | 98% | 0/4 | fails |
| USD | full | PLSX | 1h | MACD Momentum Cross | −97.4% | −99.9% | −81% | 554 | 24% | 0/4 | fails |
| USD | full | PLSX | 1h | RSI dip-buy | −98.3% | −99.7% | −81% | 137 | 7% | 0/4 | fails |
| USD | full | PLSX | 1h | EMA Pullback Sniper | −99.2% | −100.0% | −81% | 951 | 100% | 0/4 | fails |
| USD | full | PLSX | 1h | EMA crossover | −100.0% | −100.0% | −81% | 656 | 7% | 0/4 | fails |
| USD | full | PLSX | 1h | Supertrend flip | −100.0% | −100.0% | −81% | 669 | 0% | 0/4 | fails |
| USD | full | PLSX | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −81% | 987 | 1% | 0/4 | fails |
| USD | full | PLSX | 4h | Volatility Snapback | +4.0% | +2.4% | −96% | 6 | 97% | 3/4 | too-few |
| USD | full | PLSX | 4h | Squeeze Breakout | −41.5% | −54.7% | −96% | 58 | 27% | 0/4 | fails |
| USD | full | PLSX | 4h | Stoch RSI Dip Buy | −45.7% | −69.8% | −96% | 98 | 77% | 0/4 | fails |
| USD | full | PLSX | 4h | Liquidity Breakout | −47.9% | −68.6% | −96% | 121 | 83% | 0/4 | fails |
| USD | full | PLSX | 4h | Supertrend Flip | −65.1% | −83.5% | −96% | 124 | 21% | 0/4 | fails |
| USD | full | PLSX | 4h | Trend Momentum Reclaim | −65.7% | −80.2% | −96% | 155 | 68% | 0/4 | fails |
| USD | full | PLSX | 4h | MACD Momentum Cross | −76.5% | −87.6% | −96% | 140 | 6% | 0/4 | fails |
| USD | full | PLSX | 4h | EMA Pullback Sniper | −82.2% | −93.3% | −96% | 239 | 65% | 0/4 | fails |
| USD | full | PLSX | 4h | RSI dip-buy | −89.9% | −93.2% | −96% | 28 | 22% | 0/4 | fails |
| USD | full | PLSX | 4h | Supertrend flip | −93.7% | −99.0% | −96% | 128 | 27% | 0/4 | fails |
| USD | full | PLSX | 4h | EMA crossover | −94.4% | −99.4% | −96% | 161 | 35% | 0/4 | fails |
| USD | full | PLSX | 4h | Trend Shield (price above its average) | −98.7% | −100.0% | −96% | 267 | 18% | 0/4 | fails |
| USD | full | PLSX | 1D | Supertrend flip | +135.8% | +96.2% | −90% | 13 | 94% | 3/4 | maybe |
| USD | full | PLSX | 1D | Trend Shield (price above its average) | +13.0% | −30.1% | −90% | 34 | 78% | 2/4 | fails |
| USD | full | PLSX | 1D | Volatility Snapback | +2.8% | +2.6% | −90% | 1 | 95% | 1/4 | too-few |
| USD | full | PLSX | 1D | Supertrend Flip | −1.8% | +0.8% | −90% | 12 | 87% | 2/4 | fails |
| USD | full | PLSX | 1D | MACD Momentum Cross | −2.1% | −7.5% | −90% | 15 | 91% | 2/4 | fails |
| USD | full | PLSX | 1D | Liquidity Breakout | −2.6% | −11.6% | −90% | 23 | 94% | 2/4 | fails |
| USD | full | PLSX | 1D | Squeeze Breakout | −6.5% | −6.9% | −90% | 3 | 14% | 0/4 | too-few |
| USD | full | PLSX | 1D | Trend Momentum Reclaim | −7.4% | −17.4% | −90% | 21 | 85% | 1/4 | fails |
| USD | full | PLSX | 1D | Stoch RSI Dip Buy | −15.3% | −18.8% | −90% | 11 | 6% | 1/4 | fails |
| USD | full | PLSX | 1D | EMA Pullback Sniper | −20.0% | −36.6% | −90% | 41 | 83% | 0/4 | fails |
| USD | full | PLSX | 1D | EMA crossover | −58.2% | −71.1% | −90% | 26 | 49% | 1/4 | fails |
| USD | full | PLSX | 1D | RSI dip-buy | −74.6% | −76.6% | −90% | 6 | 28% | 1/4 | too-few |
| USD | full | HEX | 15m | Volatility Snapback | −93.7% | −99.8% | −93% | 511 | 51% | 0/4 | fails |
| USD | full | HEX | 15m | Squeeze Breakout | −99.5% | −100.0% | −93% | 986 | 34% | 0/4 | fails |
| USD | full | HEX | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | −93% | 1701 | 62% | 0/4 | fails |
| USD | full | HEX | 15m | RSI dip-buy | −100.0% | −100.0% | −93% | 646 | 0% | 0/4 | fails |
| USD | full | HEX | 15m | Liquidity Breakout | −100.0% | −100.0% | −93% | 2053 | 91% | 0/4 | fails |
| USD | full | HEX | 15m | MACD Momentum Cross | −100.0% | −100.0% | −93% | 2077 | 34% | 0/4 | fails |
| USD | full | HEX | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | −93% | 2175 | 79% | 0/4 | fails |
| USD | full | HEX | 15m | Supertrend Flip | −100.0% | −100.0% | −93% | 2998 | 84% | 0/4 | fails |
| USD | full | HEX | 15m | EMA Pullback Sniper | −100.0% | −100.0% | −93% | 3773 | 32% | 0/4 | fails |
| USD | full | HEX | 15m | EMA crossover | −100.0% | −100.0% | −93% | 2711 | 0% | 0/4 | fails |
| USD | full | HEX | 15m | Supertrend flip | −100.0% | −100.0% | −93% | 3226 | 0% | 0/4 | fails |
| USD | full | HEX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −93% | 3844 | 0% | 0/4 | fails |
| USD | full | HEX | 1h | Volatility Snapback | −30.3% | −56.8% | −85% | 73 | 92% | 0/4 | fails |
| USD | full | HEX | 1h | Squeeze Breakout | −79.0% | −95.6% | −85% | 240 | 68% | 0/4 | fails |
| USD | full | HEX | 1h | RSI dip-buy | −84.8% | −97.4% | −85% | 125 | 54% | 2/4 | fails |
| USD | full | HEX | 1h | Stoch RSI Dip Buy | −89.1% | −99.1% | −85% | 390 | 97% | 0/4 | fails |
| USD | full | HEX | 1h | Liquidity Breakout | −96.4% | −99.9% | −85% | 474 | 63% | 0/4 | fails |
| USD | full | HEX | 1h | MACD Momentum Cross | −98.6% | −100.0% | −85% | 550 | 12% | 0/4 | fails |
| USD | full | HEX | 1h | Trend Momentum Reclaim | −98.6% | −100.0% | −85% | 636 | 88% | 0/4 | fails |
| USD | full | HEX | 1h | Supertrend Flip | −99.3% | −100.0% | −85% | 603 | 14% | 0/4 | fails |
| USD | full | HEX | 1h | EMA Pullback Sniper | −99.9% | −100.0% | −85% | 965 | 85% | 0/4 | fails |
| USD | full | HEX | 1h | Supertrend flip | −100.0% | −100.0% | −85% | 621 | 0% | 0/4 | fails |
| USD | full | HEX | 1h | EMA crossover | −100.0% | −100.0% | −85% | 696 | 0% | 0/4 | fails |
| USD | full | HEX | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −85% | 1058 | 0% | 0/4 | fails |
| USD | full | HEX | 4h | Volatility Snapback | −14.9% | −21.2% | −97% | 11 | 19% | 0/4 | fails |
| USD | full | HEX | 4h | Squeeze Breakout | −28.3% | −51.6% | −97% | 62 | 88% | 0/4 | fails |
| USD | full | HEX | 4h | RSI dip-buy | −50.8% | −68.7% | −97% | 32 | 65% | 1/4 | fails |
| USD | full | HEX | 4h | Liquidity Breakout | −53.0% | −77.0% | −97% | 125 | 88% | 0/4 | fails |
| USD | full | HEX | 4h | Supertrend Flip | −55.5% | −72.1% | −97% | 107 | 65% | 0/4 | fails |
| USD | full | HEX | 4h | Stoch RSI Dip Buy | −56.6% | −70.2% | −97% | 103 | 56% | 0/4 | fails |
| USD | full | HEX | 4h | MACD Momentum Cross | −66.9% | −80.2% | −97% | 136 | 63% | 0/4 | fails |
| USD | full | HEX | 4h | Trend Momentum Reclaim | −80.4% | −88.8% | −97% | 169 | 28% | 0/4 | fails |
| USD | full | HEX | 4h | EMA Pullback Sniper | −91.0% | −96.8% | −97% | 242 | 18% | 0/4 | fails |
| USD | full | HEX | 4h | EMA crossover | −94.4% | −99.4% | −97% | 163 | 32% | 0/4 | fails |
| USD | full | HEX | 4h | Trend Shield (price above its average) | −94.4% | −99.8% | −97% | 247 | 53% | 1/4 | fails |
| USD | full | HEX | 4h | Supertrend flip | −97.0% | −99.4% | −97% | 111 | 13% | 1/4 | fails |
| USD | full | HEX | 1D | Supertrend flip | +137.5% | +100.4% | −91% | 12 | 91% | 3/4 | maybe |
| USD | full | HEX | 1D | Trend Shield (price above its average) | +57.1% | +5.8% | −91% | 28 | 89% | 2/4 | fails |
| USD | full | HEX | 1D | Supertrend Flip | −3.4% | −5.2% | −91% | 11 | 82% | 2/4 | fails |
| USD | full | HEX | 1D | Volatility Snapback | −3.6% | −4.1% | −91% | 3 | 49% | 0/4 | too-few |
| USD | full | HEX | 1D | Squeeze Breakout | −4.6% | −9.0% | −91% | 7 | 59% | 1/4 | too-few |
| USD | full | HEX | 1D | MACD Momentum Cross | −6.4% | −11.8% | −91% | 17 | 90% | 1/4 | fails |
| USD | full | HEX | 1D | Liquidity Breakout | −9.1% | −17.1% | −91% | 21 | 86% | 1/4 | fails |
| USD | full | HEX | 1D | Stoch RSI Dip Buy | −18.3% | −20.8% | −91% | 18 | 25% | 0/4 | fails |
| USD | full | HEX | 1D | EMA crossover | −31.8% | −52.7% | −91% | 26 | 72% | 2/4 | fails |
| USD | full | HEX | 1D | Trend Momentum Reclaim | −34.3% | −37.4% | −91% | 28 | 3% | 0/4 | fails |
| USD | full | HEX | 1D | RSI dip-buy | −34.4% | −41.4% | −91% | 8 | 70% | 2/4 | too-few |
| USD | full | HEX | 1D | EMA Pullback Sniper | −44.1% | −51.0% | −91% | 46 | 13% | 0/4 | fails |
| USD | full | INC | 15m | Volatility Snapback | −93.4% | −99.8% | −98% | 515 | 42% | 0/4 | fails |
| USD | full | INC | 15m | Squeeze Breakout | −98.8% | −100.0% | −98% | 955 | 95% | 0/4 | fails |
| USD | full | INC | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | −98% | 1715 | 63% | 0/4 | fails |
| USD | full | INC | 15m | Liquidity Breakout | −100.0% | −100.0% | −98% | 2084 | 99% | 0/4 | fails |
| USD | full | INC | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | −98% | 1970 | 61% | 0/4 | fails |
| USD | full | INC | 15m | MACD Momentum Cross | −100.0% | −100.0% | −98% | 1934 | 36% | 0/4 | fails |
| USD | full | INC | 15m | RSI dip-buy | −100.0% | −100.0% | −98% | 698 | 0% | 1/4 | fails |
| USD | full | INC | 15m | Supertrend Flip | −100.0% | −100.0% | −98% | 3320 | 98% | 0/4 | fails |
| USD | full | INC | 15m | EMA Pullback Sniper | −100.0% | −100.0% | −98% | 3489 | 88% | 0/4 | fails |
| USD | full | INC | 15m | EMA crossover | −100.0% | −100.0% | −98% | 2648 | 0% | 0/4 | fails |
| USD | full | INC | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −98% | 3611 | 0% | 0/4 | fails |
| USD | full | INC | 15m | Supertrend flip | −100.0% | −100.0% | −98% | 3595 | 0% | 0/4 | fails |
| USD | full | INC | 1h | Volatility Snapback | −25.8% | −52.6% | −96% | 69 | 90% | 0/4 | fails |
| USD | full | INC | 1h | Squeeze Breakout | −76.4% | −93.6% | −96% | 237 | 59% | 0/4 | fails |
| USD | full | INC | 1h | Stoch RSI Dip Buy | −89.0% | −99.3% | −96% | 407 | 94% | 0/4 | fails |
| USD | full | INC | 1h | Liquidity Breakout | −96.1% | −99.9% | −96% | 513 | 71% | 0/4 | fails |
| USD | full | INC | 1h | Trend Momentum Reclaim | −97.5% | −100.0% | −96% | 605 | 83% | 0/4 | fails |
| USD | full | INC | 1h | MACD Momentum Cross | −98.3% | −100.0% | −96% | 562 | 10% | 0/4 | fails |
| USD | full | INC | 1h | Supertrend Flip | −98.9% | −100.0% | −96% | 671 | 57% | 0/4 | fails |
| USD | full | INC | 1h | EMA Pullback Sniper | −99.6% | −100.0% | −96% | 937 | 97% | 0/4 | fails |
| USD | full | INC | 1h | RSI dip-buy | −99.7% | −99.9% | −96% | 125 | 3% | 0/4 | fails |
| USD | full | INC | 1h | Supertrend flip | −100.0% | −100.0% | −96% | 699 | 2% | 1/4 | fails |
| USD | full | INC | 1h | EMA crossover | −100.0% | −100.0% | −96% | 680 | 2% | 1/4 | fails |
| USD | full | INC | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −96% | 1067 | 0% | 0/4 | fails |
| USD | full | INC | 4h | Volatility Snapback | −0.6% | −6.5% | −99% | 5 | 78% | 3/4 | too-few |
| USD | full | INC | 4h | Squeeze Breakout | −38.6% | −55.5% | −99% | 54 | 38% | 0/4 | fails |
| USD | full | INC | 4h | Liquidity Breakout | −45.3% | −67.9% | −99% | 114 | 92% | 0/4 | fails |
| USD | full | INC | 4h | Stoch RSI Dip Buy | −53.8% | −67.7% | −99% | 96 | 51% | 0/4 | fails |
| USD | full | INC | 4h | Trend Momentum Reclaim | −66.7% | −84.8% | −99% | 155 | 73% | 0/4 | fails |
| USD | full | INC | 4h | Supertrend Flip | −70.1% | −85.1% | −99% | 129 | 24% | 0/4 | fails |
| USD | full | INC | 4h | MACD Momentum Cross | −72.2% | −85.8% | −99% | 138 | 26% | 0/4 | fails |
| USD | full | INC | 4h | EMA Pullback Sniper | −84.4% | −94.2% | −99% | 230 | 53% | 0/4 | fails |
| USD | full | INC | 4h | EMA crossover | −93.0% | −99.3% | −99% | 167 | 67% | 1/4 | fails |
| USD | full | INC | 4h | Supertrend flip | −99.0% | −99.9% | −99% | 132 | 8% | 1/4 | fails |
| USD | full | INC | 4h | RSI dip-buy | −99.2% | −99.4% | −99% | 25 | 7% | 0/4 | fails |
| USD | full | INC | 4h | Trend Shield (price above its average) | −99.7% | −100.0% | −99% | 293 | 12% | 1/4 | fails |
| USD | full | INC | 1D | EMA crossover | +118.8% | +67.3% | −98% | 19 | 93% | 1/4 | maybe |
| USD | full | INC | 1D | Trend Shield (price above its average) | +28.4% | −17.2% | −98% | 31 | 86% | 1/4 | fails |
| USD | full | INC | 1D | Volatility Snapback | +0.8% | +2.6% | −98% | 1 | 82% | 1/4 | too-few |
| USD | full | INC | 1D | Squeeze Breakout | −2.9% | −3.5% | −98% | 4 | 52% | 2/4 | too-few |
| USD | full | INC | 1D | MACD Momentum Cross | −6.8% | −16.5% | −98% | 15 | 78% | 1/4 | fails |
| USD | full | INC | 1D | Liquidity Breakout | −7.2% | −13.1% | −98% | 19 | 80% | 1/4 | fails |
| USD | full | INC | 1D | Stoch RSI Dip Buy | −9.6% | −11.6% | −98% | 13 | 47% | 1/4 | fails |
| USD | full | INC | 1D | Trend Momentum Reclaim | −9.7% | −18.0% | −98% | 24 | 81% | 1/4 | fails |
| USD | full | INC | 1D | EMA Pullback Sniper | −11.8% | −25.5% | −98% | 38 | 97% | 1/4 | fails |
| USD | full | INC | 1D | Supertrend Flip | −16.0% | −18.2% | −98% | 15 | 23% | 0/4 | fails |
| USD | full | INC | 1D | RSI dip-buy | −50.4% | −53.8% | −98% | 5 | 59% | 1/4 | too-few |
| USD | full | INC | 1D | Supertrend flip | −53.5% | −62.9% | −98% | 16 | 64% | 1/4 | fails |
| USD | full | eHEX | 15m | Volatility Snapback | −92.0% | −99.7% | −97% | 476 | 87% | 0/4 | fails |
| USD | full | eHEX | 15m | Squeeze Breakout | −99.7% | −100.0% | −97% | 986 | 28% | 0/4 | fails |
| USD | full | eHEX | 15m | RSI dip-buy | −99.8% | −100.0% | −97% | 547 | 30% | 0/4 | fails |
| USD | full | eHEX | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | −97% | 1712 | 65% | 0/4 | fails |
| USD | full | eHEX | 15m | Liquidity Breakout | −100.0% | −100.0% | −97% | 1789 | 41% | 0/4 | fails |
| USD | full | eHEX | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | −97% | 2448 | 8% | 0/4 | fails |
| USD | full | eHEX | 15m | MACD Momentum Cross | −100.0% | −100.0% | −97% | 2531 | 16% | 0/4 | fails |
| USD | full | eHEX | 15m | Supertrend Flip | −100.0% | −100.0% | −97% | 2668 | 16% | 0/4 | fails |
| USD | full | eHEX | 15m | EMA Pullback Sniper | −100.0% | −100.0% | −97% | 4009 | 16% | 0/4 | fails |
| USD | full | eHEX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −97% | 4364 | 0% | 0/4 | fails |
| USD | full | eHEX | 15m | EMA crossover | −100.0% | −100.0% | −97% | 2861 | 0% | 0/4 | fails |
| USD | full | eHEX | 15m | Supertrend flip | −100.0% | −100.0% | −97% | 2801 | 0% | 0/4 | fails |
| USD | full | eHEX | 1h | Volatility Snapback | −34.1% | −58.5% | −97% | 71 | 88% | 2/4 | fails |
| USD | full | eHEX | 1h | RSI dip-buy | −61.2% | −92.9% | −97% | 120 | 78% | 2/4 | fails |
| USD | full | eHEX | 1h | Squeeze Breakout | −85.4% | −96.2% | −97% | 252 | 65% | 0/4 | fails |
| USD | full | eHEX | 1h | Liquidity Breakout | −93.7% | −99.8% | −97% | 415 | 97% | 0/4 | fails |
| USD | full | eHEX | 1h | Stoch RSI Dip Buy | −96.0% | −99.6% | −97% | 375 | 22% | 0/4 | fails |
| USD | full | eHEX | 1h | Supertrend Flip | −98.8% | −99.9% | −97% | 451 | 10% | 0/4 | fails |
| USD | full | eHEX | 1h | MACD Momentum Cross | −99.4% | −100.0% | −97% | 573 | 13% | 0/4 | fails |
| USD | full | eHEX | 1h | Trend Momentum Reclaim | −99.7% | −100.0% | −97% | 643 | 32% | 0/4 | fails |
| USD | full | eHEX | 1h | EMA Pullback Sniper | −100.0% | −100.0% | −97% | 1038 | 51% | 0/4 | fails |
| USD | full | eHEX | 1h | Supertrend flip | −100.0% | −100.0% | −97% | 459 | 0% | 0/4 | fails |
| USD | full | eHEX | 1h | EMA crossover | −100.0% | −100.0% | −97% | 697 | 0% | 0/4 | fails |
| USD | full | eHEX | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −97% | 1204 | 0% | 0/4 | fails |
| USD | full | eHEX | 4h | Volatility Snapback | −13.7% | −15.5% | −97% | 9 | 15% | 1/4 | too-few |
| USD | full | eHEX | 4h | RSI dip-buy | −36.5% | −59.0% | −97% | 31 | 73% | 2/4 | fails |
| USD | full | eHEX | 4h | Squeeze Breakout | −41.9% | −51.0% | −97% | 46 | 18% | 0/4 | fails |
| USD | full | eHEX | 4h | Supertrend Flip | −47.6% | −62.0% | −97% | 91 | 64% | 0/4 | fails |
| USD | full | eHEX | 4h | Liquidity Breakout | −48.6% | −60.3% | −97% | 93 | 64% | 0/4 | fails |
| USD | full | eHEX | 4h | Stoch RSI Dip Buy | −49.4% | −70.1% | −97% | 91 | 62% | 0/4 | fails |
| USD | full | eHEX | 4h | Trend Momentum Reclaim | −79.2% | −92.6% | −97% | 169 | 34% | 0/4 | fails |
| USD | full | eHEX | 4h | MACD Momentum Cross | −80.1% | −89.1% | −97% | 149 | 10% | 0/4 | fails |
| USD | full | eHEX | 4h | EMA Pullback Sniper | −90.4% | −97.9% | −97% | 274 | 53% | 0/4 | fails |
| USD | full | eHEX | 4h | EMA crossover | −93.8% | −99.4% | −97% | 171 | 39% | 0/4 | fails |
| USD | full | eHEX | 4h | Trend Shield (price above its average) | −98.9% | −100.0% | −97% | 295 | 14% | 0/4 | fails |
| USD | full | eHEX | 4h | Supertrend flip | −99.4% | −99.8% | −97% | 94 | 4% | 1/4 | fails |
| USD | full | eHEX | 1D | Volatility Snapback | −2.2% | −2.4% | −96% | 1 | 17% | 0/4 | too-few |
| USD | full | eHEX | 1D | Squeeze Breakout | −4.3% | −5.3% | −96% | 6 | 52% | 1/4 | too-few |
| USD | full | eHEX | 1D | Supertrend Flip | −5.3% | −13.2% | −96% | 12 | 75% | 1/4 | fails |
| USD | full | eHEX | 1D | Stoch RSI Dip Buy | −6.6% | −11.2% | −96% | 11 | 57% | 2/4 | fails |
| USD | full | eHEX | 1D | Liquidity Breakout | −7.8% | −13.7% | −96% | 19 | 81% | 1/4 | fails |
| USD | full | eHEX | 1D | MACD Momentum Cross | −17.4% | −22.8% | −96% | 22 | 44% | 1/4 | fails |
| USD | full | eHEX | 1D | Trend Momentum Reclaim | −39.1% | −42.4% | −96% | 33 | 1% | 0/4 | fails |
| USD | full | eHEX | 1D | EMA Pullback Sniper | −47.7% | −55.2% | −96% | 53 | 7% | 0/4 | fails |
| USD | full | eHEX | 1D | RSI dip-buy | −65.7% | −68.5% | −96% | 6 | 51% | 1/4 | too-few |
| USD | full | eHEX | 1D | Supertrend flip | −79.0% | −82.3% | −96% | 12 | 41% | 1/4 | fails |
| USD | full | eHEX | 1D | EMA crossover | −86.8% | −91.6% | −96% | 32 | 26% | 1/4 | fails |
| USD | full | eHEX | 1D | Trend Shield (price above its average) | −89.6% | −94.4% | −96% | 44 | 22% | 1/4 | fails |
| USD | full | PRVX | 15m | Squeeze Breakout | −56.7% | −91.5% | −60% | 181 | 95% | 0/4 | fails |
| USD | full | PRVX | 15m | Volatility Snapback | −62.3% | −91.3% | −60% | 181 | 71% | 0/4 | fails |
| USD | full | PRVX | 15m | MACD Momentum Cross | −79.2% | −98.0% | −60% | 273 | 25% | 0/4 | fails |
| USD | full | PRVX | 15m | Trend Momentum Reclaim | −82.2% | −99.8% | −60% | 334 | 85% | 0/4 | fails |
| USD | full | PRVX | 15m | Stoch RSI Dip Buy | −84.6% | −99.7% | −60% | 352 | 77% | 0/4 | fails |
| USD | full | PRVX | 15m | Liquidity Breakout | −85.3% | −99.9% | −60% | 379 | 86% | 0/4 | fails |
| USD | full | PRVX | 15m | Supertrend Flip | −95.5% | −100.0% | −60% | 561 | 65% | 0/4 | fails |
| USD | full | PRVX | 15m | EMA Pullback Sniper | −95.6% | −100.0% | −60% | 596 | 97% | 0/4 | fails |
| USD | full | PRVX | 15m | EMA crossover | −98.8% | −100.0% | −60% | 487 | 18% | 0/4 | fails |
| USD | full | PRVX | 15m | RSI dip-buy | −98.8% | −99.9% | −60% | 160 | 0% | 0/4 | fails |
| USD | full | PRVX | 15m | Trend Shield (price above its average) | −99.1% | −100.0% | −60% | 556 | 30% | 0/4 | fails |
| USD | full | PRVX | 15m | Supertrend flip | −99.7% | −100.0% | −60% | 679 | 18% | 0/4 | fails |
| USD | full | PRVX | 1h | EMA crossover | +36.8% | −72.7% | −58% | 114 | 100% | 2/4 | maybe |
| USD | full | PRVX | 1h | Trend Shield (price above its average) | +4.7% | −86.7% | −58% | 146 | 100% | 2/4 | maybe |
| USD | full | PRVX | 1h | Supertrend flip | −6.4% | −82.3% | −58% | 118 | 97% | 2/4 | fails |
| USD | full | PRVX | 1h | Squeeze Breakout | −14.3% | −39.1% | −58% | 44 | 98% | 1/4 | fails |
| USD | full | PRVX | 1h | Volatility Snapback | −31.3% | −45.3% | −58% | 40 | 12% | 0/4 | fails |
| USD | full | PRVX | 1h | MACD Momentum Cross | −35.4% | −59.9% | −58% | 65 | 28% | 0/4 | fails |
| USD | full | PRVX | 1h | Liquidity Breakout | −38.0% | −72.7% | −58% | 94 | 94% | 1/4 | fails |
| USD | full | PRVX | 1h | Stoch RSI Dip Buy | −48.5% | −76.3% | −58% | 98 | 23% | 0/4 | fails |
| USD | full | PRVX | 1h | Trend Momentum Reclaim | −49.1% | −79.2% | −58% | 101 | 38% | 0/4 | fails |
| USD | full | PRVX | 1h | Supertrend Flip | −50.6% | −77.8% | −58% | 113 | 67% | 0/4 | fails |
| USD | full | PRVX | 1h | EMA Pullback Sniper | −62.4% | −97.3% | −58% | 184 | 97% | 0/4 | fails |
| USD | full | PRVX | 1h | RSI dip-buy | −92.2% | −94.9% | −58% | 29 | 0% | 0/4 | fails |
| USD | full | PRVX | 4h | Supertrend flip | +69.2% | +24.0% | −73% | 22 | 98% | 2/4 | maybe |
| USD | full | PRVX | 4h | Trend Shield (price above its average) | +46.7% | −14.2% | −73% | 38 | 99% | 3/4 | maybe |
| USD | full | PRVX | 4h | EMA crossover | +44.8% | +1.7% | −73% | 25 | 95% | 3/4 | maybe |
| USD | full | PRVX | 4h | Liquidity Breakout | +8.0% | −0.6% | −73% | 22 | 99% | 2/4 | maybe |
| USD | full | PRVX | 4h | Squeeze Breakout | +0.6% | −4.8% | −73% | 6 | 87% | 2/4 | too-few |
| USD | full | PRVX | 4h | Supertrend Flip | −6.2% | −18.0% | −73% | 21 | 76% | 2/4 | fails |
| USD | full | PRVX | 4h | Trend Momentum Reclaim | −6.5% | −16.2% | −73% | 22 | 79% | 2/4 | fails |
| USD | full | PRVX | 4h | MACD Momentum Cross | −9.2% | −19.1% | −73% | 13 | 42% | 0/4 | fails |
| USD | full | PRVX | 4h | Volatility Snapback | −9.3% | −10.9% | −73% | 6 | 10% | 0/4 | too-few |
| USD | full | PRVX | 4h | Stoch RSI Dip Buy | −14.7% | −24.8% | −73% | 18 | 25% | 1/4 | fails |
| USD | full | PRVX | 4h | EMA Pullback Sniper | −18.7% | −34.8% | −73% | 32 | 49% | 1/4 | fails |
| USD | full | PRVX | 4h | RSI dip-buy | −61.4% | −65.5% | −73% | 8 | 31% | 1/4 | too-few |
| USD | unseen | PLS | 15m | App AI learner (its own 40/60 split) | −13.2% |  | −93% | 25 | FAILS OOS | 1/4 | fails |
| USD | unseen | PLS | 15m | Supertrend Flip | −16.6% | −49.4% | −93% | 55 | 91% | 1/6 | fails |
| USD | unseen | PLS | 15m | MACD Momentum Cross | −19.3% | −51.6% | −93% | 62 | 88% | 2/6 | fails |
| USD | unseen | PLS | 15m | Liquidity Breakout | −24.4% | −52.5% | −93% | 61 | 71% | 1/6 | fails |
| USD | unseen | PLS | 15m | EMA Pullback Sniper | −27.4% | −61.4% | −93% | 70 | 69% | 1/6 | fails |
| USD | unseen | PLS | 15m | Stoch RSI Dip Buy | −29.2% | −60.3% | −93% | 83 | 75% | 0/6 | fails |
| USD | unseen | PLS | 15m | Squeeze Breakout | −32.2% | −59.9% | −93% | 72 | 63% | 0/6 | fails |
| USD | unseen | PLS | 15m | Volatility Snapback | −33.9% | −64.6% | −93% | 82 | 50% | 1/6 | fails |
| USD | unseen | PLS | 15m | Trend Momentum Reclaim | −34.4% | −64.6% | −93% | 81 | 27% | 1/6 | fails |
| USD | unseen | PLS | 15m | EMA crossover | −95.5% | −99.9% | −93% | 316 | 67% | 1/6 | fails |
| USD | unseen | PLS | 15m | RSI dip-buy | −99.0% | −100.0% | −93% | 318 | 9% | 1/6 | fails |
| USD | unseen | PLS | 15m | Supertrend flip | −100.0% | −100.0% | −93% | 1552 | 2% | 0/6 | fails |
| USD | unseen | PLS | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −93% | 1478 | 0% | 0/6 | fails |
| USD | unseen | PLS | 1h | EMA crossover | +72.4% | −30.2% | −92% | 64 | 98% | 3/6 | maybe |
| USD | unseen | PLS | 1h | Trend Momentum Reclaim | −9.5% | −29.8% | −92% | 45 | 91% | 2/6 | fails |
| USD | unseen | PLS | 1h | Liquidity Breakout | −10.4% | −41.8% | −92% | 50 | 84% | 2/6 | fails |
| USD | unseen | PLS | 1h | App AI learner (its own 40/60 split) | −14.5% |  | −92% | 41 | FAILS OOS | 0/4 | fails |
| USD | unseen | PLS | 1h | MACD Momentum Cross | −16.5% | −45.3% | −92% | 57 | 86% | 2/6 | fails |
| USD | unseen | PLS | 1h | Stoch RSI Dip Buy | −19.4% | −37.7% | −92% | 44 | 67% | 1/6 | fails |
| USD | unseen | PLS | 1h | Squeeze Breakout | −20.4% | −38.6% | −92% | 46 | 92% | 0/6 | fails |
| USD | unseen | PLS | 1h | EMA Pullback Sniper | −21.6% | −57.4% | −92% | 64 | 84% | 2/6 | fails |
| USD | unseen | PLS | 1h | Volatility Snapback | −28.4% | −48.3% | −92% | 51 | 43% | 0/6 | fails |
| USD | unseen | PLS | 1h | Supertrend Flip | −29.3% | −54.4% | −92% | 63 | 59% | 1/6 | fails |
| USD | unseen | PLS | 1h | RSI dip-buy | −60.0% | −77.3% | −92% | 40 | 55% | 2/6 | fails |
| USD | unseen | PLS | 1h | Trend Shield (price above its average) | −98.2% | −100.0% | −92% | 445 | 74% | 1/6 | fails |
| USD | unseen | PLS | 1h | Supertrend flip | −99.2% | −100.0% | −92% | 308 | 2% | 0/6 | fails |
| USD | unseen | PLS | 4h | EMA crossover | +119.3% | +8.2% | −93% | 50 | 99% | 4/6 | maybe |
| USD | unseen | PLS | 4h | MACD Momentum Cross | −1.5% | −21.5% | −93% | 33 | 84% | 1/6 | fails |
| USD | unseen | PLS | 4h | EMA Pullback Sniper | −2.8% | −15.4% | −93% | 40 | 84% | 2/6 | fails |
| USD | unseen | PLS | 4h | Volatility Snapback | −7.9% | −26.6% | −93% | 27 | 94% | 3/6 | fails |
| USD | unseen | PLS | 4h | App AI learner (its own 40/60 split) | −7.9% |  | −93% | 18 | FAILS OOS | 1/4 | fails |
| USD | unseen | PLS | 4h | Liquidity Breakout | −8.5% | −30.4% | −93% | 44 | 67% | 3/6 | fails |
| USD | unseen | PLS | 4h | Trend Shield (price above its average) | −13.9% | −75.9% | −93% | 90 | 93% | 3/6 | fails |
| USD | unseen | PLS | 4h | Supertrend Flip | −16.9% | −25.9% | −93% | 27 | 22% | 1/6 | fails |
| USD | unseen | PLS | 4h | Squeeze Breakout | −17.2% | −24.9% | −93% | 32 | 58% | 1/6 | fails |
| USD | unseen | PLS | 4h | Trend Momentum Reclaim | −20.3% | −32.8% | −93% | 34 | 30% | 2/6 | fails |
| USD | unseen | PLS | 4h | Stoch RSI Dip Buy | −21.3% | −39.6% | −93% | 46 | 34% | 1/6 | fails |
| USD | unseen | PLS | 4h | RSI dip-buy | −41.6% | −59.6% | −93% | 26 | 59% | 2/6 | fails |
| USD | unseen | PLS | 4h | Supertrend flip | −87.3% | −98.4% | −93% | 148 | 51% | 1/6 | fails |
| USD | unseen | PLS | 1D | Supertrend flip | +31.6% | +11.1% | −93% | 12 | 90% | 3/6 | maybe |
| USD | unseen | PLS | 1D | Trend Shield (price above its average) | +31.4% | −21.0% | −93% | 36 | 92% | 3/6 | maybe |
| USD | unseen | PLS | 1D | EMA crossover | +21.1% | −14.9% | −93% | 25 | 92% | 3/6 | maybe |
| USD | unseen | PLS | 1D | Trend Momentum Reclaim | +4.1% | −4.6% | −93% | 17 | 100% | 2/6 | maybe |
| USD | unseen | PLS | 1D | App AI learner (its own 40/60 split) | +0.6% |  | −93% | 3 | LOW SAMPLE | 1/3 | maybe |
| USD | unseen | PLS | 1D | Squeeze Breakout | −3.5% | −4.5% | −93% | 5 | 54% | 1/6 | too-few |
| USD | unseen | PLS | 1D | Stoch RSI Dip Buy | −4.8% | −7.1% | −93% | 14 | 78% | 3/6 | fails |
| USD | unseen | PLS | 1D | Volatility Snapback | −5.5% | −15.5% | −93% | 13 | 50% | 3/6 | fails |
| USD | unseen | PLS | 1D | Liquidity Breakout | −7.5% | −9.7% | −93% | 14 | 61% | 1/6 | fails |
| USD | unseen | PLS | 1D | MACD Momentum Cross | −10.3% | −15.7% | −93% | 18 | 64% | 1/6 | fails |
| USD | unseen | PLS | 1D | Supertrend Flip | −10.9% | −12.6% | −93% | 11 | 34% | 0/6 | fails |
| USD | unseen | PLS | 1D | EMA Pullback Sniper | −18.1% | −20.4% | −93% | 24 | 60% | 1/6 | fails |
| USD | unseen | PLS | 1D | RSI dip-buy | −66.6% | −68.4% | −93% | 4 | 41% | 1/6 | too-few |
| USD | unseen | PLSX | 15m | App AI learner (its own 40/60 split) | −6.0% |  | −82% | 35 | FAILS OOS | 0/4 | fails |
| USD | unseen | PLSX | 15m | Volatility Snapback | −14.1% | −45.5% | −82% | 55 | 94% | 1/6 | fails |
| USD | unseen | PLSX | 15m | Squeeze Breakout | −16.5% | −59.5% | −82% | 80 | 89% | 2/6 | fails |
| USD | unseen | PLSX | 15m | Trend Momentum Reclaim | −18.4% | −47.4% | −82% | 59 | 77% | 2/6 | fails |
| USD | unseen | PLSX | 15m | MACD Momentum Cross | −20.9% | −60.1% | −82% | 65 | 76% | 1/6 | fails |
| USD | unseen | PLSX | 15m | Stoch RSI Dip Buy | −23.6% | −51.0% | −82% | 79 | 58% | 1/6 | fails |
| USD | unseen | PLSX | 15m | EMA Pullback Sniper | −27.4% | −63.6% | −82% | 78 | 64% | 0/6 | fails |
| USD | unseen | PLSX | 15m | Supertrend Flip | −29.4% | −64.6% | −82% | 96 | 83% | 0/6 | fails |
| USD | unseen | PLSX | 15m | Liquidity Breakout | −30.1% | −68.3% | −82% | 80 | 6% | 0/6 | fails |
| USD | unseen | PLSX | 15m | RSI dip-buy | −90.5% | −99.9% | −82% | 355 | 96% | 2/6 | fails |
| USD | unseen | PLSX | 15m | EMA crossover | −99.7% | −100.0% | −82% | 332 | 3% | 1/6 | fails |
| USD | unseen | PLSX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −82% | 1613 | 0% | 0/6 | fails |
| USD | unseen | PLSX | 15m | Supertrend flip | −100.0% | −100.0% | −82% | 2157 | 0% | 0/6 | fails |
| USD | unseen | PLSX | 1h | Supertrend Flip | +3.6% | −37.1% | −82% | 48 | 96% | 4/6 | maybe |
| USD | unseen | PLSX | 1h | App AI learner (its own 40/60 split) | −2.6% |  | −82% | 26 | FAILS OOS | 1/4 | fails |
| USD | unseen | PLSX | 1h | MACD Momentum Cross | −8.9% | −41.3% | −82% | 50 | 82% | 3/6 | fails |
| USD | unseen | PLSX | 1h | Squeeze Breakout | −15.7% | −40.3% | −82% | 53 | 74% | 2/6 | fails |
| USD | unseen | PLSX | 1h | Trend Momentum Reclaim | −19.7% | −37.9% | −82% | 41 | 54% | 0/6 | fails |
| USD | unseen | PLSX | 1h | Volatility Snapback | −21.0% | −38.0% | −82% | 56 | 58% | 1/6 | fails |
| USD | unseen | PLSX | 1h | Liquidity Breakout | −24.7% | −51.1% | −82% | 57 | 35% | 1/6 | fails |
| USD | unseen | PLSX | 1h | Stoch RSI Dip Buy | −27.1% | −52.4% | −82% | 72 | 43% | 0/6 | fails |
| USD | unseen | PLSX | 1h | EMA Pullback Sniper | −40.3% | −60.7% | −82% | 71 | 24% | 0/6 | fails |
| USD | unseen | PLSX | 1h | RSI dip-buy | −40.5% | −64.7% | −82% | 37 | 57% | 2/6 | fails |
| USD | unseen | PLSX | 1h | EMA crossover | −78.5% | −98.4% | −82% | 183 | 61% | 3/6 | fails |
| USD | unseen | PLSX | 1h | Supertrend flip | −99.7% | −100.0% | −82% | 387 | 4% | 1/6 | fails |
| USD | unseen | PLSX | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −82% | 733 | 1% | 1/6 | fails |
| USD | unseen | PLSX | 4h | RSI dip-buy | +126.4% | +40.0% | −83% | 34 | 94% | 5/6 | maybe |
| USD | unseen | PLSX | 4h | MACD Momentum Cross | −1.2% | −14.1% | −83% | 30 | 85% | 3/6 | fails |
| USD | unseen | PLSX | 4h | Volatility Snapback | −4.1% | −8.5% | −83% | 25 | 84% | 2/6 | fails |
| USD | unseen | PLSX | 4h | Liquidity Breakout | −4.9% | −13.2% | −83% | 30 | 85% | 2/6 | fails |
| USD | unseen | PLSX | 4h | App AI learner (its own 40/60 split) | −8.2% |  | −83% | 8 | FAILS OOS | 0/4 | fails |
| USD | unseen | PLSX | 4h | Squeeze Breakout | −18.3% | −32.7% | −83% | 30 | 51% | 1/6 | fails |
| USD | unseen | PLSX | 4h | Stoch RSI Dip Buy | −18.8% | −30.1% | −83% | 39 | 72% | 2/6 | fails |
| USD | unseen | PLSX | 4h | Trend Momentum Reclaim | −19.8% | −32.1% | −83% | 42 | 37% | 0/6 | fails |
| USD | unseen | PLSX | 4h | Supertrend Flip | −21.0% | −32.3% | −83% | 38 | 27% | 0/6 | fails |
| USD | unseen | PLSX | 4h | EMA crossover | −23.5% | −50.0% | −83% | 30 | 73% | 3/6 | fails |
| USD | unseen | PLSX | 4h | EMA Pullback Sniper | −28.4% | −47.3% | −83% | 47 | 40% | 0/6 | fails |
| USD | unseen | PLSX | 4h | Trend Shield (price above its average) | −87.2% | −98.4% | −83% | 146 | 39% | 2/6 | fails |
| USD | unseen | PLSX | 4h | Supertrend flip | −93.0% | −99.2% | −83% | 158 | 24% | 1/6 | fails |
| USD | unseen | PLSX | 1D | Supertrend flip | +172.3% | +123.4% | −82% | 14 | 89% | 3/6 | fails |
| USD | unseen | PLSX | 1D | App AI learner (its own 40/60 split) | +8.8% |  | −82% | 4 | LOW SAMPLE | 2/3 | maybe |
| USD | unseen | PLSX | 1D | Trend Momentum Reclaim | +5.9% | −4.0% | −82% | 16 | 98% | 3/6 | maybe |
| USD | unseen | PLSX | 1D | Supertrend Flip | +0.7% | +3.6% | −82% | 11 | 90% | 2/6 | maybe |
| USD | unseen | PLSX | 1D | Liquidity Breakout | +0.7% | −11.0% | −82% | 23 | 86% | 3/6 | fails |
| USD | unseen | PLSX | 1D | Volatility Snapback | −1.1% | −2.4% | −82% | 7 | 84% | 3/6 | too-few |
| USD | unseen | PLSX | 1D | EMA Pullback Sniper | −1.8% | −4.5% | −82% | 15 | 95% | 3/6 | fails |
| USD | unseen | PLSX | 1D | MACD Momentum Cross | −7.4% | −12.2% | −82% | 14 | 77% | 1/6 | fails |
| USD | unseen | PLSX | 1D | Squeeze Breakout | −9.5% | −10.8% | −82% | 9 | 47% | 0/6 | too-few |
| USD | unseen | PLSX | 1D | Stoch RSI Dip Buy | −13.8% | −18.5% | −82% | 16 | 45% | 1/6 | fails |
| USD | unseen | PLSX | 1D | EMA crossover | −29.4% | −50.4% | −82% | 25 | 65% | 4/6 | fails |
| USD | unseen | PLSX | 1D | Trend Shield (price above its average) | −32.3% | −70.2% | −82% | 58 | 66% | 3/6 | fails |
| USD | unseen | PLSX | 1D | RSI dip-buy | −46.9% | −51.2% | −82% | 6 | 69% | 1/6 | too-few |
| USD | unseen | HEX | 15m | MACD Momentum Cross | −10.5% | −53.2% | −91% | 88 | 100% | 1/6 | fails |
| USD | unseen | HEX | 15m | Supertrend Flip | −12.2% | −41.5% | −91% | 52 | 91% | 0/6 | fails |
| USD | unseen | HEX | 15m | App AI learner (its own 40/60 split) | −13.6% |  | −91% | 35 | FAILS OOS | 0/4 | fails |
| USD | unseen | HEX | 15m | Trend Momentum Reclaim | −14.0% | −55.6% | −91% | 75 | 96% | 2/6 | fails |
| USD | unseen | HEX | 15m | Stoch RSI Dip Buy | −14.4% | −52.4% | −91% | 72 | 94% | 1/6 | fails |
| USD | unseen | HEX | 15m | Liquidity Breakout | −19.0% | −55.6% | −91% | 64 | 81% | 1/6 | fails |
| USD | unseen | HEX | 15m | Squeeze Breakout | −19.2% | −51.5% | −91% | 61 | 68% | 2/6 | fails |
| USD | unseen | HEX | 15m | EMA Pullback Sniper | −24.8% | −54.2% | −91% | 59 | 56% | 1/6 | fails |
| USD | unseen | HEX | 15m | Volatility Snapback | −35.1% | −55.3% | −91% | 64 | 5% | 0/6 | fails |
| USD | unseen | HEX | 15m | RSI dip-buy | −48.7% | −99.6% | −91% | 336 | 100% | 3/6 | fails |
| USD | unseen | HEX | 15m | EMA crossover | −99.8% | −100.0% | −91% | 326 | 1% | 1/6 | fails |
| USD | unseen | HEX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −91% | 1653 | 0% | 0/6 | fails |
| USD | unseen | HEX | 15m | Supertrend flip | −100.0% | −100.0% | −91% | 1915 | 0% | 0/6 | fails |
| USD | unseen | HEX | 1h | Liquidity Breakout | +4.2% | −16.5% | −91% | 47 | 93% | 3/6 | maybe |
| USD | unseen | HEX | 1h | Volatility Snapback | −2.4% | −31.0% | −91% | 53 | 100% | 2/6 | fails |
| USD | unseen | HEX | 1h | Supertrend Flip | −8.7% | −39.4% | −91% | 47 | 86% | 3/6 | fails |
| USD | unseen | HEX | 1h | Squeeze Breakout | −11.1% | −38.2% | −91% | 54 | 94% | 2/6 | fails |
| USD | unseen | HEX | 1h | App AI learner (its own 40/60 split) | −18.4% |  | −91% | 24 | FAILS OOS | 1/4 | fails |
| USD | unseen | HEX | 1h | Trend Momentum Reclaim | −19.1% | −47.2% | −91% | 51 | 80% | 1/6 | fails |
| USD | unseen | HEX | 1h | MACD Momentum Cross | −20.5% | −51.4% | −91% | 50 | 77% | 3/6 | fails |
| USD | unseen | HEX | 1h | EMA Pullback Sniper | −23.3% | −44.4% | −91% | 52 | 40% | 1/6 | fails |
| USD | unseen | HEX | 1h | Stoch RSI Dip Buy | −29.4% | −39.1% | −91% | 38 | 5% | 0/6 | fails |
| USD | unseen | HEX | 1h | RSI dip-buy | −63.4% | −75.7% | −91% | 29 | 33% | 3/6 | fails |
| USD | unseen | HEX | 1h | EMA crossover | −94.0% | −99.7% | −91% | 216 | 44% | 3/6 | fails |
| USD | unseen | HEX | 1h | Trend Shield (price above its average) | −99.8% | −100.0% | −91% | 504 | 11% | 1/6 | fails |
| USD | unseen | HEX | 1h | Supertrend flip | −100.0% | −100.0% | −91% | 389 | 0% | 0/6 | fails |
| USD | unseen | HEX | 4h | RSI dip-buy | +37.5% | +6.6% | −91% | 18 | 84% | 2/6 | fails |
| USD | unseen | HEX | 4h | Liquidity Breakout | +11.3% | −18.1% | −91% | 51 | 98% | 3/6 | maybe |
| USD | unseen | HEX | 4h | Volatility Snapback | −4.7% | −32.9% | −91% | 34 | 98% | 4/6 | fails |
| USD | unseen | HEX | 4h | MACD Momentum Cross | −10.7% | −25.2% | −91% | 31 | 85% | 2/6 | fails |
| USD | unseen | HEX | 4h | Stoch RSI Dip Buy | −14.3% | −23.7% | −91% | 28 | 64% | 1/6 | fails |
| USD | unseen | HEX | 4h | Squeeze Breakout | −14.3% | −20.7% | −91% | 26 | 48% | 2/6 | fails |
| USD | unseen | HEX | 4h | Supertrend Flip | −14.9% | −30.1% | −91% | 25 | 62% | 2/6 | fails |
| USD | unseen | HEX | 4h | App AI learner (its own 40/60 split) | −15.8% |  | −91% | 10 | FAILS OOS | 0/4 | fails |
| USD | unseen | HEX | 4h | Trend Momentum Reclaim | −19.1% | −24.2% | −91% | 24 | 19% | 1/6 | fails |
| USD | unseen | HEX | 4h | EMA Pullback Sniper | −28.4% | −34.1% | −91% | 30 | 14% | 1/6 | fails |
| USD | unseen | HEX | 4h | EMA crossover | −37.5% | −74.7% | −91% | 64 | 70% | 2/6 | fails |
| USD | unseen | HEX | 4h | Supertrend flip | −71.6% | −87.8% | −91% | 60 | 53% | 1/6 | fails |
| USD | unseen | HEX | 4h | Trend Shield (price above its average) | −93.2% | −99.4% | −91% | 167 | 30% | 2/6 | fails |
| USD | unseen | HEX | 1D | Liquidity Breakout | −0.9% | −5.3% | −90% | 12 | 85% | 3/6 | fails |
| USD | unseen | HEX | 1D | App AI learner (its own 40/60 split) | −2.5% |  | −90% | 6 | LOW SAMPLE | 1/3 | fails |
| USD | unseen | HEX | 1D | MACD Momentum Cross | −3.5% | −8.0% | −90% | 10 | 90% | 2/6 | fails |
| USD | unseen | HEX | 1D | Supertrend Flip | −4.4% | −6.0% | −90% | 10 | 70% | 2/6 | fails |
| USD | unseen | HEX | 1D | Squeeze Breakout | −12.5% | −14.2% | −90% | 11 | 19% | 1/6 | fails |
| USD | unseen | HEX | 1D | Volatility Snapback | −14.1% | −15.2% | −90% | 8 | 1% | 0/6 | too-few |
| USD | unseen | HEX | 1D | Stoch RSI Dip Buy | −18.8% | −25.2% | −90% | 20 | 24% | 1/6 | fails |
| USD | unseen | HEX | 1D | EMA crossover | −20.8% | −44.4% | −90% | 25 | 69% | 2/6 | fails |
| USD | unseen | HEX | 1D | EMA Pullback Sniper | −20.9% | −23.9% | −90% | 22 | 16% | 0/6 | fails |
| USD | unseen | HEX | 1D | Trend Momentum Reclaim | −21.8% | −23.6% | −90% | 14 | 11% | 0/6 | fails |
| USD | unseen | HEX | 1D | Supertrend flip | −25.2% | −45.9% | −90% | 23 | 66% | 2/6 | fails |
| USD | unseen | HEX | 1D | RSI dip-buy | −46.3% | −52.7% | −90% | 9 | 53% | 2/6 | too-few |
| USD | unseen | HEX | 1D | Trend Shield (price above its average) | −77.9% | −90.8% | −90% | 62 | 39% | 2/6 | fails |
| USD | unseen | INC | 15m | Stoch RSI Dip Buy | −8.9% | −49.1% | −71% | 68 | 92% | 2/6 | fails |
| USD | unseen | INC | 15m | App AI learner (its own 40/60 split) | −13.4% |  | −71% | 22 | FAILS OOS | 1/4 | fails |
| USD | unseen | INC | 15m | Trend Momentum Reclaim | −14.7% | −55.1% | −71% | 87 | 98% | 2/6 | fails |
| USD | unseen | INC | 15m | Squeeze Breakout | −17.4% | −47.7% | −71% | 65 | 90% | 1/6 | fails |
| USD | unseen | INC | 15m | Volatility Snapback | −20.6% | −43.1% | −71% | 45 | 31% | 0/6 | fails |
| USD | unseen | INC | 15m | MACD Momentum Cross | −24.5% | −61.5% | −71% | 81 | 53% | 1/6 | fails |
| USD | unseen | INC | 15m | Supertrend Flip | −26.1% | −59.9% | −71% | 85 | 82% | 1/6 | fails |
| USD | unseen | INC | 15m | Liquidity Breakout | −26.1% | −59.4% | −71% | 78 | 62% | 1/6 | fails |
| USD | unseen | INC | 15m | EMA Pullback Sniper | −37.3% | −76.5% | −71% | 100 | 4% | 0/6 | fails |
| USD | unseen | INC | 15m | RSI dip-buy | −81.5% | −99.9% | −71% | 381 | 99% | 2/6 | fails |
| USD | unseen | INC | 15m | EMA crossover | −100.0% | −100.0% | −71% | 329 | 0% | 1/6 | fails |
| USD | unseen | INC | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −71% | 1466 | 0% | 1/6 | fails |
| USD | unseen | INC | 15m | Supertrend flip | −100.0% | −100.0% | −71% | 2264 | 0% | 0/6 | fails |
| USD | unseen | INC | 1h | App AI learner (its own 40/60 split) | +5.2% |  | −70% | 21 | MARGINAL | 2/4 | maybe |
| USD | unseen | INC | 1h | Volatility Snapback | +1.7% | −26.5% | −70% | 49 | 94% | 3/6 | maybe |
| USD | unseen | INC | 1h | RSI dip-buy | −0.4% | −43.4% | −70% | 40 | 75% | 2/6 | fails |
| USD | unseen | INC | 1h | Stoch RSI Dip Buy | −0.4% | −30.5% | −70% | 44 | 91% | 2/6 | fails |
| USD | unseen | INC | 1h | EMA Pullback Sniper | −15.5% | −40.0% | −70% | 51 | 75% | 1/6 | fails |
| USD | unseen | INC | 1h | Trend Momentum Reclaim | −21.1% | −48.7% | −70% | 74 | 79% | 1/6 | fails |
| USD | unseen | INC | 1h | Squeeze Breakout | −25.3% | −45.6% | −70% | 58 | 67% | 0/6 | fails |
| USD | unseen | INC | 1h | MACD Momentum Cross | −26.2% | −58.9% | −70% | 63 | 69% | 1/6 | fails |
| USD | unseen | INC | 1h | Supertrend Flip | −39.4% | −61.4% | −70% | 85 | 31% | 0/6 | fails |
| USD | unseen | INC | 1h | Liquidity Breakout | −59.5% | −79.1% | −70% | 111 | 4% | 0/6 | fails |
| USD | unseen | INC | 1h | EMA crossover | −98.0% | −99.8% | −70% | 170 | 2% | 1/6 | fails |
| USD | unseen | INC | 1h | Supertrend flip | −100.0% | −100.0% | −70% | 474 | 0% | 1/6 | fails |
| USD | unseen | INC | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −70% | 530 | 0% | 1/6 | fails |
| USD | unseen | INC | 4h | RSI dip-buy | +28.3% | +21.2% | −72% | 4 | 74% | 2/6 | too-few |
| USD | unseen | INC | 4h | Volatility Snapback | +1.2% | −7.1% | −72% | 10 | 92% | 3/6 | maybe |
| USD | unseen | INC | 4h | Squeeze Breakout | −2.7% | −15.0% | −72% | 25 | 94% | 2/6 | fails |
| USD | unseen | INC | 4h | App AI learner (its own 40/60 split) | −5.9% |  | −72% | 16 | FAILS OOS | 1/4 | fails |
| USD | unseen | INC | 4h | Supertrend Flip | −6.4% | −12.4% | −72% | 25 | 76% | 1/6 | fails |
| USD | unseen | INC | 4h | Stoch RSI Dip Buy | −7.8% | −19.3% | −72% | 33 | 72% | 2/6 | fails |
| USD | unseen | INC | 4h | Trend Momentum Reclaim | −17.5% | −33.7% | −72% | 52 | 96% | 1/6 | fails |
| USD | unseen | INC | 4h | MACD Momentum Cross | −23.7% | −32.0% | −72% | 29 | 25% | 0/6 | fails |
| USD | unseen | INC | 4h | Liquidity Breakout | −25.0% | −31.2% | −72% | 48 | 23% | 0/6 | fails |
| USD | unseen | INC | 4h | EMA Pullback Sniper | −28.6% | −39.9% | −72% | 51 | 51% | 1/6 | fails |
| USD | unseen | INC | 4h | EMA crossover | −75.1% | −93.8% | −72% | 98 | 45% | 2/6 | fails |
| USD | unseen | INC | 4h | Supertrend flip | −97.7% | −99.6% | −72% | 131 | 3% | 2/6 | fails |
| USD | unseen | INC | 4h | Trend Shield (price above its average) | −98.0% | −99.9% | −72% | 194 | 4% | 2/6 | fails |
| USD | unseen | INC | 1D | Supertrend flip | +103.2% | +55.3% | −66% | 19 | 87% | 3/6 | fails |
| USD | unseen | INC | 1D | Trend Momentum Reclaim | +5.0% | +0.9% | −66% | 13 | 97% | 2/6 | maybe |
| USD | unseen | INC | 1D | EMA Pullback Sniper | +0.7% | −18.0% | −66% | 21 | 99% | 2/6 | maybe |
| USD | unseen | INC | 1D | EMA crossover | −3.4% | −28.2% | −66% | 21 | 70% | 3/6 | fails |
| USD | unseen | INC | 1D | MACD Momentum Cross | −4.1% | −15.1% | −66% | 12 | 87% | 2/6 | fails |
| USD | unseen | INC | 1D | Volatility Snapback | −4.8% | −5.6% | −66% | 12 | 65% | 2/6 | fails |
| USD | unseen | INC | 1D | App AI learner (its own 40/60 split) | −5.0% |  | −66% | 10 | FAILS OOS | 1/3 | fails |
| USD | unseen | INC | 1D | Stoch RSI Dip Buy | −5.1% | −6.6% | −66% | 9 | 70% | 2/6 | too-few |
| USD | unseen | INC | 1D | Squeeze Breakout | −9.6% | −10.7% | −66% | 7 | 11% | 2/6 | too-few |
| USD | unseen | INC | 1D | Supertrend Flip | −11.1% | −12.9% | −66% | 11 | 48% | 1/6 | fails |
| USD | unseen | INC | 1D | Liquidity Breakout | −11.3% | −16.7% | −66% | 17 | 54% | 1/6 | fails |
| USD | unseen | INC | 1D | RSI dip-buy | −33.8% | −36.6% | −66% | 3 | 56% | 1/6 | too-few |
| USD | unseen | INC | 1D | Trend Shield (price above its average) | −77.2% | −90.8% | −66% | 64 | 28% | 2/6 | fails |
| USD | unseen | eHEX | 15m | Volatility Snapback | −10.5% | −40.4% | −93% | 57 | 86% | 2/6 | fails |
| USD | unseen | eHEX | 15m | RSI dip-buy | −20.2% | −97.2% | −93% | 237 | 100% | 3/6 | fails |
| USD | unseen | eHEX | 15m | App AI learner (its own 40/60 split) | −21.2% |  | −93% | 36 | FAILS OOS | 0/4 | fails |
| USD | unseen | eHEX | 15m | Trend Momentum Reclaim | −24.9% | −50.9% | −93% | 64 | 50% | 1/6 | fails |
| USD | unseen | eHEX | 15m | Stoch RSI Dip Buy | −26.0% | −45.5% | −93% | 47 | 27% | 2/6 | fails |
| USD | unseen | eHEX | 15m | Supertrend Flip | −29.4% | −51.2% | −93% | 51 | 15% | 0/6 | fails |
| USD | unseen | eHEX | 15m | Liquidity Breakout | −33.9% | −62.7% | −93% | 84 | 69% | 0/6 | fails |
| USD | unseen | eHEX | 15m | EMA Pullback Sniper | −34.3% | −62.7% | −93% | 80 | 67% | 0/6 | fails |
| USD | unseen | eHEX | 15m | Squeeze Breakout | −44.2% | −67.1% | −93% | 84 | 49% | 0/6 | fails |
| USD | unseen | eHEX | 15m | MACD Momentum Cross | −45.0% | −67.5% | −93% | 87 | 29% | 0/6 | fails |
| USD | unseen | eHEX | 15m | EMA crossover | −99.9% | −100.0% | −93% | 319 | 0% | 1/6 | fails |
| USD | unseen | eHEX | 15m | Supertrend flip | −100.0% | −100.0% | −93% | 1559 | 0% | 0/6 | fails |
| USD | unseen | eHEX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −93% | 1849 | 0% | 0/6 | fails |
| USD | unseen | eHEX | 1h | App AI learner (its own 40/60 split) | −7.1% |  | −93% | 33 | FAILS OOS | 1/4 | fails |
| USD | unseen | eHEX | 1h | RSI dip-buy | −17.2% | −64.5% | −93% | 60 | 78% | 2/6 | fails |
| USD | unseen | eHEX | 1h | Squeeze Breakout | −20.6% | −43.9% | −93% | 56 | 82% | 3/6 | fails |
| USD | unseen | eHEX | 1h | Trend Momentum Reclaim | −23.6% | −50.4% | −93% | 53 | 65% | 2/6 | fails |
| USD | unseen | eHEX | 1h | Liquidity Breakout | −28.9% | −65.2% | −93% | 67 | 51% | 1/6 | fails |
| USD | unseen | eHEX | 1h | Stoch RSI Dip Buy | −30.8% | −52.4% | −93% | 68 | 68% | 0/6 | fails |
| USD | unseen | eHEX | 1h | EMA Pullback Sniper | −34.2% | −65.8% | −93% | 72 | 55% | 0/6 | fails |
| USD | unseen | eHEX | 1h | Volatility Snapback | −40.3% | −58.4% | −93% | 49 | 26% | 0/6 | fails |
| USD | unseen | eHEX | 1h | Supertrend Flip | −51.4% | −64.1% | −93% | 45 | 2% | 0/6 | fails |
| USD | unseen | eHEX | 1h | MACD Momentum Cross | −53.4% | −72.4% | −93% | 83 | 37% | 1/6 | fails |
| USD | unseen | eHEX | 1h | EMA crossover | −71.7% | −90.2% | −93% | 75 | 51% | 2/6 | fails |
| USD | unseen | eHEX | 1h | Supertrend flip | −99.7% | −100.0% | −93% | 240 | 2% | 1/6 | fails |
| USD | unseen | eHEX | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −93% | 495 | 1% | 1/6 | fails |
| USD | unseen | eHEX | 4h | App AI learner (its own 40/60 split) | +5.1% |  | −92% | 13 | MARGINAL | 2/4 | maybe |
| USD | unseen | eHEX | 4h | EMA Pullback Sniper | −5.5% | −18.6% | −92% | 28 | 77% | 1/6 | fails |
| USD | unseen | eHEX | 4h | RSI dip-buy | −7.1% | −31.9% | −92% | 22 | 65% | 4/6 | fails |
| USD | unseen | eHEX | 4h | Volatility Snapback | −14.9% | −19.7% | −92% | 22 | 56% | 2/6 | fails |
| USD | unseen | eHEX | 4h | Stoch RSI Dip Buy | −19.6% | −21.3% | −92% | 22 | 37% | 1/6 | fails |
| USD | unseen | eHEX | 4h | Liquidity Breakout | −21.9% | −42.0% | −92% | 48 | 60% | 1/6 | fails |
| USD | unseen | eHEX | 4h | MACD Momentum Cross | −24.7% | −31.7% | −92% | 37 | 78% | 2/6 | fails |
| USD | unseen | eHEX | 4h | Trend Momentum Reclaim | −24.7% | −44.4% | −92% | 32 | 33% | 0/6 | fails |
| USD | unseen | eHEX | 4h | Squeeze Breakout | −25.8% | −34.2% | −92% | 28 | 22% | 0/6 | fails |
| USD | unseen | eHEX | 4h | Supertrend Flip | −29.3% | −35.8% | −92% | 23 | 16% | 0/6 | fails |
| USD | unseen | eHEX | 4h | EMA crossover | −69.7% | −91.4% | −92% | 89 | 58% | 2/6 | fails |
| USD | unseen | eHEX | 4h | Supertrend flip | −92.8% | −97.0% | −92% | 61 | 15% | 1/6 | fails |
| USD | unseen | eHEX | 4h | Trend Shield (price above its average) | −95.6% | −99.4% | −92% | 135 | 15% | 2/6 | fails |
| USD | unseen | eHEX | 1D | Volatility Snapback | +3.0% | −2.8% | −92% | 10 | 96% | 3/6 | maybe |
| USD | unseen | eHEX | 1D | Squeeze Breakout | −1.6% | −2.9% | −92% | 8 | 82% | 3/6 | too-few |
| USD | unseen | eHEX | 1D | App AI learner (its own 40/60 split) | −5.9% |  | −92% | 6 | LOW SAMPLE | 0/3 | fails |
| USD | unseen | eHEX | 1D | Liquidity Breakout | −9.9% | −18.6% | −92% | 17 | 58% | 2/6 | fails |
| USD | unseen | eHEX | 1D | Supertrend Flip | −10.2% | −16.8% | −92% | 9 | 35% | 1/6 | too-few |
| USD | unseen | eHEX | 1D | MACD Momentum Cross | −11.2% | −16.9% | −92% | 18 | 54% | 1/6 | fails |
| USD | unseen | eHEX | 1D | EMA Pullback Sniper | −11.7% | −17.7% | −92% | 22 | 59% | 1/6 | fails |
| USD | unseen | eHEX | 1D | Trend Momentum Reclaim | −16.2% | −17.0% | −92% | 14 | 33% | 1/6 | fails |
| USD | unseen | eHEX | 1D | Stoch RSI Dip Buy | −21.2% | −22.7% | −92% | 12 | 5% | 0/6 | fails |
| USD | unseen | eHEX | 1D | Supertrend flip | −59.3% | −65.1% | −92% | 11 | 47% | 2/6 | fails |
| USD | unseen | eHEX | 1D | RSI dip-buy | −69.0% | −69.4% | −92% | 1 | 0% | 0/6 | too-few |
| USD | unseen | eHEX | 1D | EMA crossover | −92.6% | −94.9% | −92% | 26 | 9% | 2/6 | fails |
| USD | unseen | eHEX | 1D | Trend Shield (price above its average) | −97.8% | −99.1% | −92% | 67 | 3% | 2/6 | fails |
| USD | unseen | PRVX | 15m | EMA crossover | +48.1% | −24.8% | −61% | 48 | 99% | 3/6 | maybe |
| USD | unseen | PRVX | 15m | Liquidity Breakout | −13.1% | −32.2% | −61% | 27 | 27% | 0/6 | fails |
| USD | unseen | PRVX | 15m | MACD Momentum Cross | −14.4% | −27.8% | −61% | 23 | 2% | 0/6 | fails |
| USD | unseen | PRVX | 15m | Trend Momentum Reclaim | −18.8% | −55.6% | −61% | 51 | 56% | 1/6 | fails |
| USD | unseen | PRVX | 15m | Squeeze Breakout | −19.1% | −44.9% | −61% | 47 | 75% | 0/6 | fails |
| USD | unseen | PRVX | 15m | Volatility Snapback | −21.4% | −47.1% | −61% | 57 | 94% | 0/6 | fails |
| USD | unseen | PRVX | 15m | EMA Pullback Sniper | −23.6% | −65.7% | −61% | 64 | 15% | 0/6 | fails |
| USD | unseen | PRVX | 15m | Supertrend Flip | −23.8% | −45.6% | −61% | 48 | 9% | 0/6 | fails |
| USD | unseen | PRVX | 15m | App AI learner (its own 40/60 split) | −23.8% |  | −61% | 56 | FAILS OOS | 0/4 | fails |
| USD | unseen | PRVX | 15m | Stoch RSI Dip Buy | −27.0% | −62.3% | −61% | 62 | 26% | 0/6 | fails |
| USD | unseen | PRVX | 15m | Trend Shield (price above its average) | −39.7% | −94.7% | −61% | 172 | 100% | 3/6 | fails |
| USD | unseen | PRVX | 15m | RSI dip-buy | −90.6% | −98.5% | −61% | 131 | 4% | 0/6 | fails |
| USD | unseen | PRVX | 15m | Supertrend flip | −96.1% | −100.0% | −61% | 423 | 56% | 1/6 | fails |
| USD | unseen | PRVX | 1h | Supertrend flip | +3.9% | −64.5% | −61% | 76 | 98% | 3/6 | maybe |
| USD | unseen | PRVX | 1h | EMA Pullback Sniper | +0.0% | −22.5% | −61% | 22 | 80% | 2/6 | fails |
| USD | unseen | PRVX | 1h | Squeeze Breakout | −1.7% | −14.4% | −61% | 17 | 74% | 3/6 | fails |
| USD | unseen | PRVX | 1h | MACD Momentum Cross | −3.1% | −16.2% | −61% | 23 | 83% | 3/6 | fails |
| USD | unseen | PRVX | 1h | Trend Momentum Reclaim | −3.6% | −24.7% | −61% | 31 | 54% | 1/6 | fails |
| USD | unseen | PRVX | 1h | App AI learner (its own 40/60 split) | −4.6% |  | −61% | 20 | FAILS OOS | 1/4 | fails |
| USD | unseen | PRVX | 1h | Stoch RSI Dip Buy | −5.4% | −19.9% | −61% | 28 | 35% | 2/6 | fails |
| USD | unseen | PRVX | 1h | Liquidity Breakout | −5.6% | −26.5% | −61% | 32 | 85% | 3/6 | fails |
| USD | unseen | PRVX | 1h | EMA crossover | −6.6% | −65.3% | −61% | 70 | 98% | 3/6 | fails |
| USD | unseen | PRVX | 1h | Supertrend Flip | −11.2% | −22.4% | −61% | 20 | 42% | 1/6 | fails |
| USD | unseen | PRVX | 1h | Volatility Snapback | −19.5% | −28.1% | −61% | 22 | 59% | 1/6 | fails |
| USD | unseen | PRVX | 1h | Trend Shield (price above its average) | −50.9% | −88.1% | −61% | 100 | 77% | 3/6 | fails |
| USD | unseen | PRVX | 1h | RSI dip-buy | −74.9% | −81.3% | −61% | 21 | 7% | 2/6 | fails |
| USD | unseen | PRVX | 4h | Supertrend flip | +73.0% | +26.8% | −59% | 22 | 100% | 4/6 | maybe |
| USD | unseen | PRVX | 4h | Trend Shield (price above its average) | +40.0% | −13.4% | −59% | 34 | 98% | 3/6 | maybe |
| USD | unseen | PRVX | 4h | EMA crossover | +36.4% | −1.5% | −59% | 23 | 98% | 3/6 | maybe |
| USD | unseen | PRVX | 4h | EMA Pullback Sniper | +4.7% | −0.5% | −59% | 19 | 68% | 2/6 | fails |
| USD | unseen | PRVX | 4h | Supertrend Flip | +3.4% | −7.4% | −59% | 15 | 95% | 4/6 | maybe |
| USD | unseen | PRVX | 4h | Liquidity Breakout | +0.1% | −2.2% | −59% | 19 | 60% | 3/6 | fails |
| USD | unseen | PRVX | 4h | App AI learner (its own 40/60 split) | −2.7% |  | −59% | 14 | FAILS OOS | 1/3 | fails |
| USD | unseen | PRVX | 4h | Trend Momentum Reclaim | −3.7% | −11.2% | −59% | 10 | 93% | 0/6 | fails |
| USD | unseen | PRVX | 4h | Squeeze Breakout | −4.4% | −7.7% | −59% | 9 | 57% | 0/6 | too-few |
| USD | unseen | PRVX | 4h | Stoch RSI Dip Buy | −6.2% | −14.0% | −59% | 12 | 37% | 1/6 | fails |
| USD | unseen | PRVX | 4h | MACD Momentum Cross | −11.0% | −18.0% | −59% | 14 | 34% | 1/6 | fails |
| USD | unseen | PRVX | 4h | Volatility Snapback | −23.5% | −31.4% | −59% | 19 | 6% | 0/6 | fails |
| USD | unseen | PRVX | 4h | RSI dip-buy | −47.1% | −50.7% | −59% | 5 | 45% | 1/6 | too-few |
| PLS | full | PLSX | 15m | Volatility Snapback | −95.1% | −100.0% | +149% | 604 | 99% | 0/4 | fails |
| PLS | full | PLSX | 15m | Squeeze Breakout | −99.2% | −100.0% | +149% | 863 | 28% | 0/4 | fails |
| PLS | full | PLSX | 15m | RSI dip-buy | −99.9% | −100.0% | +149% | 727 | 0% | 0/4 | fails |
| PLS | full | PLSX | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | +149% | 1440 | 39% | 0/4 | fails |
| PLS | full | PLSX | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | +149% | 1873 | 48% | 0/4 | fails |
| PLS | full | PLSX | 15m | MACD Momentum Cross | −100.0% | −100.0% | +149% | 1890 | 14% | 0/4 | fails |
| PLS | full | PLSX | 15m | Liquidity Breakout | −100.0% | −100.0% | +149% | 1925 | 24% | 0/4 | fails |
| PLS | full | PLSX | 15m | Supertrend Flip | −100.0% | −100.0% | +149% | 2728 | 25% | 0/4 | fails |
| PLS | full | PLSX | 15m | EMA Pullback Sniper | −100.0% | −100.0% | +149% | 3277 | 2% | 0/4 | fails |
| PLS | full | PLSX | 15m | EMA crossover | −100.0% | −100.0% | +149% | 2784 | 0% | 0/4 | fails |
| PLS | full | PLSX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | +149% | 3756 | 0% | 0/4 | fails |
| PLS | full | PLSX | 15m | Supertrend flip | −100.0% | −100.0% | +149% | 3482 | 0% | 0/4 | fails |
| PLS | full | PLSX | 1h | RSI dip-buy | −12.0% | −86.4% | +154% | 132 | 86% | 2/4 | fails |
| PLS | full | PLSX | 1h | Volatility Snapback | −36.4% | −61.8% | +154% | 76 | 44% | 0/4 | fails |
| PLS | full | PLSX | 1h | Squeeze Breakout | −80.5% | −97.1% | +154% | 262 | 22% | 0/4 | fails |
| PLS | full | PLSX | 1h | Stoch RSI Dip Buy | −90.7% | −99.8% | +154% | 429 | 92% | 0/4 | fails |
| PLS | full | PLSX | 1h | Liquidity Breakout | −97.1% | −100.0% | +154% | 512 | 3% | 0/4 | fails |
| PLS | full | PLSX | 1h | Supertrend Flip | −98.0% | −100.0% | +154% | 616 | 43% | 0/4 | fails |
| PLS | full | PLSX | 1h | Trend Momentum Reclaim | −98.3% | −100.0% | +154% | 694 | 87% | 0/4 | fails |
| PLS | full | PLSX | 1h | MACD Momentum Cross | −98.6% | −100.0% | +154% | 661 | 10% | 0/4 | fails |
| PLS | full | PLSX | 1h | EMA Pullback Sniper | −99.9% | −100.0% | +154% | 1167 | 8% | 0/4 | fails |
| PLS | full | PLSX | 1h | Supertrend flip | −100.0% | −100.0% | +154% | 660 | 0% | 0/4 | fails |
| PLS | full | PLSX | 1h | EMA crossover | −100.0% | −100.0% | +154% | 724 | 0% | 0/4 | fails |
| PLS | full | PLSX | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | +154% | 1167 | 0% | 0/4 | fails |
| PLS | full | PLSX | 4h | RSI dip-buy | +105.7% | +34.6% | +144% | 30 | 97% | 4/4 | maybe |
| PLS | full | PLSX | 4h | Volatility Snapback | −2.4% | −11.3% | +144% | 13 | 95% | 1/4 | fails |
| PLS | full | PLSX | 4h | Squeeze Breakout | −31.9% | −55.1% | +144% | 59 | 74% | 0/4 | fails |
| PLS | full | PLSX | 4h | Liquidity Breakout | −61.4% | −81.7% | +144% | 111 | 33% | 0/4 | fails |
| PLS | full | PLSX | 4h | Stoch RSI Dip Buy | −63.6% | −84.7% | +144% | 115 | 8% | 0/4 | fails |
| PLS | full | PLSX | 4h | Supertrend Flip | −68.2% | −85.4% | +144% | 118 | 11% | 0/4 | fails |
| PLS | full | PLSX | 4h | MACD Momentum Cross | −74.8% | −91.4% | +144% | 155 | 12% | 0/4 | fails |
| PLS | full | PLSX | 4h | Trend Momentum Reclaim | −82.4% | −96.1% | +144% | 181 | 5% | 0/4 | fails |
| PLS | full | PLSX | 4h | Supertrend flip | −86.7% | −97.6% | +144% | 122 | 0% | 0/4 | fails |
| PLS | full | PLSX | 4h | EMA Pullback Sniper | −90.9% | −99.3% | +144% | 278 | 9% | 0/4 | fails |
| PLS | full | PLSX | 4h | EMA crossover | −93.5% | −99.5% | +144% | 189 | 0% | 0/4 | fails |
| PLS | full | PLSX | 4h | Trend Shield (price above its average) | −99.6% | −100.0% | +144% | 341 | 0% | 0/4 | fails |
| PLS | full | PLSX | 1D | Supertrend flip | +32.4% | +10.2% | +72% | 13 | 62% | 2/4 | fails |
| PLS | full | PLSX | 1D | RSI dip-buy | +20.4% | +12.2% | +72% | 5 | 40% | 2/4 | too-few |
| PLS | full | PLSX | 1D | Supertrend Flip | +13.9% | +1.9% | +72% | 12 | 100% | 3/4 | maybe |
| PLS | full | PLSX | 1D | EMA crossover | +5.5% | −30.0% | +72% | 29 | 51% | 1/4 | fails |
| PLS | full | PLSX | 1D | Liquidity Breakout | −0.2% | −12.6% | +72% | 18 | 95% | 2/4 | fails |
| PLS | full | PLSX | 1D | Volatility Snapback | −3.6% | −4.1% | +72% | 3 | 38% | 0/4 | too-few |
| PLS | full | PLSX | 1D | Stoch RSI Dip Buy | −8.2% | −15.5% | +72% | 19 | 87% | 1/4 | fails |
| PLS | full | PLSX | 1D | Squeeze Breakout | −11.2% | −12.5% | +72% | 9 | 19% | 0/4 | too-few |
| PLS | full | PLSX | 1D | EMA Pullback Sniper | −17.2% | −32.2% | +72% | 41 | 89% | 0/4 | fails |
| PLS | full | PLSX | 1D | MACD Momentum Cross | −17.5% | −24.6% | +72% | 22 | 49% | 0/4 | fails |
| PLS | full | PLSX | 1D | Trend Momentum Reclaim | −18.6% | −25.9% | +72% | 32 | 72% | 0/4 | fails |
| PLS | full | PLSX | 1D | Trend Shield (price above its average) | −42.0% | −70.6% | +72% | 48 | 9% | 2/4 | fails |
| PLS | full | HEX | 15m | Volatility Snapback | −95.1% | −99.9% | +118% | 557 | 93% | 0/4 | fails |
| PLS | full | HEX | 15m | RSI dip-buy | −98.8% | −100.0% | +118% | 632 | 26% | 0/4 | fails |
| PLS | full | HEX | 15m | Squeeze Breakout | −99.6% | −100.0% | +118% | 920 | 14% | 0/4 | fails |
| PLS | full | HEX | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | +118% | 1589 | 36% | 0/4 | fails |
| PLS | full | HEX | 15m | Liquidity Breakout | −100.0% | −100.0% | +118% | 1802 | 72% | 0/4 | fails |
| PLS | full | HEX | 15m | MACD Momentum Cross | −100.0% | −100.0% | +118% | 2233 | 0% | 0/4 | fails |
| PLS | full | HEX | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | +118% | 2413 | 1% | 0/4 | fails |
| PLS | full | HEX | 15m | Supertrend Flip | −100.0% | −100.0% | +118% | 2658 | 10% | 0/4 | fails |
| PLS | full | HEX | 15m | EMA Pullback Sniper | −100.0% | −100.0% | +118% | 4125 | 0% | 0/4 | fails |
| PLS | full | HEX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | +118% | 4373 | 0% | 0/4 | fails |
| PLS | full | HEX | 15m | EMA crossover | −100.0% | −100.0% | +118% | 2958 | 0% | 0/4 | fails |
| PLS | full | HEX | 15m | Supertrend flip | −100.0% | −100.0% | +118% | 3081 | 0% | 0/4 | fails |
| PLS | full | HEX | 1h | RSI dip-buy | +46.5% | −76.7% | +118% | 130 | 94% | 2/4 | maybe |
| PLS | full | HEX | 1h | Volatility Snapback | −41.7% | −67.5% | +118% | 91 | 88% | 0/4 | fails |
| PLS | full | HEX | 1h | Squeeze Breakout | −86.4% | −96.7% | +118% | 244 | 2% | 0/4 | fails |
| PLS | full | HEX | 1h | Stoch RSI Dip Buy | −92.8% | −99.8% | +118% | 407 | 90% | 0/4 | fails |
| PLS | full | HEX | 1h | Liquidity Breakout | −95.2% | −99.8% | +118% | 432 | 84% | 0/4 | fails |
| PLS | full | HEX | 1h | Supertrend Flip | −98.6% | −100.0% | +118% | 545 | 45% | 0/4 | fails |
| PLS | full | HEX | 1h | Trend Momentum Reclaim | −99.5% | −100.0% | +118% | 677 | 22% | 0/4 | fails |
| PLS | full | HEX | 1h | MACD Momentum Cross | −99.5% | −100.0% | +118% | 641 | 0% | 0/4 | fails |
| PLS | full | HEX | 1h | EMA Pullback Sniper | −100.0% | −100.0% | +118% | 1093 | 11% | 0/4 | fails |
| PLS | full | HEX | 1h | Supertrend flip | −100.0% | −100.0% | +118% | 571 | 0% | 0/4 | fails |
| PLS | full | HEX | 1h | EMA crossover | −100.0% | −100.0% | +118% | 751 | 0% | 0/4 | fails |
| PLS | full | HEX | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | +118% | 1227 | 0% | 0/4 | fails |
| PLS | full | HEX | 4h | RSI dip-buy | +25.5% | −11.9% | +118% | 25 | 64% | 3/4 | fails |
| PLS | full | HEX | 4h | Volatility Snapback | −13.9% | −16.9% | +118% | 12 | 30% | 0/4 | fails |
| PLS | full | HEX | 4h | Squeeze Breakout | −36.5% | −48.1% | +118% | 55 | 60% | 0/4 | fails |
| PLS | full | HEX | 4h | Supertrend Flip | −49.3% | −75.1% | +118% | 101 | 87% | 0/4 | fails |
| PLS | full | HEX | 4h | Liquidity Breakout | −57.5% | −74.5% | +118% | 95 | 46% | 0/4 | fails |
| PLS | full | HEX | 4h | Stoch RSI Dip Buy | −59.6% | −76.5% | +118% | 102 | 39% | 0/4 | fails |
| PLS | full | HEX | 4h | MACD Momentum Cross | −73.1% | −90.0% | +118% | 159 | 77% | 0/4 | fails |
| PLS | full | HEX | 4h | Trend Momentum Reclaim | −81.6% | −93.8% | +118% | 155 | 7% | 0/4 | fails |
| PLS | full | HEX | 4h | Supertrend flip | −86.7% | −96.9% | +118% | 104 | 0% | 0/4 | fails |
| PLS | full | HEX | 4h | EMA Pullback Sniper | −87.2% | −97.2% | +118% | 230 | 51% | 0/4 | fails |
| PLS | full | HEX | 4h | EMA crossover | −95.3% | −99.7% | +118% | 193 | 0% | 0/4 | fails |
| PLS | full | HEX | 4h | Trend Shield (price above its average) | −99.2% | −100.0% | +118% | 297 | 0% | 0/4 | fails |
| PLS | full | HEX | 1D | RSI dip-buy | +61.4% | +46.2% | +73% | 7 | 80% | 2/4 | too-few |
| PLS | full | HEX | 1D | Supertrend Flip | +3.8% | +0.6% | +73% | 15 | 98% | 3/4 | maybe |
| PLS | full | HEX | 1D | Liquidity Breakout | +1.3% | −7.7% | +73% | 21 | 98% | 3/4 | maybe |
| PLS | full | HEX | 1D | Volatility Snapback | −3.6% | −4.1% | +73% | 3 | 40% | 0/4 | too-few |
| PLS | full | HEX | 1D | Squeeze Breakout | −5.3% | −9.7% | +73% | 9 | 54% | 1/4 | too-few |
| PLS | full | HEX | 1D | Trend Shield (price above its average) | −12.4% | −53.6% | +73% | 45 | 59% | 2/4 | fails |
| PLS | full | HEX | 1D | Trend Momentum Reclaim | −16.9% | −22.7% | +73% | 25 | 57% | 2/4 | fails |
| PLS | full | HEX | 1D | MACD Momentum Cross | −17.4% | −28.3% | +73% | 19 | 31% | 1/4 | fails |
| PLS | full | HEX | 1D | Stoch RSI Dip Buy | −20.2% | −29.0% | +73% | 23 | 39% | 0/4 | fails |
| PLS | full | HEX | 1D | EMA Pullback Sniper | −22.0% | −34.6% | +73% | 40 | 83% | 1/4 | fails |
| PLS | full | HEX | 1D | Supertrend flip | −22.9% | −38.5% | +73% | 16 | 36% | 2/4 | fails |
| PLS | full | HEX | 1D | EMA crossover | −25.9% | −52.2% | +73% | 31 | 43% | 2/4 | fails |
| PLS | full | INC | 15m | Volatility Snapback | −97.0% | −100.0% | −47% | 663 | 93% | 0/4 | fails |
| PLS | full | INC | 15m | Squeeze Breakout | −98.8% | −100.0% | −47% | 755 | 33% | 0/4 | fails |
| PLS | full | INC | 15m | RSI dip-buy | −99.9% | −100.0% | −47% | 766 | 2% | 0/4 | fails |
| PLS | full | INC | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | −47% | 1461 | 12% | 0/4 | fails |
| PLS | full | INC | 15m | MACD Momentum Cross | −100.0% | −100.0% | −47% | 1812 | 44% | 0/4 | fails |
| PLS | full | INC | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | −47% | 1837 | 13% | 0/4 | fails |
| PLS | full | INC | 15m | Liquidity Breakout | −100.0% | −100.0% | −47% | 1917 | 42% | 0/4 | fails |
| PLS | full | INC | 15m | Supertrend Flip | −100.0% | −100.0% | −47% | 3003 | 46% | 0/4 | fails |
| PLS | full | INC | 15m | EMA Pullback Sniper | −100.0% | −100.0% | −47% | 3267 | 9% | 0/4 | fails |
| PLS | full | INC | 15m | EMA crossover | −100.0% | −100.0% | −47% | 2690 | 0% | 0/4 | fails |
| PLS | full | INC | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −47% | 3498 | 0% | 0/4 | fails |
| PLS | full | INC | 15m | Supertrend flip | −100.0% | −100.0% | −47% | 3580 | 0% | 0/4 | fails |
| PLS | full | INC | 1h | Volatility Snapback | −30.6% | −54.9% | −67% | 78 | 96% | 1/4 | fails |
| PLS | full | INC | 1h | Squeeze Breakout | −78.9% | −94.6% | −67% | 222 | 12% | 0/4 | fails |
| PLS | full | INC | 1h | Stoch RSI Dip Buy | −93.3% | −99.7% | −67% | 414 | 32% | 0/4 | fails |
| PLS | full | INC | 1h | RSI dip-buy | −93.6% | −98.8% | −67% | 116 | 5% | 1/4 | fails |
| PLS | full | INC | 1h | Liquidity Breakout | −97.9% | −100.0% | −67% | 503 | 4% | 0/4 | fails |
| PLS | full | INC | 1h | MACD Momentum Cross | −98.7% | −100.0% | −67% | 599 | 2% | 0/4 | fails |
| PLS | full | INC | 1h | Trend Momentum Reclaim | −98.8% | −100.0% | −67% | 626 | 15% | 0/4 | fails |
| PLS | full | INC | 1h | Supertrend Flip | −99.1% | −100.0% | −67% | 636 | 8% | 0/4 | fails |
| PLS | full | INC | 1h | EMA Pullback Sniper | −99.9% | −100.0% | −67% | 1076 | 18% | 0/4 | fails |
| PLS | full | INC | 1h | EMA crossover | −100.0% | −100.0% | −67% | 713 | 0% | 0/4 | fails |
| PLS | full | INC | 1h | Supertrend flip | −100.0% | −100.0% | −67% | 672 | 0% | 0/4 | fails |
| PLS | full | INC | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −67% | 1109 | 0% | 0/4 | fails |
| PLS | full | INC | 4h | Volatility Snapback | −18.3% | −23.5% | +3% | 14 | 11% | 0/4 | fails |
| PLS | full | INC | 4h | Squeeze Breakout | −36.6% | −53.5% | +3% | 51 | 38% | 0/4 | fails |
| PLS | full | INC | 4h | Supertrend flip | −49.5% | −90.1% | +3% | 115 | 81% | 1/4 | fails |
| PLS | full | INC | 4h | Liquidity Breakout | −62.1% | −78.7% | +3% | 109 | 39% | 1/4 | fails |
| PLS | full | INC | 4h | Stoch RSI Dip Buy | −63.4% | −79.7% | +3% | 96 | 2% | 0/4 | fails |
| PLS | full | INC | 4h | Supertrend Flip | −65.1% | −79.3% | +3% | 110 | 23% | 0/4 | fails |
| PLS | full | INC | 4h | MACD Momentum Cross | −74.2% | −90.6% | +3% | 149 | 36% | 0/4 | fails |
| PLS | full | INC | 4h | EMA crossover | −77.8% | −98.1% | +3% | 173 | 62% | 1/4 | fails |
| PLS | full | INC | 4h | Trend Momentum Reclaim | −78.7% | −90.9% | +3% | 147 | 8% | 0/4 | fails |
| PLS | full | INC | 4h | EMA Pullback Sniper | −88.1% | −97.3% | +3% | 218 | 19% | 0/4 | fails |
| PLS | full | INC | 4h | RSI dip-buy | −88.7% | −91.7% | +3% | 22 | 7% | 3/4 | fails |
| PLS | full | INC | 4h | Trend Shield (price above its average) | −97.4% | −99.9% | +3% | 267 | 9% | 1/4 | fails |
| PLS | full | INC | 1D | EMA crossover | +4.7% | −32.4% | −70% | 31 | 77% | 1/4 | fails |
| PLS | full | INC | 1D | Liquidity Breakout | +1.0% | +0.4% | −70% | 12 | 90% | 2/4 | maybe |
| PLS | full | INC | 1D | Volatility Snapback | −2.2% | −2.4% | −70% | 1 | 17% | 0/4 | too-few |
| PLS | full | INC | 1D | Supertrend Flip | −4.4% | −11.7% | −70% | 13 | 70% | 2/4 | fails |
| PLS | full | INC | 1D | Squeeze Breakout | −10.2% | −11.9% | −70% | 9 | 17% | 1/4 | too-few |
| PLS | full | INC | 1D | Stoch RSI Dip Buy | −18.7% | −22.7% | −70% | 17 | 13% | 1/4 | fails |
| PLS | full | INC | 1D | Trend Momentum Reclaim | −21.7% | −28.2% | −70% | 26 | 31% | 1/4 | fails |
| PLS | full | INC | 1D | MACD Momentum Cross | −24.2% | −34.9% | −70% | 26 | 19% | 0/4 | fails |
| PLS | full | INC | 1D | EMA Pullback Sniper | −31.4% | −45.7% | −70% | 42 | 37% | 1/4 | fails |
| PLS | full | INC | 1D | Supertrend flip | −38.3% | −50.1% | −70% | 15 | 40% | 1/4 | fails |
| PLS | full | INC | 1D | Trend Shield (price above its average) | −48.1% | −75.8% | −70% | 54 | 46% | 1/4 | fails |
| PLS | full | INC | 1D | RSI dip-buy | −72.2% | −74.1% | −70% | 5 | 7% | 2/4 | too-few |
| PLS | full | eHEX | 15m | Volatility Snapback | −93.6% | −99.8% | −14% | 491 | 94% | 0/4 | fails |
| PLS | full | eHEX | 15m | RSI dip-buy | −93.8% | −100.0% | −14% | 511 | 75% | 0/4 | fails |
| PLS | full | eHEX | 15m | Squeeze Breakout | −99.8% | −100.0% | −14% | 1002 | 9% | 0/4 | fails |
| PLS | full | eHEX | 15m | Stoch RSI Dip Buy | −100.0% | −100.0% | −14% | 1671 | 10% | 0/4 | fails |
| PLS | full | eHEX | 15m | Liquidity Breakout | −100.0% | −100.0% | −14% | 1709 | 62% | 0/4 | fails |
| PLS | full | eHEX | 15m | Supertrend Flip | −100.0% | −100.0% | −14% | 2346 | 6% | 0/4 | fails |
| PLS | full | eHEX | 15m | MACD Momentum Cross | −100.0% | −100.0% | −14% | 2730 | 1% | 0/4 | fails |
| PLS | full | eHEX | 15m | Trend Momentum Reclaim | −100.0% | −100.0% | −14% | 2866 | 0% | 0/4 | fails |
| PLS | full | eHEX | 15m | EMA Pullback Sniper | −100.0% | −100.0% | −14% | 4718 | 0% | 0/4 | fails |
| PLS | full | eHEX | 15m | Supertrend flip | −100.0% | −100.0% | −14% | 2469 | 0% | 0/4 | fails |
| PLS | full | eHEX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −14% | 4930 | 0% | 0/4 | fails |
| PLS | full | eHEX | 15m | EMA crossover | −100.0% | −100.0% | −14% | 3062 | 0% | 0/4 | fails |
| PLS | full | eHEX | 1h | RSI dip-buy | −46.9% | −88.5% | −3% | 108 | 53% | 1/4 | fails |
| PLS | full | eHEX | 1h | Volatility Snapback | −52.4% | −76.3% | −3% | 90 | 62% | 0/4 | fails |
| PLS | full | eHEX | 1h | Squeeze Breakout | −82.0% | −96.8% | −3% | 238 | 83% | 0/4 | fails |
| PLS | full | eHEX | 1h | Liquidity Breakout | −92.1% | −99.4% | −3% | 343 | 94% | 0/4 | fails |
| PLS | full | eHEX | 1h | Stoch RSI Dip Buy | −95.8% | −99.8% | −3% | 403 | 64% | 0/4 | fails |
| PLS | full | eHEX | 1h | Supertrend Flip | −96.4% | −99.6% | −3% | 352 | 18% | 0/4 | fails |
| PLS | full | eHEX | 1h | MACD Momentum Cross | −99.5% | −100.0% | −3% | 652 | 42% | 0/4 | fails |
| PLS | full | eHEX | 1h | Trend Momentum Reclaim | −99.7% | −100.0% | −3% | 717 | 65% | 0/4 | fails |
| PLS | full | eHEX | 1h | Supertrend flip | −99.9% | −100.0% | −3% | 363 | 0% | 0/4 | fails |
| PLS | full | eHEX | 1h | EMA Pullback Sniper | −100.0% | −100.0% | −3% | 1093 | 36% | 0/4 | fails |
| PLS | full | eHEX | 1h | EMA crossover | −100.0% | −100.0% | −3% | 745 | 0% | 0/4 | fails |
| PLS | full | eHEX | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −3% | 1286 | 0% | 0/4 | fails |
| PLS | full | eHEX | 4h | Volatility Snapback | −14.2% | −19.2% | −3% | 15 | 43% | 1/4 | fails |
| PLS | full | eHEX | 4h | Squeeze Breakout | −42.7% | −58.3% | −3% | 67 | 64% | 0/4 | fails |
| PLS | full | eHEX | 4h | Supertrend Flip | −43.0% | −57.0% | −3% | 72 | 68% | 1/4 | fails |
| PLS | full | eHEX | 4h | Liquidity Breakout | −59.0% | −74.5% | −3% | 101 | 47% | 1/4 | fails |
| PLS | full | eHEX | 4h | RSI dip-buy | −59.1% | −71.7% | −3% | 26 | 20% | 1/4 | fails |
| PLS | full | eHEX | 4h | Stoch RSI Dip Buy | −68.1% | −81.0% | −3% | 112 | 25% | 0/4 | fails |
| PLS | full | eHEX | 4h | MACD Momentum Cross | −70.5% | −90.5% | −3% | 147 | 73% | 0/4 | fails |
| PLS | full | eHEX | 4h | Trend Momentum Reclaim | −81.9% | −91.9% | −3% | 171 | 26% | 0/4 | fails |
| PLS | full | eHEX | 4h | Supertrend flip | −91.0% | −96.9% | −3% | 75 | 7% | 0/4 | fails |
| PLS | full | eHEX | 4h | EMA Pullback Sniper | −91.7% | −98.2% | −3% | 278 | 35% | 0/4 | fails |
| PLS | full | eHEX | 4h | EMA crossover | −95.0% | −99.7% | −3% | 193 | 6% | 0/4 | fails |
| PLS | full | eHEX | 4h | Trend Shield (price above its average) | −99.7% | −100.0% | −3% | 348 | 0% | 0/4 | fails |
| PLS | full | eHEX | 1D | RSI dip-buy | +540.9% | +497.2% | −4% | 5 | 100% | 4/4 | too-few |
| PLS | full | eHEX | 1D | EMA crossover | +140.5% | +68.9% | −4% | 25 | 84% | 4/4 | fails |
| PLS | full | eHEX | 1D | Squeeze Breakout | −2.1% | −5.8% | −4% | 5 | 63% | 1/4 | too-few |
| PLS | full | eHEX | 1D | Volatility Snapback | −2.2% | −2.4% | −4% | 1 | 14% | 0/4 | too-few |
| PLS | full | eHEX | 1D | Supertrend Flip | −2.9% | −5.2% | −4% | 13 | 81% | 1/4 | fails |
| PLS | full | eHEX | 1D | Stoch RSI Dip Buy | −16.8% | −19.5% | −4% | 19 | 18% | 0/4 | fails |
| PLS | full | eHEX | 1D | Trend Momentum Reclaim | −19.7% | −31.9% | −4% | 30 | 52% | 0/4 | fails |
| PLS | full | eHEX | 1D | Liquidity Breakout | −20.6% | −23.6% | −4% | 22 | 20% | 0/4 | fails |
| PLS | full | eHEX | 1D | MACD Momentum Cross | −32.9% | −35.5% | −4% | 23 | 1% | 0/4 | fails |
| PLS | full | eHEX | 1D | EMA Pullback Sniper | −38.3% | −54.8% | −4% | 62 | 63% | 0/4 | fails |
| PLS | full | eHEX | 1D | Trend Shield (price above its average) | −43.4% | −70.5% | −4% | 46 | 43% | 1/4 | fails |
| PLS | full | eHEX | 1D | Supertrend flip | −58.1% | −65.6% | −4% | 14 | 19% | 2/4 | fails |
| PLS | full | PRVX | 15m | Volatility Snapback | −34.7% | −65.0% | −11% | 83 | 89% | 0/4 | fails |
| PLS | full | PRVX | 15m | RSI dip-buy | −64.3% | −90.9% | −11% | 97 | 28% | 1/4 | fails |
| PLS | full | PRVX | 15m | Squeeze Breakout | −78.6% | −95.0% | −11% | 230 | 28% | 0/4 | fails |
| PLS | full | PRVX | 15m | Stoch RSI Dip Buy | −92.7% | −99.7% | −11% | 375 | 8% | 0/4 | fails |
| PLS | full | PRVX | 15m | Liquidity Breakout | −96.2% | −99.9% | −11% | 411 | 2% | 0/4 | fails |
| PLS | full | PRVX | 15m | Trend Momentum Reclaim | −96.9% | −100.0% | −11% | 499 | 24% | 0/4 | fails |
| PLS | full | PRVX | 15m | MACD Momentum Cross | −99.0% | −100.0% | −11% | 624 | 2% | 0/4 | fails |
| PLS | full | PRVX | 15m | Supertrend Flip | −99.2% | −100.0% | −11% | 638 | 6% | 0/4 | fails |
| PLS | full | PRVX | 15m | EMA Pullback Sniper | −99.9% | −100.0% | −11% | 919 | 0% | 0/4 | fails |
| PLS | full | PRVX | 15m | Supertrend flip | −100.0% | −100.0% | −11% | 717 | 0% | 0/4 | fails |
| PLS | full | PRVX | 15m | EMA crossover | −100.0% | −100.0% | −11% | 680 | 0% | 0/4 | fails |
| PLS | full | PRVX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −11% | 1091 | 0% | 0/4 | fails |
| PLS | full | PRVX | 1h | Volatility Snapback | −7.5% | −11.4% | −4% | 9 | 44% | 0/4 | too-few |
| PLS | full | PRVX | 1h | Liquidity Breakout | −36.9% | −65.0% | −4% | 71 | 79% | 0/4 | fails |
| PLS | full | PRVX | 1h | Squeeze Breakout | −39.1% | −53.8% | −4% | 51 | 9% | 0/4 | fails |
| PLS | full | PRVX | 1h | Stoch RSI Dip Buy | −46.6% | −71.9% | −4% | 85 | 43% | 0/4 | fails |
| PLS | full | PRVX | 1h | Supertrend Flip | −54.4% | −74.4% | −4% | 94 | 54% | 0/4 | fails |
| PLS | full | PRVX | 1h | RSI dip-buy | −61.4% | −67.9% | −4% | 13 | 4% | 1/4 | fails |
| PLS | full | PRVX | 1h | Trend Momentum Reclaim | −72.2% | −93.1% | −4% | 147 | 21% | 0/4 | fails |
| PLS | full | PRVX | 1h | MACD Momentum Cross | −77.7% | −93.3% | −4% | 167 | 4% | 0/4 | fails |
| PLS | full | PRVX | 1h | Supertrend flip | −78.2% | −94.5% | −4% | 97 | 5% | 0/4 | fails |
| PLS | full | PRVX | 1h | EMA Pullback Sniper | −81.7% | −98.9% | −4% | 229 | 68% | 0/4 | fails |
| PLS | full | PRVX | 1h | EMA crossover | −89.3% | −99.0% | −4% | 169 | 2% | 0/4 | fails |
| PLS | full | PRVX | 1h | Trend Shield (price above its average) | −98.4% | −100.0% | −4% | 295 | 0% | 0/4 | fails |
| PLS | full | PRVX | 4h | Supertrend flip | +2.8% | −18.0% | −43% | 16 | 82% | 1/4 | fails |
| PLS | full | PRVX | 4h | Squeeze Breakout | −1.0% | −5.5% | −43% | 7 | 86% | 2/4 | too-few |
| PLS | full | PRVX | 4h | Volatility Snapback | −1.4% | −7.2% | −43% | 4 | 72% | 2/4 | too-few |
| PLS | full | PRVX | 4h | Stoch RSI Dip Buy | −6.3% | −24.3% | −43% | 18 | 86% | 2/4 | fails |
| PLS | full | PRVX | 4h | Liquidity Breakout | −6.8% | −23.0% | −43% | 16 | 80% | 1/4 | fails |
| PLS | full | PRVX | 4h | Trend Momentum Reclaim | −10.2% | −32.1% | −43% | 31 | 96% | 0/4 | fails |
| PLS | full | PRVX | 4h | Supertrend Flip | −11.6% | −20.0% | −43% | 15 | 45% | 1/4 | fails |
| PLS | full | PRVX | 4h | EMA crossover | −13.3% | −47.9% | −43% | 36 | 82% | 2/4 | fails |
| PLS | full | PRVX | 4h | RSI dip-buy | −19.8% | −25.3% | −43% | 5 | 48% | 2/4 | too-few |
| PLS | full | PRVX | 4h | MACD Momentum Cross | −31.5% | −43.5% | −43% | 35 | 27% | 0/4 | fails |
| PLS | full | PRVX | 4h | EMA Pullback Sniper | −41.3% | −56.0% | −43% | 56 | 44% | 0/4 | fails |
| PLS | full | PRVX | 4h | Trend Shield (price above its average) | −53.3% | −83.3% | −43% | 73 | 46% | 1/4 | fails |
| PLS | unseen | PLSX | 15m | App AI learner (its own 40/60 split) | −14.9% |  | +131% | 27 | FAILS OOS | 0/4 | fails |
| PLS | unseen | PLSX | 15m | Squeeze Breakout | −26.7% | −54.4% | +131% | 57 | 70% | 0/6 | fails |
| PLS | unseen | PLSX | 15m | Supertrend Flip | −27.0% | −54.5% | +131% | 60 | 40% | 0/6 | fails |
| PLS | unseen | PLSX | 15m | MACD Momentum Cross | −29.0% | −64.2% | +131% | 70 | 5% | 1/6 | fails |
| PLS | unseen | PLSX | 15m | Trend Momentum Reclaim | −29.8% | −63.4% | +131% | 65 | 8% | 0/6 | fails |
| PLS | unseen | PLSX | 15m | Volatility Snapback | −30.8% | −62.9% | +131% | 85 | 94% | 0/6 | fails |
| PLS | unseen | PLSX | 15m | Stoch RSI Dip Buy | −31.5% | −62.6% | +131% | 68 | 18% | 0/6 | fails |
| PLS | unseen | PLSX | 15m | EMA Pullback Sniper | −32.5% | −65.5% | +131% | 70 | 7% | 0/6 | fails |
| PLS | unseen | PLSX | 15m | Liquidity Breakout | −35.3% | −68.8% | +131% | 75 | 16% | 0/6 | fails |
| PLS | unseen | PLSX | 15m | RSI dip-buy | −82.5% | −99.7% | +131% | 291 | 83% | 1/6 | fails |
| PLS | unseen | PLSX | 15m | EMA crossover | −99.1% | −100.0% | +131% | 344 | 0% | 0/6 | fails |
| PLS | unseen | PLSX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | +131% | 1662 | 0% | 0/6 | fails |
| PLS | unseen | PLSX | 15m | Supertrend flip | −100.0% | −100.0% | +131% | 2129 | 0% | 0/6 | fails |
| PLS | unseen | PLSX | 1h | RSI dip-buy | +100.1% | +9.0% | +134% | 43 | 99% | 5/6 | works |
| PLS | unseen | PLSX | 1h | App AI learner (its own 40/60 split) | −5.6% |  | +134% | 12 | FAILS OOS | 1/4 | fails |
| PLS | unseen | PLSX | 1h | Squeeze Breakout | −14.5% | −35.9% | +134% | 38 | 63% | 0/6 | fails |
| PLS | unseen | PLSX | 1h | Trend Momentum Reclaim | −14.6% | −38.0% | +134% | 39 | 62% | 0/6 | fails |
| PLS | unseen | PLSX | 1h | Volatility Snapback | −19.2% | −49.7% | +134% | 51 | 81% | 2/6 | fails |
| PLS | unseen | PLSX | 1h | MACD Momentum Cross | −23.5% | −54.2% | +134% | 54 | 81% | 0/6 | fails |
| PLS | unseen | PLSX | 1h | Stoch RSI Dip Buy | −25.4% | −45.4% | +134% | 47 | 14% | 0/6 | fails |
| PLS | unseen | PLSX | 1h | Supertrend Flip | −25.9% | −46.6% | +134% | 48 | 32% | 0/6 | fails |
| PLS | unseen | PLSX | 1h | Liquidity Breakout | −27.9% | −48.6% | +134% | 50 | 1% | 0/6 | fails |
| PLS | unseen | PLSX | 1h | EMA Pullback Sniper | −33.5% | −56.5% | +134% | 59 | 10% | 0/6 | fails |
| PLS | unseen | PLSX | 1h | EMA crossover | −92.6% | −99.6% | +134% | 211 | 0% | 0/6 | fails |
| PLS | unseen | PLSX | 1h | Supertrend flip | −99.5% | −100.0% | +134% | 366 | 0% | 0/6 | fails |
| PLS | unseen | PLSX | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | +134% | 593 | 0% | 0/6 | fails |
| PLS | unseen | PLSX | 4h | RSI dip-buy | +21.4% | −17.1% | +138% | 27 | 54% | 5/6 | fails |
| PLS | unseen | PLSX | 4h | Volatility Snapback | −3.1% | −24.2% | +138% | 26 | 98% | 3/6 | fails |
| PLS | unseen | PLSX | 4h | EMA Pullback Sniper | −3.7% | −18.7% | +138% | 22 | 83% | 1/6 | fails |
| PLS | unseen | PLSX | 4h | Trend Momentum Reclaim | −5.5% | −17.9% | +138% | 17 | 74% | 1/6 | fails |
| PLS | unseen | PLSX | 4h | App AI learner (its own 40/60 split) | −6.1% |  | +138% | 7 | LOW SAMPLE | 1/4 | fails |
| PLS | unseen | PLSX | 4h | Stoch RSI Dip Buy | −9.9% | −28.3% | +138% | 25 | 67% | 1/6 | fails |
| PLS | unseen | PLSX | 4h | EMA crossover | −12.3% | −38.4% | +138% | 25 | 19% | 3/6 | fails |
| PLS | unseen | PLSX | 4h | Supertrend Flip | −12.7% | −27.0% | +138% | 27 | 52% | 0/6 | fails |
| PLS | unseen | PLSX | 4h | Liquidity Breakout | −12.8% | −28.9% | +138% | 25 | 40% | 1/6 | fails |
| PLS | unseen | PLSX | 4h | Squeeze Breakout | −20.5% | −35.5% | +138% | 36 | 41% | 0/6 | fails |
| PLS | unseen | PLSX | 4h | MACD Momentum Cross | −36.3% | −49.7% | +138% | 42 | 22% | 1/6 | fails |
| PLS | unseen | PLSX | 4h | Supertrend flip | −69.3% | −88.4% | +138% | 69 | 0% | 1/6 | fails |
| PLS | unseen | PLSX | 4h | Trend Shield (price above its average) | −85.8% | −97.9% | +138% | 134 | 0% | 0/6 | fails |
| PLS | unseen | PLSX | 1D | EMA crossover | +41.6% | +19.5% | +143% | 12 | 43% | 3/6 | fails |
| PLS | unseen | PLSX | 1D | RSI dip-buy | +30.8% | +20.1% | +143% | 6 | 31% | 2/6 | too-few |
| PLS | unseen | PLSX | 1D | Trend Shield (price above its average) | +21.8% | −13.3% | +143% | 24 | 40% | 2/6 | fails |
| PLS | unseen | PLSX | 1D | Supertrend Flip | +11.3% | +0.2% | +143% | 10 | 97% | 3/6 | maybe |
| PLS | unseen | PLSX | 1D | Supertrend flip | +4.2% | −15.7% | +143% | 15 | 30% | 3/6 | fails |
| PLS | unseen | PLSX | 1D | App AI learner (its own 40/60 split) | −2.7% |  | +143% | 7 | LOW SAMPLE | 1/3 | fails |
| PLS | unseen | PLSX | 1D | Volatility Snapback | −8.1% | −9.9% | +143% | 10 | 71% | 0/6 | fails |
| PLS | unseen | PLSX | 1D | MACD Momentum Cross | −8.8% | −15.5% | +143% | 16 | 60% | 2/6 | fails |
| PLS | unseen | PLSX | 1D | Liquidity Breakout | −9.1% | −20.3% | +143% | 20 | 55% | 2/6 | fails |
| PLS | unseen | PLSX | 1D | EMA Pullback Sniper | −9.4% | −22.1% | +143% | 28 | 46% | 2/6 | fails |
| PLS | unseen | PLSX | 1D | Trend Momentum Reclaim | −9.6% | −21.1% | +143% | 23 | 38% | 2/6 | fails |
| PLS | unseen | PLSX | 1D | Stoch RSI Dip Buy | −11.0% | −21.2% | +143% | 21 | 74% | 1/6 | fails |
| PLS | unseen | PLSX | 1D | Squeeze Breakout | −11.1% | −16.9% | +143% | 17 | 39% | 2/6 | fails |
| PLS | unseen | HEX | 15m | App AI learner (its own 40/60 split) | −6.3% |  | +26% | 17 | FAILS OOS | 0/4 | fails |
| PLS | unseen | HEX | 15m | Stoch RSI Dip Buy | −14.0% | −40.6% | +26% | 47 | 88% | 0/6 | fails |
| PLS | unseen | HEX | 15m | Trend Momentum Reclaim | −23.9% | −50.2% | +26% | 53 | 14% | 0/6 | fails |
| PLS | unseen | HEX | 15m | EMA Pullback Sniper | −24.4% | −47.4% | +26% | 41 | 2% | 1/6 | fails |
| PLS | unseen | HEX | 15m | Liquidity Breakout | −25.0% | −58.9% | +26% | 63 | 8% | 0/6 | fails |
| PLS | unseen | HEX | 15m | MACD Momentum Cross | −31.4% | −62.0% | +26% | 71 | 71% | 0/6 | fails |
| PLS | unseen | HEX | 15m | Supertrend Flip | −33.3% | −58.3% | +26% | 67 | 27% | 0/6 | fails |
| PLS | unseen | HEX | 15m | Squeeze Breakout | −34.5% | −65.7% | +26% | 80 | 72% | 0/6 | fails |
| PLS | unseen | HEX | 15m | Volatility Snapback | −46.4% | −68.9% | +26% | 95 | 14% | 1/6 | fails |
| PLS | unseen | HEX | 15m | RSI dip-buy | −93.0% | −99.8% | +26% | 258 | 18% | 1/6 | fails |
| PLS | unseen | HEX | 15m | EMA crossover | −99.5% | −100.0% | +26% | 339 | 0% | 1/6 | fails |
| PLS | unseen | HEX | 15m | Supertrend flip | −100.0% | −100.0% | +26% | 1771 | 0% | 0/6 | fails |
| PLS | unseen | HEX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | +26% | 1971 | 0% | 0/6 | fails |
| PLS | unseen | HEX | 1h | RSI dip-buy | +27.1% | −61.2% | +26% | 84 | 98% | 4/6 | maybe |
| PLS | unseen | HEX | 1h | Liquidity Breakout | +7.6% | −15.9% | +26% | 34 | 93% | 4/6 | maybe |
| PLS | unseen | HEX | 1h | EMA Pullback Sniper | +1.7% | −31.2% | +26% | 35 | 82% | 4/6 | fails |
| PLS | unseen | HEX | 1h | Trend Momentum Reclaim | −7.4% | −35.1% | +26% | 41 | 92% | 2/6 | fails |
| PLS | unseen | HEX | 1h | App AI learner (its own 40/60 split) | −8.3% |  | +26% | 25 | FAILS OOS | 1/4 | fails |
| PLS | unseen | HEX | 1h | Squeeze Breakout | −10.2% | −33.2% | +26% | 29 | 84% | 1/6 | fails |
| PLS | unseen | HEX | 1h | Supertrend Flip | −23.1% | −41.8% | +26% | 44 | 26% | 0/6 | fails |
| PLS | unseen | HEX | 1h | Volatility Snapback | −25.9% | −55.2% | +26% | 66 | 90% | 1/6 | fails |
| PLS | unseen | HEX | 1h | Stoch RSI Dip Buy | −28.5% | −51.5% | +26% | 50 | 41% | 1/6 | fails |
| PLS | unseen | HEX | 1h | MACD Momentum Cross | −29.1% | −39.0% | +26% | 33 | 7% | 1/6 | fails |
| PLS | unseen | HEX | 1h | EMA crossover | −84.8% | −95.6% | +26% | 87 | 2% | 1/6 | fails |
| PLS | unseen | HEX | 1h | Supertrend flip | −97.7% | −100.0% | +26% | 281 | 0% | 0/6 | fails |
| PLS | unseen | HEX | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | +26% | 617 | 0% | 1/6 | fails |
| PLS | unseen | HEX | 4h | Squeeze Breakout | +7.9% | −5.5% | +22% | 22 | 99% | 5/6 | maybe |
| PLS | unseen | HEX | 4h | EMA Pullback Sniper | −0.7% | −10.0% | +22% | 21 | 94% | 2/6 | fails |
| PLS | unseen | HEX | 4h | App AI learner (its own 40/60 split) | −5.6% |  | +22% | 10 | FAILS OOS | 1/4 | fails |
| PLS | unseen | HEX | 4h | Trend Momentum Reclaim | −10.1% | −17.8% | +22% | 16 | 44% | 2/6 | fails |
| PLS | unseen | HEX | 4h | Liquidity Breakout | −13.6% | −15.5% | +22% | 21 | 30% | 0/6 | fails |
| PLS | unseen | HEX | 4h | RSI dip-buy | −14.0% | −40.4% | +22% | 26 | 41% | 3/6 | fails |
| PLS | unseen | HEX | 4h | Stoch RSI Dip Buy | −16.4% | −23.2% | +22% | 23 | 9% | 2/6 | fails |
| PLS | unseen | HEX | 4h | MACD Momentum Cross | −17.9% | −24.7% | +22% | 22 | 48% | 3/6 | fails |
| PLS | unseen | HEX | 4h | Supertrend Flip | −18.1% | −34.9% | +22% | 33 | 76% | 2/6 | fails |
| PLS | unseen | HEX | 4h | Volatility Snapback | −19.1% | −29.9% | +22% | 23 | 26% | 1/6 | fails |
| PLS | unseen | HEX | 4h | EMA crossover | −76.8% | −89.6% | +22% | 57 | 3% | 2/6 | fails |
| PLS | unseen | HEX | 4h | Trend Shield (price above its average) | −77.4% | −95.5% | +22% | 114 | 9% | 2/6 | fails |
| PLS | unseen | HEX | 4h | Supertrend flip | −84.8% | −94.9% | +22% | 78 | 1% | 2/6 | fails |
| PLS | unseen | HEX | 1D | App AI learner (its own 40/60 split) | −0.5% |  | +36% | 5 | LOW SAMPLE | 1/3 | fails |
| PLS | unseen | HEX | 1D | Trend Momentum Reclaim | −2.3% | −7.1% | +36% | 18 | 85% | 3/6 | fails |
| PLS | unseen | HEX | 1D | Supertrend Flip | −2.5% | −4.9% | +36% | 11 | 83% | 1/6 | fails |
| PLS | unseen | HEX | 1D | Squeeze Breakout | −3.4% | −4.6% | +36% | 7 | 68% | 2/6 | too-few |
| PLS | unseen | HEX | 1D | Liquidity Breakout | −3.4% | −9.9% | +36% | 13 | 80% | 2/6 | fails |
| PLS | unseen | HEX | 1D | MACD Momentum Cross | −8.5% | −15.8% | +36% | 11 | 73% | 1/6 | fails |
| PLS | unseen | HEX | 1D | Stoch RSI Dip Buy | −13.5% | −17.2% | +36% | 14 | 39% | 1/6 | fails |
| PLS | unseen | HEX | 1D | Volatility Snapback | −16.7% | −19.0% | +36% | 14 | 45% | 0/6 | fails |
| PLS | unseen | HEX | 1D | RSI dip-buy | −22.0% | −29.4% | +36% | 7 | 31% | 2/6 | too-few |
| PLS | unseen | HEX | 1D | EMA Pullback Sniper | −25.1% | −30.9% | +36% | 20 | 8% | 0/6 | fails |
| PLS | unseen | HEX | 1D | Supertrend flip | −41.5% | −56.5% | +36% | 21 | 15% | 2/6 | fails |
| PLS | unseen | HEX | 1D | Trend Shield (price above its average) | −65.8% | −81.9% | +36% | 45 | 4% | 1/6 | fails |
| PLS | unseen | HEX | 1D | EMA crossover | −71.1% | −77.6% | +36% | 18 | 1% | 1/6 | fails |
| PLS | unseen | INC | 15m | App AI learner (its own 40/60 split) | +1.0% |  | +279% | 6 | LOW SAMPLE | 1/4 | maybe |
| PLS | unseen | INC | 15m | Trend Momentum Reclaim | −22.7% | −71.1% | +279% | 65 | 80% | 0/6 | fails |
| PLS | unseen | INC | 15m | Volatility Snapback | −29.8% | −61.5% | +279% | 75 | 74% | 0/6 | fails |
| PLS | unseen | INC | 15m | MACD Momentum Cross | −30.0% | −62.2% | +279% | 74 | 43% | 0/6 | fails |
| PLS | unseen | INC | 15m | Squeeze Breakout | −31.6% | −62.5% | +279% | 75 | 43% | 0/6 | fails |
| PLS | unseen | INC | 15m | Stoch RSI Dip Buy | −31.9% | −67.4% | +279% | 90 | 77% | 1/6 | fails |
| PLS | unseen | INC | 15m | EMA Pullback Sniper | −34.9% | −76.0% | +279% | 95 | 4% | 0/6 | fails |
| PLS | unseen | INC | 15m | Liquidity Breakout | −38.1% | −80.3% | +279% | 105 | 54% | 0/6 | fails |
| PLS | unseen | INC | 15m | Supertrend Flip | −43.2% | −80.9% | +279% | 117 | 39% | 0/6 | fails |
| PLS | unseen | INC | 15m | RSI dip-buy | −96.6% | −100.0% | +279% | 381 | 13% | 0/6 | fails |
| PLS | unseen | INC | 15m | EMA crossover | −99.3% | −100.0% | +279% | 354 | 0% | 1/6 | fails |
| PLS | unseen | INC | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | +279% | 1628 | 0% | 0/6 | fails |
| PLS | unseen | INC | 15m | Supertrend flip | −100.0% | −100.0% | +279% | 2333 | 0% | 0/6 | fails |
| PLS | unseen | INC | 1h | RSI dip-buy | +62.6% | −59.3% | +281% | 98 | 100% | 4/6 | maybe |
| PLS | unseen | INC | 1h | Supertrend Flip | −13.7% | −28.9% | +281% | 28 | 49% | 1/6 | fails |
| PLS | unseen | INC | 1h | EMA Pullback Sniper | −13.8% | −57.1% | +281% | 84 | 29% | 1/6 | fails |
| PLS | unseen | INC | 1h | App AI learner (its own 40/60 split) | −13.9% |  | +281% | 16 | FAILS OOS | 0/4 | fails |
| PLS | unseen | INC | 1h | Volatility Snapback | −16.7% | −39.3% | +281% | 51 | 96% | 2/6 | fails |
| PLS | unseen | INC | 1h | Trend Momentum Reclaim | −19.7% | −44.1% | +281% | 64 | 27% | 1/6 | fails |
| PLS | unseen | INC | 1h | MACD Momentum Cross | −21.4% | −41.6% | +281% | 43 | 13% | 2/6 | fails |
| PLS | unseen | INC | 1h | Liquidity Breakout | −28.5% | −52.4% | +281% | 65 | 11% | 0/6 | fails |
| PLS | unseen | INC | 1h | Stoch RSI Dip Buy | −33.9% | −59.0% | +281% | 68 | 3% | 0/6 | fails |
| PLS | unseen | INC | 1h | Squeeze Breakout | −40.2% | −57.5% | +281% | 63 | 1% | 0/6 | fails |
| PLS | unseen | INC | 1h | EMA crossover | −89.2% | −99.2% | +281% | 186 | 1% | 1/6 | fails |
| PLS | unseen | INC | 1h | Supertrend flip | −99.5% | −100.0% | +281% | 387 | 0% | 1/6 | fails |
| PLS | unseen | INC | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | +281% | 611 | 0% | 1/6 | fails |
| PLS | unseen | INC | 4h | RSI dip-buy | +48.6% | +32.7% | +295% | 8 | 87% | 3/6 | too-few |
| PLS | unseen | INC | 4h | Supertrend flip | −2.7% | −59.5% | +295% | 62 | 40% | 2/6 | fails |
| PLS | unseen | INC | 4h | Volatility Snapback | −12.4% | −21.0% | +295% | 15 | 59% | 0/6 | fails |
| PLS | unseen | INC | 4h | Liquidity Breakout | −13.9% | −30.4% | +295% | 38 | 80% | 2/6 | fails |
| PLS | unseen | INC | 4h | App AI learner (its own 40/60 split) | −14.7% |  | +295% | 12 | FAILS OOS | 0/4 | fails |
| PLS | unseen | INC | 4h | MACD Momentum Cross | −17.7% | −40.2% | +295% | 47 | 88% | 2/6 | fails |
| PLS | unseen | INC | 4h | Supertrend Flip | −18.6% | −32.6% | +295% | 19 | 38% | 1/6 | fails |
| PLS | unseen | INC | 4h | Stoch RSI Dip Buy | −22.9% | −37.8% | +295% | 31 | 69% | 0/6 | fails |
| PLS | unseen | INC | 4h | Squeeze Breakout | −34.7% | −51.0% | +295% | 44 | 55% | 0/6 | fails |
| PLS | unseen | INC | 4h | Trend Momentum Reclaim | −37.5% | −56.9% | +295% | 57 | 38% | 1/6 | fails |
| PLS | unseen | INC | 4h | EMA Pullback Sniper | −38.4% | −64.5% | +295% | 69 | 17% | 0/6 | fails |
| PLS | unseen | INC | 4h | EMA crossover | −70.6% | −95.0% | +295% | 126 | 12% | 1/6 | fails |
| PLS | unseen | INC | 4h | Trend Shield (price above its average) | −93.8% | −99.6% | +295% | 191 | 0% | 1/6 | fails |
| PLS | unseen | INC | 1D | RSI dip-buy | +51.5% | +43.2% | +412% | 4 | 49% | 3/6 | too-few |
| PLS | unseen | INC | 1D | Liquidity Breakout | +2.2% | −1.1% | +412% | 12 | 91% | 3/6 | maybe |
| PLS | unseen | INC | 1D | Supertrend Flip | +0.2% | −7.2% | +412% | 13 | 80% | 2/6 | fails |
| PLS | unseen | INC | 1D | Supertrend flip | −2.8% | −35.5% | +412% | 29 | 24% | 1/6 | fails |
| PLS | unseen | INC | 1D | EMA crossover | −3.7% | −44.5% | +412% | 39 | 28% | 1/6 | fails |
| PLS | unseen | INC | 1D | Stoch RSI Dip Buy | −6.1% | −16.3% | +412% | 13 | 76% | 2/6 | fails |
| PLS | unseen | INC | 1D | Volatility Snapback | −7.7% | −11.4% | +412% | 6 | 33% | 1/6 | too-few |
| PLS | unseen | INC | 1D | EMA Pullback Sniper | −8.7% | −23.1% | +412% | 20 | 53% | 2/6 | fails |
| PLS | unseen | INC | 1D | Squeeze Breakout | −12.9% | −18.1% | +412% | 12 | 20% | 1/6 | fails |
| PLS | unseen | INC | 1D | MACD Momentum Cross | −15.3% | −19.6% | +412% | 17 | 66% | 1/6 | fails |
| PLS | unseen | INC | 1D | App AI learner (its own 40/60 split) | −15.3% |  | +412% | 9 | FAILS OOS | 0/3 | fails |
| PLS | unseen | INC | 1D | Trend Momentum Reclaim | −19.5% | −25.3% | +412% | 19 | 23% | 1/6 | fails |
| PLS | unseen | INC | 1D | Trend Shield (price above its average) | −37.6% | −77.7% | +412% | 73 | 23% | 1/6 | fails |
| PLS | unseen | eHEX | 15m | RSI dip-buy | +0.9% | −82.5% | −15% | 124 | 86% | 3/6 | fails |
| PLS | unseen | eHEX | 15m | Stoch RSI Dip Buy | −19.9% | −56.8% | −15% | 55 | 87% | 1/6 | fails |
| PLS | unseen | eHEX | 15m | Liquidity Breakout | −22.5% | −55.8% | −15% | 87 | 97% | 2/6 | fails |
| PLS | unseen | eHEX | 15m | Squeeze Breakout | −27.0% | −55.1% | −15% | 69 | 75% | 0/6 | fails |
| PLS | unseen | eHEX | 15m | App AI learner (its own 40/60 split) | −27.4% |  | −15% | 40 | FAILS OOS | 0/4 | fails |
| PLS | unseen | eHEX | 15m | Trend Momentum Reclaim | −31.0% | −61.5% | −15% | 70 | 65% | 1/6 | fails |
| PLS | unseen | eHEX | 15m | Volatility Snapback | −39.1% | −65.1% | −15% | 77 | 31% | 0/6 | fails |
| PLS | unseen | eHEX | 15m | MACD Momentum Cross | −39.6% | −63.9% | −15% | 73 | 32% | 0/6 | fails |
| PLS | unseen | eHEX | 15m | Supertrend Flip | −44.8% | −65.6% | −15% | 90 | 50% | 0/6 | fails |
| PLS | unseen | eHEX | 15m | EMA Pullback Sniper | −52.3% | −70.5% | −15% | 83 | 0% | 0/6 | fails |
| PLS | unseen | eHEX | 15m | EMA crossover | −95.6% | −100.0% | −15% | 320 | 18% | 1/6 | fails |
| PLS | unseen | eHEX | 15m | Supertrend flip | −100.0% | −100.0% | −15% | 1350 | 0% | 0/6 | fails |
| PLS | unseen | eHEX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −15% | 2038 | 0% | 0/6 | fails |
| PLS | unseen | eHEX | 1h | App AI learner (its own 40/60 split) | −10.6% |  | −13% | 39 | FAILS OOS | 1/4 | fails |
| PLS | unseen | eHEX | 1h | Supertrend Flip | −16.5% | −48.3% | −13% | 48 | 89% | 3/6 | fails |
| PLS | unseen | eHEX | 1h | Stoch RSI Dip Buy | −25.8% | −49.5% | −13% | 58 | 84% | 0/6 | fails |
| PLS | unseen | eHEX | 1h | MACD Momentum Cross | −26.2% | −37.8% | −13% | 38 | 81% | 0/6 | fails |
| PLS | unseen | eHEX | 1h | EMA Pullback Sniper | −28.6% | −42.4% | −13% | 35 | 9% | 0/6 | fails |
| PLS | unseen | eHEX | 1h | Liquidity Breakout | −35.1% | −66.0% | −13% | 85 | 91% | 2/6 | fails |
| PLS | unseen | eHEX | 1h | Volatility Snapback | −35.6% | −50.0% | −13% | 43 | 19% | 0/6 | fails |
| PLS | unseen | eHEX | 1h | Squeeze Breakout | −36.1% | −58.9% | −13% | 59 | 52% | 0/6 | fails |
| PLS | unseen | eHEX | 1h | Trend Momentum Reclaim | −39.7% | −65.5% | −13% | 60 | 60% | 0/6 | fails |
| PLS | unseen | eHEX | 1h | EMA crossover | −64.1% | −89.1% | −13% | 84 | 39% | 2/6 | fails |
| PLS | unseen | eHEX | 1h | RSI dip-buy | −64.8% | −88.8% | −13% | 81 | 37% | 1/6 | fails |
| PLS | unseen | eHEX | 1h | Supertrend flip | −91.4% | −99.3% | −13% | 181 | 20% | 1/6 | fails |
| PLS | unseen | eHEX | 1h | Trend Shield (price above its average) | −100.0% | −100.0% | −13% | 539 | 0% | 0/6 | fails |
| PLS | unseen | eHEX | 4h | RSI dip-buy | +16.7% | −4.3% | −6% | 14 | 56% | 5/6 | fails |
| PLS | unseen | eHEX | 4h | Supertrend Flip | −3.4% | −9.0% | −6% | 16 | 94% | 3/6 | fails |
| PLS | unseen | eHEX | 4h | Liquidity Breakout | −6.6% | −8.0% | −6% | 34 | 94% | 1/6 | fails |
| PLS | unseen | eHEX | 4h | MACD Momentum Cross | −9.1% | −16.3% | −6% | 16 | 70% | 2/6 | fails |
| PLS | unseen | eHEX | 4h | Squeeze Breakout | −12.1% | −20.2% | −6% | 28 | 86% | 1/6 | fails |
| PLS | unseen | eHEX | 4h | EMA Pullback Sniper | −12.7% | −20.2% | −6% | 22 | 27% | 1/6 | fails |
| PLS | unseen | eHEX | 4h | Trend Momentum Reclaim | −13.4% | −28.4% | −6% | 33 | 78% | 1/6 | fails |
| PLS | unseen | eHEX | 4h | App AI learner (its own 40/60 split) | −18.3% |  | −6% | 18 | FAILS OOS | 1/4 | fails |
| PLS | unseen | eHEX | 4h | Supertrend flip | −18.9% | −53.3% | −6% | 39 | 55% | 2/6 | fails |
| PLS | unseen | eHEX | 4h | Stoch RSI Dip Buy | −21.2% | −28.3% | −6% | 26 | 57% | 0/6 | fails |
| PLS | unseen | eHEX | 4h | Volatility Snapback | −24.4% | −35.6% | −6% | 29 | 33% | 1/6 | fails |
| PLS | unseen | eHEX | 4h | EMA crossover | −54.0% | −76.3% | −6% | 47 | 39% | 1/6 | fails |
| PLS | unseen | eHEX | 4h | Trend Shield (price above its average) | −69.9% | −94.3% | −6% | 118 | 37% | 1/6 | fails |
| PLS | unseen | eHEX | 1D | EMA crossover | +63.1% | +8.2% | +2% | 29 | 72% | 5/6 | fails |
| PLS | unseen | eHEX | 1D | RSI dip-buy | +38.6% | +31.0% | +2% | 4 | 57% | 2/6 | too-few |
| PLS | unseen | eHEX | 1D | Trend Momentum Reclaim | +5.6% | −5.6% | +2% | 26 | 100% | 4/6 | maybe |
| PLS | unseen | eHEX | 1D | Volatility Snapback | +0.4% | −1.2% | +2% | 9 | 92% | 2/6 | too-few |
| PLS | unseen | eHEX | 1D | Supertrend flip | −5.9% | −27.1% | +2% | 18 | 43% | 2/6 | fails |
| PLS | unseen | eHEX | 1D | Supertrend Flip | −8.0% | −9.1% | +2% | 7 | 43% | 1/6 | too-few |
| PLS | unseen | eHEX | 1D | App AI learner (its own 40/60 split) | −8.2% |  | +2% | 8 | FAILS OOS | 0/3 | fails |
| PLS | unseen | eHEX | 1D | Stoch RSI Dip Buy | −10.1% | −16.1% | +2% | 16 | 35% | 2/6 | fails |
| PLS | unseen | eHEX | 1D | EMA Pullback Sniper | −12.5% | −20.1% | +2% | 14 | 15% | 0/6 | fails |
| PLS | unseen | eHEX | 1D | Liquidity Breakout | −14.0% | −16.7% | +2% | 16 | 42% | 2/6 | fails |
| PLS | unseen | eHEX | 1D | Squeeze Breakout | −22.3% | −26.7% | +2% | 17 | 9% | 0/6 | fails |
| PLS | unseen | eHEX | 1D | MACD Momentum Cross | −25.0% | −26.4% | +2% | 17 | 4% | 0/6 | fails |
| PLS | unseen | eHEX | 1D | Trend Shield (price above its average) | −73.8% | −86.3% | +2% | 46 | 13% | 2/6 | fails |
| PLS | unseen | PRVX | 15m | RSI dip-buy | −5.7% | −40.0% | −32% | 32 | 96% | 2/6 | fails |
| PLS | unseen | PRVX | 15m | App AI learner (its own 40/60 split) | −10.0% |  | −32% | 18 | FAILS OOS | 1/4 | fails |
| PLS | unseen | PRVX | 15m | Stoch RSI Dip Buy | −11.2% | −34.1% | −32% | 30 | 96% | 1/6 | fails |
| PLS | unseen | PRVX | 15m | Volatility Snapback | −15.5% | −34.5% | −32% | 33 | 61% | 2/6 | fails |
| PLS | unseen | PRVX | 15m | EMA Pullback Sniper | −17.6% | −46.6% | −32% | 37 | 14% | 0/6 | fails |
| PLS | unseen | PRVX | 15m | Liquidity Breakout | −23.0% | −50.4% | −32% | 36 | 3% | 0/6 | fails |
| PLS | unseen | PRVX | 15m | Squeeze Breakout | −23.1% | −39.0% | −32% | 37 | 22% | 0/6 | fails |
| PLS | unseen | PRVX | 15m | Supertrend Flip | −24.7% | −44.8% | −32% | 45 | 64% | 1/6 | fails |
| PLS | unseen | PRVX | 15m | Trend Momentum Reclaim | −25.6% | −52.2% | −32% | 46 | 19% | 0/6 | fails |
| PLS | unseen | PRVX | 15m | MACD Momentum Cross | −31.0% | −61.0% | −32% | 59 | 82% | 0/6 | fails |
| PLS | unseen | PRVX | 15m | EMA crossover | −82.3% | −94.8% | −32% | 87 | 0% | 1/6 | fails |
| PLS | unseen | PRVX | 15m | Supertrend flip | −99.9% | −100.0% | −32% | 422 | 0% | 0/6 | fails |
| PLS | unseen | PRVX | 15m | Trend Shield (price above its average) | −100.0% | −100.0% | −32% | 492 | 0% | 0/6 | fails |
| PLS | unseen | PRVX | 1h | Stoch RSI Dip Buy | +7.8% | −9.0% | −30% | 14 | 100% | 3/6 | maybe |
| PLS | unseen | PRVX | 1h | EMA Pullback Sniper | −5.2% | −21.4% | −30% | 31 | 75% | 3/6 | fails |
| PLS | unseen | PRVX | 1h | Liquidity Breakout | −7.7% | −18.2% | −30% | 16 | 30% | 1/6 | fails |
| PLS | unseen | PRVX | 1h | Volatility Snapback | −12.8% | −21.6% | −30% | 16 | 61% | 0/6 | fails |
| PLS | unseen | PRVX | 1h | App AI learner (its own 40/60 split) | −13.1% |  | −30% | 16 | FAILS OOS | 1/4 | fails |
| PLS | unseen | PRVX | 1h | Squeeze Breakout | −14.3% | −21.5% | −30% | 17 | 65% | 1/6 | fails |
| PLS | unseen | PRVX | 1h | Supertrend Flip | −18.9% | −36.1% | −30% | 32 | 75% | 2/6 | fails |
| PLS | unseen | PRVX | 1h | Trend Momentum Reclaim | −20.0% | −38.2% | −30% | 27 | 18% | 1/6 | fails |
| PLS | unseen | PRVX | 1h | MACD Momentum Cross | −21.3% | −31.6% | −30% | 27 | 42% | 1/6 | fails |
| PLS | unseen | PRVX | 1h | RSI dip-buy | −32.9% | −45.7% | −30% | 15 | 33% | 2/6 | fails |
| PLS | unseen | PRVX | 1h | EMA crossover | −57.2% | −76.4% | −30% | 42 | 15% | 1/6 | fails |
| PLS | unseen | PRVX | 1h | Supertrend flip | −66.2% | −84.7% | −30% | 56 | 7% | 2/6 | fails |
| PLS | unseen | PRVX | 1h | Trend Shield (price above its average) | −86.0% | −98.3% | −30% | 149 | 5% | 1/6 | fails |
| PLS | unseen | PRVX | 4h | Trend Momentum Reclaim | +3.9% | −2.2% | −30% | 15 | 100% | 3/6 | maybe |
| PLS | unseen | PRVX | 4h | App AI learner (its own 40/60 split) | −0.4% |  | −30% | 9 | FAILS OOS | 1/3 | fails |
| PLS | unseen | PRVX | 4h | EMA Pullback Sniper | −0.9% | −7.5% | −30% | 14 | 87% | 2/6 | fails |
| PLS | unseen | PRVX | 4h | Liquidity Breakout | −1.2% | −6.7% | −30% | 11 | 94% | 2/6 | fails |
| PLS | unseen | PRVX | 4h | Stoch RSI Dip Buy | −2.7% | −8.3% | −30% | 10 | 87% | 1/6 | fails |
| PLS | unseen | PRVX | 4h | Supertrend Flip | −8.1% | −11.2% | −30% | 10 | 75% | 1/6 | fails |
| PLS | unseen | PRVX | 4h | Squeeze Breakout | −10.5% | −17.2% | −30% | 11 | 60% | 0/6 | fails |
| PLS | unseen | PRVX | 4h | Supertrend flip | −15.9% | −39.3% | −30% | 23 | 69% | 3/6 | fails |
| PLS | unseen | PRVX | 4h | RSI dip-buy | −19.2% | −27.9% | −30% | 8 | 73% | 4/6 | too-few |
| PLS | unseen | PRVX | 4h | MACD Momentum Cross | −20.4% | −28.4% | −30% | 18 | 36% | 0/6 | fails |
| PLS | unseen | PRVX | 4h | Volatility Snapback | −21.9% | −28.1% | −30% | 14 | 21% | 0/6 | fails |
| PLS | unseen | PRVX | 4h | EMA crossover | −40.0% | −60.7% | −30% | 30 | 45% | 2/6 | fails |
| PLS | unseen | PRVX | 4h | Trend Shield (price above its average) | −77.6% | −90.5% | −30% | 61 | 1% | 1/6 | fails |
